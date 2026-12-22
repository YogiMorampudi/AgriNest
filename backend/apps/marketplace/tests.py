import tempfile
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APITestCase

from apps.accounts.models import AccountProfile
from .models import ProduceListing, ProduceOrder

User = get_user_model()


class MarketplaceFlowTests(APITestCase):
    def setUp(self):
        self.seller = User.objects.create_user(
            username="seller@example.com",
            email="seller@example.com",
            password="AsecurePass!2026",
        )
        seller_profile = AccountProfile.objects.get(user=self.seller)
        seller_profile.full_name = "Ramesh Grower"
        seller_profile.mobile_number = "+919876543210"
        seller_profile.email_verified = True
        seller_profile.save()

        self.buyer = User.objects.create_user(
            username="buyer@example.com",
            email="buyer@example.com",
            password="AsecurePass!2026",
        )
        buyer_profile = AccountProfile.objects.get(user=self.buyer)
        buyer_profile.full_name = "Sita Buyer"
        buyer_profile.mobile_number = "+919123456780"
        buyer_profile.email_verified = True
        buyer_profile.save()

        self.other = User.objects.create_user(
            username="other@example.com",
            email="other@example.com",
            password="AsecurePass!2026",
        )

    def _create_listing(self, **overrides):
        payload = {
            "title": "Fresh Organic Tomatoes",
            "category": ProduceListing.Category.VEGETABLE,
            "variety": "Desi",
            "price_per_unit": "40.00",
            "unit": "kg",
            "quantity_available": "50.00",
            "min_order_quantity": "2.00",
            "is_organic": True,
            "location_name": "Kothagudem",
            "district": "Bhadradri",
            "state": "Telangana",
            "latitude": 17.55,
            "longitude": 80.62,
        }
        payload.update(overrides)
        return self.client.post("/api/v1/marketplace/listings/", payload, format="json")

    def test_public_discovery_distance_filter_and_privacy(self):
        self.client.force_authenticate(user=self.seller)
        near = self._create_listing()
        self.assertEqual(near.status_code, 201)
        far = self._create_listing(
            title="Kashmiri Apples",
            category=ProduceListing.Category.FRUIT,
            location_name="Shimla",
            state="Himachal Pradesh",
            latitude=31.10,
            longitude=77.17,
        )
        self.assertEqual(far.status_code, 201)

        # Anonymous user can browse listings & filter by distance or location
        self.client.force_authenticate(user=None)
        nearby = self.client.get("/api/v1/marketplace/listings/?lat=17.55&lng=80.62&radius_km=50")
        self.assertEqual(nearby.status_code, 200)
        self.assertEqual(nearby.data["count"], 1)
        self.assertEqual(nearby.data["results"][0]["title"], "Fresh Organic Tomatoes")
        self.assertEqual(nearby.data["results"][0]["distance_km"], 0.0)
        # Seller contact details are NOT exposed publicly
        self.assertNotIn("email", nearby.data["results"][0])
        self.assertNotIn("mobile_number", nearby.data["results"][0])

        # Manual location search
        by_city = self.client.get("/api/v1/marketplace/listings/?location=Shimla")
        self.assertEqual(by_city.status_code, 200)
        self.assertEqual(by_city.data["count"], 1)

        # Contact endpoint requires authentication
        near_id = near.data["id"]
        self.assertEqual(self.client.get(f"/api/v1/marketplace/listings/{near_id}/contact/").status_code, 401)

        # Authenticated buyer can view seller contact details
        self.client.force_authenticate(user=self.buyer)
        contact = self.client.get(f"/api/v1/marketplace/listings/{near_id}/contact/")
        self.assertEqual(contact.status_code, 200)
        self.assertEqual(contact.data["mobile_number"], "+919876543210")
        self.assertEqual(contact.data["seller_name"], "Ramesh Grower")

    def test_seller_ownership_and_photo_validation(self):
        self.client.force_authenticate(user=self.seller)
        valid_png = SimpleUploadedFile("crop.png", b"\x89PNG\r\n\x1a\n" + b"\x00" * 32, content_type="image/png")
        fake_png = SimpleUploadedFile("bad.png", b"MZ\x90\x00not-png", content_type="image/png")

        with tempfile.TemporaryDirectory() as media_dir:
            with override_settings(MEDIA_ROOT=media_dir):
                bad = self.client.post(
                    "/api/v1/marketplace/listings/",
                    {
                        "title": "Bad Photo",
                        "category": ProduceListing.Category.FLOWER,
                        "price_per_unit": "80.00",
                        "unit": "kg",
                        "quantity_available": "20.00",
                        "location_name": "Warangal",
                        "photo": fake_png,
                    },
                    format="multipart",
                )
                self.assertEqual(bad.status_code, 400)

                created = self.client.post(
                    "/api/v1/marketplace/listings/",
                    {
                        "title": "Marigold Flowers",
                        "category": ProduceListing.Category.FLOWER,
                        "price_per_unit": "80.00",
                        "unit": "kg",
                        "quantity_available": "20.00",
                        "location_name": "Warangal",
                        "photo": valid_png,
                    },
                    format="multipart",
                )
                self.assertEqual(created.status_code, 201)
                self.assertTrue(created.data["has_photo"])
                listing_id = created.data["id"]

                # Another user cannot modify or delete seller's listing
                self.client.force_authenticate(user=self.other)
                self.assertEqual(
                    self.client.patch(
                        f"/api/v1/marketplace/listings/{listing_id}/",
                        {"price_per_unit": "1.00"},
                        format="json",
                    ).status_code,
                    404,
                )
                self.assertEqual(
                    self.client.delete(f"/api/v1/marketplace/listings/{listing_id}/").status_code,
                    404,
                )

    def test_complete_buyer_and_seller_order_flow(self):
        self.client.force_authenticate(user=self.seller)
        created = self._create_listing(quantity_available="10.00", min_order_quantity="2.00")
        self.assertEqual(created.status_code, 201)
        listing_id = created.data["id"]

        # Seller cannot order own listing
        own_order = self.client.post(
            "/api/v1/marketplace/orders/",
            {"listing": listing_id, "quantity": "2.00"},
            format="json",
        )
        self.assertEqual(own_order.status_code, 400)

        # Buyer places order
        self.client.force_authenticate(user=self.buyer)
        too_small = self.client.post(
            "/api/v1/marketplace/orders/",
            {"listing": listing_id, "quantity": "1.00"},
            format="json",
        )
        self.assertEqual(too_small.status_code, 400)

        order_res = self.client.post(
            "/api/v1/marketplace/orders/",
            {
                "listing": listing_id,
                "quantity": "10.00",
                "delivery_location": "Main Market Road",
                "contact_phone": "+919123456780",
            },
            format="json",
        )
        self.assertEqual(order_res.status_code, 201)
        self.assertEqual(order_res.data["total_price"], "400.00")
        order_id = order_res.data["id"]

        listing = ProduceListing.objects.get(pk=listing_id)
        self.assertEqual(listing.quantity_available, Decimal("0.00"))
        self.assertEqual(listing.availability_status, ProduceListing.AvailabilityStatus.SOLD_OUT)

        # Buyer cannot mark order confirmed
        self.assertEqual(
            self.client.patch(
                f"/api/v1/marketplace/orders/{order_id}/",
                {"status": ProduceOrder.Status.CONFIRMED},
                format="json",
            ).status_code,
            403,
        )

        # Unrelated user cannot see or update order
        self.client.force_authenticate(user=self.other)
        self.assertEqual(self.client.get("/api/v1/marketplace/orders/").data["count"], 0)

        # Buyer cancels pending order -> stock restored!
        self.client.force_authenticate(user=self.buyer)
        cancelled = self.client.patch(
            f"/api/v1/marketplace/orders/{order_id}/",
            {"status": ProduceOrder.Status.CANCELLED},
            format="json",
        )
        self.assertEqual(cancelled.status_code, 200)
        listing.refresh_from_db()
        self.assertEqual(listing.quantity_available, Decimal("10.00"))
        self.assertEqual(listing.availability_status, ProduceListing.AvailabilityStatus.AVAILABLE)

        # Second order confirmed & completed by seller
        second = self.client.post(
            "/api/v1/marketplace/orders/",
            {"listing": listing_id, "quantity": "4.00"},
            format="json",
        )
        self.assertEqual(second.status_code, 201)
        second_id = second.data["id"]

        self.client.force_authenticate(user=self.seller)
        self.assertEqual(
            self.client.patch(
                f"/api/v1/marketplace/orders/{second_id}/",
                {"status": ProduceOrder.Status.CONFIRMED},
                format="json",
            ).status_code,
            200,
        )
        self.assertEqual(
            self.client.patch(
                f"/api/v1/marketplace/orders/{second_id}/",
                {"status": ProduceOrder.Status.COMPLETED},
                format="json",
            ).status_code,
            200,
        )
