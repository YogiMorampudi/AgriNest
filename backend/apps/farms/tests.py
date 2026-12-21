from datetime import date
from decimal import Decimal
import tempfile

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APITestCase

from apps.accounts.models import AccountProfile
from apps.crops.models import Crop
from .models import Farm, FarmActivity, FarmMembership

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

    def test_search_filters_only_authorized_farms(self):
        self.client.force_authenticate(user=self.owner)
        res = self.client.get("/api/v1/farms/?search=North")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["count"], 1)
        empty = self.client.get("/api/v1/farms/?search=Nonexistent")
        self.assertEqual(empty.status_code, 200)
        self.assertEqual(empty.data["count"], 0)

    def test_summary_endpoint_is_scoped_to_user_and_aggregates_crops(self):
        Crop.objects.create(
            farm=self.farm,
            name="Wheat",
            area_acres=Decimal("4.00"),
            status=Crop.Status.ACTIVE,
        )
        self.client.force_authenticate(user=self.other)
        other_summary = self.client.get("/api/v1/farms/summary/")
        self.assertEqual(other_summary.status_code, 200)
        self.assertEqual(other_summary.data["farm_count"], 0)
        self.assertEqual(other_summary.data["crop_count"], 0)

        self.client.force_authenticate(user=self.owner)
        owner_summary = self.client.get("/api/v1/farms/summary/")
        self.assertEqual(owner_summary.status_code, 200)
        self.assertEqual(owner_summary.data["farm_count"], 1)
        self.assertEqual(owner_summary.data["total_acres"], "12.50")
        self.assertEqual(owner_summary.data["crop_count"], 1)
        self.assertEqual(owner_summary.data["active_crop_count"], 1)
        self.assertEqual(owner_summary.data["primary_farm_name"], "North Field")

    def test_farm_membership_management_and_guards(self):
        invitee = User.objects.create_user(
            username="invitee@example.com",
            email="invitee@example.com",
            password="AsecurePass!2026",
        )
        profile = AccountProfile.objects.get(user=invitee)
        profile.email_verified = True
        profile.save(update_fields=("email_verified",))

        self.client.force_authenticate(user=self.owner)
        added = self.client.post(
            f"/api/v1/farms/{self.farm.id}/members/",
            {"email": "invitee@example.com", "role": FarmMembership.Role.FARM_WORKER},
            format="json",
        )
        self.assertEqual(added.status_code, 201)
        member_id = added.data["id"]

        # Worker can read team list, cannot modify or add.
        self.client.force_authenticate(user=invitee)
        self.assertEqual(self.client.get(f"/api/v1/farms/{self.farm.id}/members/").status_code, 200)
        self.assertEqual(
            self.client.post(
                f"/api/v1/farms/{self.farm.id}/members/",
                {"email": "other@example.com", "role": FarmMembership.Role.FARM_WORKER},
                format="json",
            ).status_code,
            403,
        )

        # Owner can update and remove invited member.
        self.client.force_authenticate(user=self.owner)
        updated = self.client.patch(
            f"/api/v1/farms/{self.farm.id}/members/{member_id}/",
            {"role": FarmMembership.Role.FARM_MANAGER},
            format="json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["role"], FarmMembership.Role.FARM_MANAGER)

        removed = self.client.delete(f"/api/v1/farms/{self.farm.id}/members/{member_id}/")
        self.assertEqual(removed.status_code, 204)

        # Owner cannot demote or remove self.
        owner_membership = FarmMembership.objects.get(farm=self.farm, user=self.owner)
        self.assertEqual(
            self.client.patch(
                f"/api/v1/farms/{self.farm.id}/members/{owner_membership.id}/",
                {"role": FarmMembership.Role.FARM_WORKER},
                format="json",
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.delete(f"/api/v1/farms/{self.farm.id}/members/{owner_membership.id}/").status_code,
            400,
        )

    def test_health_endpoint_verifies_database_and_cache(self):
        response = self.client.get("/api/v1/health/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "ok")

    def test_farm_water_source_and_validated_cover_upload(self):
        valid_png = SimpleUploadedFile(
            "farm.png",
            b"\x89PNG\r\n\x1a\n" + b"\x00" * 32,
            content_type="image/png",
        )
        fake_png = SimpleUploadedFile(
            "evil.png",
            b"MZ\x90\x00not-a-real-png",
            content_type="image/png",
        )
        with tempfile.TemporaryDirectory() as media_dir:
            with override_settings(MEDIA_ROOT=media_dir):
                self.client.force_authenticate(user=self.owner)
                rejected = self.client.patch(
                    f"/api/v1/farms/{self.farm.id}/",
                    {"cover_image": fake_png},
                    format="multipart",
                )
                self.assertEqual(rejected.status_code, 400)

                updated = self.client.patch(
                    f"/api/v1/farms/{self.farm.id}/",
                    {"water_source": "Borewell", "cover_image": valid_png},
                    format="multipart",
                )
                self.assertEqual(updated.status_code, 200)
                self.assertEqual(updated.data["water_source"], "Borewell")
                self.assertTrue(updated.data["has_cover_image"])

                download = self.client.get(f"/api/v1/farms/{self.farm.id}/cover-image/")
                self.assertEqual(download.status_code, 200)
                self.assertEqual(download["X-Content-Type-Options"], "nosniff")
                download.close()

                # Cross-user download blocked
                self.client.force_authenticate(user=self.other)
                self.assertEqual(
                    self.client.get(f"/api/v1/farms/{self.farm.id}/cover-image/").status_code,
                    404,
                )

    def test_farm_activity_crud_analytics_and_rbac(self):
        manager = User.objects.create_user(username="mgr", password="AsecurePass!2026")
        worker = User.objects.create_user(username="wrk", password="AsecurePass!2026")
        FarmMembership.objects.create(farm=self.farm, user=manager, role=FarmMembership.Role.FARM_MANAGER)
        FarmMembership.objects.create(farm=self.farm, user=worker, role=FarmMembership.Role.FARM_WORKER)

        self.client.force_authenticate(user=manager)
        created = self.client.post(
            "/api/v1/farms/activities/",
            {
                "farm": str(self.farm.id),
                "activity_type": FarmActivity.ActivityType.IRRIGATION,
                "title": "Drip cycle block A",
                "performed_on": date.today().isoformat(),
                "quantity": "120.00",
                "unit": "L",
                "cost": "450.00",
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        act_id = created.data["id"]

        # Manager cannot delete; worker cannot create or edit.
        self.assertEqual(self.client.delete(f"/api/v1/farms/activities/{act_id}/").status_code, 403)
        self.client.force_authenticate(user=worker)
        self.assertEqual(self.client.get("/api/v1/farms/activities/").data["count"], 1)
        self.assertEqual(
            self.client.patch(f"/api/v1/farms/activities/{act_id}/", {"title": "Blocked"}, format="json").status_code,
            403,
        )

        # Unrelated user sees zero activities.
        self.client.force_authenticate(user=self.other)
        self.assertEqual(self.client.get("/api/v1/farms/activities/").data["count"], 0)

        # Owner sees activity in summary analytics and can delete.
        self.client.force_authenticate(user=self.owner)
        summary = self.client.get("/api/v1/farms/summary/")
        self.assertEqual(summary.status_code, 200)
        self.assertEqual(summary.data["activity_count"], 1)
        self.assertEqual(summary.data["total_activity_cost"], "450.00")
        self.assertEqual(len(summary.data["monthly_activity_trend"]), 6)
        self.assertEqual(self.client.delete(f"/api/v1/farms/activities/{act_id}/").status_code, 204)


class AnonymousFarmTests(APITestCase):
    def test_private_farm_list_requires_authentication(self):
        response = self.client.get("/api/v1/farms/")
        self.assertEqual(response.status_code, 401)
