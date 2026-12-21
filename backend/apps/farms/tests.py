from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from .models import Farm, FarmMembership

User = get_user_model()


class FarmIsolationTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username="owner", password="AsecurePass!2026")
        self.other = User.objects.create_user(username="other", password="AsecurePass!2026")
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
        self.client.force_authenticate(user=self.other)

    def test_user_cannot_list_or_retrieve_another_users_farm(self):
        listing = self.client.get("/api/v1/farms/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 0)

        detail = self.client.get(f"/api/v1/farms/{self.farm.id}/")
        self.assertEqual(detail.status_code, 404)

    def test_user_cannot_create_farm_with_another_owner(self):
        response = self.client.post(
            "/api/v1/farms/",
            {
                "owner_id": self.owner.id,
                "name": "Unauthorized Field",
                "location": "River County",
                "land_area_acres": "8.00",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data["can_manage"])
        created = Farm.objects.get(name="Unauthorized Field")
        self.assertEqual(created.owner_id, self.other.id)
        self.assertEqual(created.memberships.get().role, FarmMembership.Role.FARM_ADMIN)

    def test_unrelated_user_cannot_modify_a_farm(self):
        self.client.force_authenticate(user=self.owner)
        self.client.patch(
            f"/api/v1/farms/{self.farm.id}/",
            {"name": "Updated"},
            format="json",
        )
        self.client.force_authenticate(user=self.other)
        response = self.client.patch(
            f"/api/v1/farms/{self.farm.id}/",
            {"name": "Stolen"},
            format="json",
        )
        self.assertEqual(response.status_code, 404)
        self.farm.refresh_from_db()
        self.assertEqual(self.farm.name, "Updated")

    def test_farm_worker_can_read_but_cannot_change_farm(self):
        worker = User.objects.create_user(username="worker", password="AsecurePass!2026")
        FarmMembership.objects.create(
            farm=self.farm,
            user=worker,
            role=FarmMembership.Role.FARM_WORKER,
        )
        self.client.force_authenticate(user=worker)
        visible = self.client.get(f"/api/v1/farms/{self.farm.id}/")
        self.assertEqual(visible.status_code, 200)
        self.assertFalse(visible.data["can_manage"])
        denied = self.client.patch(
            f"/api/v1/farms/{self.farm.id}/",
            {"name": "Unauthorized"},
            format="json",
        )
        self.assertEqual(denied.status_code, 403)


class AnonymousFarmTests(APITestCase):
    def test_private_farm_list_requires_authentication(self):
        response = self.client.get("/api/v1/farms/")
        self.assertEqual(response.status_code, 401)
