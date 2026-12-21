from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.farms.models import Farm, FarmMembership
from .models import Crop

User = get_user_model()


class CropIsolationTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username="crop-owner", password="AsecurePass!2026")
        self.other = User.objects.create_user(username="crop-other", password="AsecurePass!2026")
        self.farm = Farm.objects.create(
            owner=self.owner,
            name="North Field",
            location="River County",
            land_area_acres=Decimal("12.50"),
        )
        FarmMembership.objects.create(
            farm=self.farm,
            user=self.owner,
            role=FarmMembership.Role.FARM_ADMIN,
        )
        self.crop = Crop.objects.create(
            farm=self.farm,
            name="Tomato",
            variety="Roma",
            area_acres=Decimal("2.50"),
            planted_on=date(2026, 3, 1),
            expected_harvest_on=date(2026, 7, 1),
        )
        self.client.force_authenticate(user=self.other)

    def test_user_cannot_list_or_retrieve_another_users_crop(self):
        listing = self.client.get("/api/v1/crops/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 0)

        detail = self.client.get(f"/api/v1/crops/{self.crop.id}/")
        self.assertEqual(detail.status_code, 404)

    def test_farm_admin_can_create_update_and_delete_crop(self):
        self.client.force_authenticate(user=self.owner)
        created = self.client.post(
            "/api/v1/crops/",
            {
                "farm": str(self.farm.id),
                "name": "Sweet corn",
                "variety": "Golden",
                "area_acres": "1.25",
                "planted_on": "2026-03-15",
                "expected_harvest_on": "2026-08-15",
                "status": "active",
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        self.assertTrue(created.data["can_manage"])
        self.assertEqual(created.data["farm_name"], "North Field")

        crop_id = created.data["id"]
        updated = self.client.patch(
            f"/api/v1/crops/{crop_id}/",
            {"status": "harvested"},
            format="json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["status"], "harvested")

        deleted = self.client.delete(f"/api/v1/crops/{crop_id}/")
        self.assertEqual(deleted.status_code, 204)
        self.assertFalse(Crop.objects.filter(pk=crop_id).exists())

    def test_worker_can_read_but_cannot_change_crops(self):
        worker = User.objects.create_user(username="crop-worker", password="AsecurePass!2026")
        FarmMembership.objects.create(
            farm=self.farm,
            user=worker,
            role=FarmMembership.Role.FARM_WORKER,
        )
        self.client.force_authenticate(user=worker)
        visible = self.client.get(f"/api/v1/crops/{self.crop.id}/")
        self.assertEqual(visible.status_code, 200)
        self.assertFalse(visible.data["can_manage"])

        denied = self.client.patch(
            f"/api/v1/crops/{self.crop.id}/",
            {"name": "Unauthorized"},
            format="json",
        )
        self.assertEqual(denied.status_code, 403)

    def test_admin_cannot_move_crop_to_farm_they_cannot_manage(self):
        other_farm = Farm.objects.create(
            owner=self.other,
            name="South Field",
            location="Hill County",
            land_area_acres=Decimal("8.00"),
        )
        FarmMembership.objects.create(
            farm=other_farm,
            user=self.owner,
            role=FarmMembership.Role.FARM_WORKER,
        )
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/crops/{self.crop.id}/",
            {"farm": str(other_farm.id)},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_expected_harvest_cannot_precede_planting(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/crops/",
            {
                "farm": str(self.farm.id),
                "name": "Invalid dates",
                "area_acres": "1.00",
                "planted_on": "2026-08-01",
                "expected_harvest_on": "2026-07-01",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("expected_harvest_on", response.data)

    def test_filter_and_search_crops_respect_authorization(self):
        self.client.force_authenticate(user=self.owner)
        matched = self.client.get("/api/v1/crops/?status=planned&search=Roma")
        self.assertEqual(matched.status_code, 200)
        self.assertEqual(matched.data["count"], 1)
        none_match = self.client.get("/api/v1/crops/?status=harvested")
        self.assertEqual(none_match.status_code, 200)
        self.assertEqual(none_match.data["count"], 0)

    def test_crop_area_cannot_exceed_farm_area_and_stage_logs_update_crop(self):
        self.client.force_authenticate(user=self.owner)
        too_big = self.client.post(
            "/api/v1/crops/",
            {
                "farm": str(self.farm.id),
                "name": "Oversized field",
                "category": Crop.Category.GRAIN,
                "area_acres": "99.00",
            },
            format="json",
        )
        self.assertEqual(too_big.status_code, 400)
        self.assertIn("area_acres", too_big.data)

        stage_res = self.client.post(
            f"/api/v1/crops/{self.crop.id}/stages/",
            {
                "stage": Crop.GrowthStage.FLOWERING,
                "observed_on": "2026-04-15",
                "plant_count": 320,
                "health_status": "healthy",
                "notes": "Strong flowering across rows",
            },
            format="json",
        )
        self.assertEqual(stage_res.status_code, 201)
        self.crop.refresh_from_db()
        self.assertEqual(self.crop.growth_stage, Crop.GrowthStage.FLOWERING)
        self.assertEqual(self.crop.plant_count, 320)

        # Auto-logged FarmActivity history entry exists
        history = self.client.get(f"/api/v1/farms/activities/?crop={self.crop.id}")
        self.assertEqual(history.status_code, 200)
        self.assertGreaterEqual(history.data["count"], 1)


class AnonymousCropTests(APITestCase):
    def test_private_crop_list_requires_authentication(self):
        response = self.client.get("/api/v1/crops/")
        self.assertEqual(response.status_code, 401)
