from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.farms.models import Farm, FarmActivity, FarmMembership
from apps.crops.models import Crop
from .models import InventoryItem, StockTransaction

User = get_user_model()


class InventoryApiTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username="inv-owner", password="AsecurePass!2026")
        self.manager = User.objects.create_user(username="inv-mgr", password="AsecurePass!2026")
        self.worker = User.objects.create_user(username="inv-wrk", password="AsecurePass!2026")
        self.other = User.objects.create_user(username="inv-other", password="AsecurePass!2026")

        self.farm = Farm.objects.create(
            owner=self.owner,
            name="Green Valley",
            location="Guntur",
            land_area_acres=Decimal("10.00"),
        )
        FarmMembership.objects.create(farm=self.farm, user=self.owner, role=FarmMembership.Role.FARM_ADMIN)
        FarmMembership.objects.create(farm=self.farm, user=self.manager, role=FarmMembership.Role.FARM_MANAGER)
        FarmMembership.objects.create(farm=self.farm, user=self.worker, role=FarmMembership.Role.FARM_WORKER)

        self.crop = Crop.objects.create(
            farm=self.farm,
            name="Chilli",
            area_acres=Decimal("3.00"),
            status=Crop.Status.ACTIVE,
        )

    def _create_item(self, **overrides):
        today = date.today()
        payload = {
            "farm": str(self.farm.id),
            "name": "NPK 19-19-19",
            "category": InventoryItem.Category.FERTILIZER,
            "quantity": "10.00",
            "unit": "kg",
            "reorder_level": "15.00",
            "purchase_price": "120.00",
            "supplier": "AgroCorp",
            "expiry_date": (today + timedelta(days=10)).isoformat(),
        }
        payload.update(overrides)
        return self.client.post("/api/v1/inventory/", payload, format="json")

    def test_requires_authentication_and_isolates_farms(self):
        self.assertEqual(self.client.get("/api/v1/inventory/").status_code, 401)
        self.client.force_authenticate(user=self.owner)
        created = self._create_item()
        self.assertEqual(created.status_code, 201)
        item_id = created.data["id"]

        self.client.force_authenticate(user=self.other)
        self.assertEqual(self.client.get("/api/v1/inventory/").data["count"], 0)
        self.assertEqual(self.client.get(f"/api/v1/inventory/{item_id}/").status_code, 404)
        self.assertEqual(self.client.get("/api/v1/inventory/report/").data["total_items"], 0)

    def test_crud_permissions_for_owner_manager_and_worker(self):
        self.client.force_authenticate(user=self.manager)
        created = self._create_item(name="Neem Pesticide", category=InventoryItem.Category.PESTICIDE)
        self.assertEqual(created.status_code, 201)
        item_id = created.data["id"]

        # Manager can edit, cannot delete
        self.assertEqual(
            self.client.patch(f"/api/v1/inventory/{item_id}/", {"supplier": "BioFarm"}, format="json").status_code,
            200,
        )
        self.assertEqual(self.client.delete(f"/api/v1/inventory/{item_id}/").status_code, 403)

        # Worker can read, cannot create/edit/delete
        self.client.force_authenticate(user=self.worker)
        self.assertEqual(self.client.get(f"/api/v1/inventory/{item_id}/").status_code, 200)
        self.assertEqual(self._create_item(name="Blocked").status_code, 403)
        self.assertEqual(
            self.client.patch(f"/api/v1/inventory/{item_id}/", {"name": "Blocked"}, format="json").status_code,
            403,
        )

        # Owner can delete
        self.client.force_authenticate(user=self.owner)
        self.assertEqual(self.client.delete(f"/api/v1/inventory/{item_id}/").status_code, 204)

    def test_stock_transactions_alerts_report_and_csv_export(self):
        self.client.force_authenticate(user=self.owner)
        created = self._create_item(name="=FormulaSeed", category=InventoryItem.Category.SEED)
        self.assertEqual(created.status_code, 201)
        item_id = created.data["id"]
        self.assertTrue(created.data["is_low_stock"])
        self.assertEqual(created.data["expiry_status"], "expiring_soon")
        self.assertEqual(created.data["total_value"], "1200.00")

        # Purchase adds stock and updates price/supplier
        purchase = self.client.post(
            f"/api/v1/inventory/{item_id}/transactions/",
            {
                "transaction_type": StockTransaction.TransactionType.PURCHASE,
                "quantity": "20.00",
                "unit_price": "150.00",
                "supplier": "FreshSeeds",
                "performed_on": date.today().isoformat(),
            },
            format="json",
        )
        self.assertEqual(purchase.status_code, 201)

        # Usage exceeding stock is rejected
        too_much = self.client.post(
            f"/api/v1/inventory/{item_id}/transactions/",
            {
                "transaction_type": StockTransaction.TransactionType.USAGE,
                "quantity": "999.00",
                "performed_on": date.today().isoformat(),
            },
            format="json",
        )
        self.assertEqual(too_much.status_code, 400)

        # Valid usage linked to crop subtracts stock and logs FarmActivity
        usage = self.client.post(
            f"/api/v1/inventory/{item_id}/transactions/",
            {
                "transaction_type": StockTransaction.TransactionType.USAGE,
                "crop": str(self.crop.id),
                "quantity": "5.00",
                "performed_on": date.today().isoformat(),
                "notes": "Sowing row 1-5",
            },
            format="json",
        )
        self.assertEqual(usage.status_code, 201)

        item = InventoryItem.objects.get(pk=item_id)
        self.assertEqual(item.quantity, Decimal("25.00"))
        self.assertEqual(item.purchase_price, Decimal("150.00"))
        self.assertTrue(FarmActivity.objects.filter(crop=self.crop).exists())

        # Alert filter check
        self.assertEqual(self.client.get("/api/v1/inventory/?expiry=soon").data["count"], 1)
        self.assertEqual(self.client.get("/api/v1/inventory/?low_stock=true").data["count"], 0)

        # Report check
        report = self.client.get("/api/v1/inventory/report/")
        self.assertEqual(report.status_code, 200)
        self.assertEqual(report.data["total_items"], 1)
        self.assertEqual(report.data["total_value"], "3750.00")
        self.assertEqual(report.data["expiring_soon_count"], 1)
        self.assertEqual(report.data["purchase_spend_30d"], "4200.00")
        self.assertEqual(report.data["usage_count_30d"], 1)

        # CSV export neutralizes leading formula chars
        export = self.client.get("/api/v1/inventory/report/export/")
        self.assertEqual(export.status_code, 200)
        self.assertEqual(export["X-Content-Type-Options"], "nosniff")
        body = export.content.decode("utf-8")
        self.assertIn("'=FormulaSeed", body)
