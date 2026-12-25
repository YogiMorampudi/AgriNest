from datetime import timedelta
import hashlib
import hmac
import tempfile
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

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

    def test_authenticated_discovery_distance_filter_and_privacy(self):
        self.client.force_authenticate(user=self.seller)
        near = self._create_listing()
        self.assertEqual(near.status_code, 201)
        near_id = near.data["id"]
        far = self._create_listing(
            title="Kashmiri Apples",
            category=ProduceListing.Category.FRUIT,
            location_name="Shimla",
            state="Himachal Pradesh",
            latitude=31.10,
            longitude=77.17,
        )
        self.assertEqual(far.status_code, 201)

        # Seller does NOT see their own listings in Marketplace discovery,
        # and still sees them in /listings/mine/
        self.assertEqual(self.client.get("/api/v1/marketplace/listings/").data["count"], 0)
        self.assertEqual(self.client.get("/api/v1/marketplace/listings/?availability=all").data["count"], 0)
        self.assertEqual(self.client.get("/api/v1/marketplace/listings/mine/").data["count"], 2)

        # Unauthenticated users cannot access ANY marketplace endpoint
        self.client.force_authenticate(user=None)
        for url in (
            "/api/v1/marketplace/listings/",
            f"/api/v1/marketplace/listings/{near_id}/",
            f"/api/v1/marketplace/listings/{near_id}/photo/",
            f"/api/v1/marketplace/listings/{near_id}/contact/",
            "/api/v1/marketplace/listings/mine/",
            "/api/v1/marketplace/listings/saved/",
            "/api/v1/marketplace/orders/",
            "/api/v1/marketplace/enquiries/",
            "/api/v1/marketplace/admin/overview/",
        ):
            self.assertEqual(self.client.get(url).status_code, 401, url)
        for url, payload in (
            ("/api/v1/marketplace/listings/", {"title": "Blocked"}),
            (f"/api/v1/marketplace/listings/{near_id}/save/", {}),
            (f"/api/v1/marketplace/listings/{near_id}/report/", {"reason": "Spam"}),
            ("/api/v1/marketplace/orders/", {"listing": near_id, "quantity": "2.00"}),
            ("/api/v1/marketplace/enquiries/", {"listing": near_id, "message": "Hi"}),
        ):
            self.assertEqual(self.client.post(url, payload, format="json").status_code, 401, url)

        # Invalid or expired access token is rejected with 401
        self.assertEqual(
            self.client.get(
                "/api/v1/marketplace/listings/",
                HTTP_AUTHORIZATION="Bearer not-a-valid-jwt",
            ).status_code,
            401,
        )
        expired_token = AccessToken.for_user(self.buyer)
        expired_token.set_exp(lifetime=timedelta(seconds=-10))
        self.assertEqual(
            self.client.get(
                "/api/v1/marketplace/listings/",
                HTTP_AUTHORIZATION=f"Bearer {expired_token}",
            ).status_code,
            401,
        )

        # Revoked/blacklisted refresh token (simulating logout) cannot refresh
        refresh = RefreshToken.for_user(self.buyer)
        refresh.blacklist()
        csrf_res = self.client.get("/api/v1/auth/csrf/")
        csrf_val = csrf_res.json()["csrfToken"]
        self.client.cookies["agrinest_refresh"] = str(refresh)
        refresh_res = self.client.post(
            "/api/v1/auth/refresh/",
            {"client_type": "web"},
            format="json",
            HTTP_X_CSRFTOKEN=csrf_val,
        )
        self.assertEqual(refresh_res.status_code, 401)

        # Authenticated buyer can browse listings, filter by distance/location, and view contact
        self.client.force_authenticate(user=self.buyer)
        nearby = self.client.get("/api/v1/marketplace/listings/?lat=17.55&lng=80.62&radius_km=50")
        self.assertEqual(nearby.status_code, 200)
        self.assertEqual(nearby.data["count"], 1)
        self.assertEqual(nearby.data["results"][0]["title"], "Fresh Organic Tomatoes")
        self.assertEqual(nearby.data["results"][0]["distance_km"], 0.0)
        # Seller contact details are NOT leaked in list responses
        self.assertNotIn("email", nearby.data["results"][0])
        self.assertNotIn("mobile_number", nearby.data["results"][0])

        by_city = self.client.get("/api/v1/marketplace/listings/?location=Shimla")
        self.assertEqual(by_city.status_code, 200)
        self.assertEqual(by_city.data["count"], 1)

        contact = self.client.get(f"/api/v1/marketplace/listings/{near_id}/contact/")
        self.assertEqual(contact.status_code, 200)
        self.assertEqual(contact.data["mobile_number"], "+919876543210")
        self.assertEqual(contact.data["seller_name"], "Ramesh Grower")

        # Paused listing owned by seller is hidden from other users (list, retrieve, photo, contact, enquiry)
        self.client.force_authenticate(user=self.seller)
        self.client.patch(
            f"/api/v1/marketplace/listings/{near_id}/",
            {"availability_status": ProduceListing.AvailabilityStatus.PAUSED},
            format="json",
        )
        self.client.force_authenticate(user=self.buyer)
        all_res = self.client.get("/api/v1/marketplace/listings/?availability=all")
        self.assertEqual(all_res.status_code, 200)
        self.assertNotIn(near_id, [r["id"] for r in all_res.data["results"]])
        self.assertEqual(self.client.get(f"/api/v1/marketplace/listings/{near_id}/").status_code, 404)
        self.assertEqual(self.client.get(f"/api/v1/marketplace/listings/{near_id}/photo/").status_code, 404)
        self.assertEqual(self.client.get(f"/api/v1/marketplace/listings/{near_id}/contact/").status_code, 404)
        self.assertEqual(
            self.client.post(
                "/api/v1/marketplace/enquiries/",
                {"listing": near_id, "message": "Still available?"},
                format="json",
            ).status_code,
            400,
        )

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

                # Listing photo requires authentication and returns private, no-store for authenticated user
                self.client.force_authenticate(user=None)
                self.assertEqual(self.client.get(f"/api/v1/marketplace/listings/{listing_id}/photo/").status_code, 401)
                self.client.force_authenticate(user=self.buyer)
                photo_res = self.client.get(f"/api/v1/marketplace/listings/{listing_id}/photo/")
                self.assertEqual(photo_res.status_code, 200)
                self.assertEqual(photo_res["Cache-Control"], "private, no-store")
                photo_res.close()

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
        self.assertEqual(order_res.data["status"], ProduceOrder.Status.PENDING)
        self.assertEqual(order_res.data["total_price"], "400.00")
        self.assertFalse(order_res.data["inventory_deducted"])
        self.assertEqual(len(order_res.data["status_history"]), 1)
        order_id = order_res.data["id"]

        # Stock is NOT deducted on order request placement — only on seller approval!
        listing = ProduceListing.objects.get(pk=listing_id)
        self.assertEqual(listing.quantity_available, Decimal("10.00"))
        self.assertEqual(listing.availability_status, ProduceListing.AvailabilityStatus.AVAILABLE)

        # Buyer cannot approve, reject, or update delivery status
        for forbidden_status in (
            ProduceOrder.Status.ACCEPTED,
            ProduceOrder.Status.REJECTED,
            ProduceOrder.Status.PROCESSING,
            ProduceOrder.Status.READY,
            ProduceOrder.Status.SHIPPED,
            ProduceOrder.Status.DELIVERED,
        ):
            self.assertEqual(
                self.client.patch(
                    f"/api/v1/marketplace/orders/{order_id}/",
                    {"status": forbidden_status},
                    format="json",
                ).status_code,
                403,
            )

        # Unrelated user cannot see or update order or seller notifications
        self.client.force_authenticate(user=self.other)
        self.assertEqual(self.client.get("/api/v1/marketplace/orders/").data["count"], 0)
        self.assertEqual(
            self.client.patch(
                f"/api/v1/marketplace/orders/{order_id}/",
                {"status": ProduceOrder.Status.ACCEPTED},
                format="json",
            ).status_code,
            404,
        )
        self.assertEqual(self.client.get("/api/v1/marketplace/notifications/").data["count"], 0)

        # Seller received new order request notification
        self.client.force_authenticate(user=self.seller)
        seller_notifs = self.client.get("/api/v1/marketplace/notifications/")
        self.assertEqual(seller_notifs.status_code, 200)
        self.assertEqual(seller_notifs.data["unread_count"], 1)
        self.assertEqual(seller_notifs.data["results"][0]["title"], "New order request")

        # Buyer cancels pending order -> stock remains 10.00, seller notified
        self.client.force_authenticate(user=self.buyer)
        cancelled = self.client.patch(
            f"/api/v1/marketplace/orders/{order_id}/",
            {"status": ProduceOrder.Status.CANCELLED},
            format="json",
        )
        self.assertEqual(cancelled.status_code, 200)
        self.assertIsNotNone(cancelled.data["cancelled_at"])
        listing.refresh_from_db()
        self.assertEqual(listing.quantity_available, Decimal("10.00"))

        # Two overlapping pending requests (7.00 + 6.00 > 10.00 stock) prevent overselling at approval time
        req1 = self.client.post(
            "/api/v1/marketplace/orders/",
            {"listing": listing_id, "quantity": "7.00"},
            format="json",
        )
        self.assertEqual(req1.status_code, 201)
        req1_id = req1.data["id"]

        self.client.force_authenticate(user=self.other)
        req2 = self.client.post(
            "/api/v1/marketplace/orders/",
            {"listing": listing_id, "quantity": "6.00"},
            format="json",
        )
        self.assertEqual(req2.status_code, 201)
        req2_id = req2.data["id"]

        # Seller approves req1 -> stock atomically drops to 3.00
        self.client.force_authenticate(user=self.seller)
        accepted = self.client.patch(
            f"/api/v1/marketplace/orders/{req1_id}/",
            {"status": ProduceOrder.Status.ACCEPTED},
            format="json",
        )
        self.assertEqual(accepted.status_code, 200)
        self.assertTrue(accepted.data["inventory_deducted"])
        self.assertIsNotNone(accepted.data["approved_at"])
        listing.refresh_from_db()
        self.assertEqual(listing.quantity_available, Decimal("3.00"))

        # Duplicate approval blocked
        dup = self.client.patch(
            f"/api/v1/marketplace/orders/{req1_id}/",
            {"status": ProduceOrder.Status.ACCEPTED},
            format="json",
        )
        self.assertEqual(dup.status_code, 400)

        # Approving req2 (6.00 > 3.00) blocked to prevent overselling
        oversell = self.client.patch(
            f"/api/v1/marketplace/orders/{req2_id}/",
            {"status": ProduceOrder.Status.ACCEPTED},
            format="json",
        )
        self.assertEqual(oversell.status_code, 400)
        listing.refresh_from_db()
        self.assertEqual(listing.quantity_available, Decimal("3.00"))

        # Rejection requires a non-empty reason
        bad_reject = self.client.patch(
            f"/api/v1/marketplace/orders/{req2_id}/",
            {"status": ProduceOrder.Status.REJECTED, "rejection_reason": "   "},
            format="json",
        )
        self.assertEqual(bad_reject.status_code, 400)
        self.assertIn("rejection_reason", bad_reject.data)

        rejected = self.client.patch(
            f"/api/v1/marketplace/orders/{req2_id}/",
            {"status": ProduceOrder.Status.REJECTED, "rejection_reason": "Insufficient stock remaining"},
            format="json",
        )
        self.assertEqual(rejected.status_code, 200)
        self.assertEqual(rejected.data["rejection_reason"], "Insufficient stock remaining")
        self.assertIsNotNone(rejected.data["rejected_at"])

        # Other buyer received rejection notification with reason
        self.client.force_authenticate(user=self.other)
        other_notifs = self.client.get("/api/v1/marketplace/notifications/")
        self.assertEqual(other_notifs.data["unread_count"], 1)
        self.assertIn("Insufficient stock remaining", other_notifs.data["results"][0]["message"])

        # Seller advances req1 through Processing -> Ready -> Shipped -> Delivered
        self.client.force_authenticate(user=self.seller)
        for next_status in (
            ProduceOrder.Status.PROCESSING,
            ProduceOrder.Status.READY,
            ProduceOrder.Status.SHIPPED,
            ProduceOrder.Status.DELIVERED,
        ):
            step = self.client.patch(
                f"/api/v1/marketplace/orders/{req1_id}/",
                {"status": next_status},
                format="json",
            )
            self.assertEqual(step.status_code, 200, next_status)
        self.assertIsNotNone(step.data["processing_at"])
        self.assertIsNotNone(step.data["ready_at"])
        self.assertIsNotNone(step.data["shipped_at"])
        self.assertIsNotNone(step.data["delivered_at"])
        self.assertEqual(len(step.data["status_history"]), 6)

        # Delivered order cannot transition further
        self.assertEqual(
            self.client.patch(
                f"/api/v1/marketplace/orders/{req1_id}/",
                {"status": ProduceOrder.Status.CANCELLED},
                format="json",
            ).status_code,
            400,
        )

        # Buyer received all 5 status notifications (Accepted, Processing, Ready, Shipped, Delivered)
        self.client.force_authenticate(user=self.buyer)
        buyer_notifs = self.client.get("/api/v1/marketplace/notifications/")
        self.assertEqual(buyer_notifs.data["unread_count"], 5)
        first_notif_id = buyer_notifs.data["results"][0]["id"]
        mark_one = self.client.post(f"/api/v1/marketplace/notifications/{first_notif_id}/read/")
        self.assertEqual(mark_one.status_code, 200)
        self.assertEqual(mark_one.data["unread_count"], 4)
        mark_all = self.client.post("/api/v1/marketplace/notifications/read-all/")
        self.assertEqual(mark_all.status_code, 200)
        self.assertEqual(mark_all.data["unread_count"], 0)

    def test_saved_enquiries_postal_filters_and_admin_moderation(self):
        self.client.force_authenticate(user=self.seller)
        created = self._create_listing(postal_code="507101", price_per_unit="45.00")
        self.assertEqual(created.status_code, 201)
        listing_id = created.data["id"]

        # PIN code & price filter requires authentication
        self.client.force_authenticate(user=None)
        self.assertEqual(
            self.client.get("/api/v1/marketplace/listings/?location=507101&min_price=40&max_price=50").status_code,
            401,
        )

        # Authenticated buyer filters by PIN code & price, saves listing, sends enquiry, and reports listing
        self.client.force_authenticate(user=self.buyer)
        pin_res = self.client.get("/api/v1/marketplace/listings/?location=507101&min_price=40&max_price=50")
        self.assertEqual(pin_res.status_code, 200)
        self.assertEqual(pin_res.data["count"], 1)
        saved = self.client.post(f"/api/v1/marketplace/listings/{listing_id}/save/")
        self.assertEqual(saved.status_code, 201)
        self.assertTrue(saved.data["saved"])
        self.assertEqual(self.client.get("/api/v1/marketplace/listings/saved/").data["count"], 1)

        enq = self.client.post(
            "/api/v1/marketplace/enquiries/",
            {"listing": listing_id, "message": "Is pickup available tomorrow morning?"},
            format="json",
        )
        self.assertEqual(enq.status_code, 201)
        self.assertFalse(enq.data["is_recipient"])
        enq_id = enq.data["id"]

        # Seller replies
        self.client.force_authenticate(user=self.seller)
        replied = self.client.patch(
            f"/api/v1/marketplace/enquiries/{enq_id}/",
            {"reply": "Yes, from 7 AM."},
            format="json",
        )
        self.assertEqual(replied.status_code, 200)
        self.assertTrue(replied.data["is_recipient"])
        self.assertEqual(replied.data["reply"], "Yes, from 7 AM.")

        # Buyer reports listing; non-admin blocked from admin overview
        self.client.force_authenticate(user=self.buyer)
        rep = self.client.post(
            f"/api/v1/marketplace/listings/{listing_id}/report/",
            {"reason": "Misleading price", "details": "Price changed at pickup"},
            format="json",
        )
        self.assertEqual(rep.status_code, 201)
        report_id = rep.data["id"]
        self.assertEqual(self.client.get("/api/v1/marketplace/admin/overview/").status_code, 403)

        # Super admin reviews & pauses listing
        admin = User.objects.create_superuser(
            username="admin@example.com",
            email="admin@example.com",
            password="AsecurePass!2026",
        )
        self.client.force_authenticate(user=admin)
        overview = self.client.get("/api/v1/marketplace/admin/overview/")
        self.assertEqual(overview.status_code, 200)
        self.assertEqual(overview.data["stats"]["open_reports"], 1)

        moderated = self.client.patch(
            f"/api/v1/marketplace/admin/reports/{report_id}/",
            {"action": "pause_listing"},
            format="json",
        )
        self.assertEqual(moderated.status_code, 200)
        self.assertEqual(moderated.data["status"], "actioned")
        self.assertEqual(ProduceListing.objects.get(pk=listing_id).availability_status, ProduceListing.AvailabilityStatus.PAUSED)

    def test_two_account_vijayawada_seller_and_buyer_location_discovery(self):
        # Seller account publishes produce in Vijayawada
        self.client.force_authenticate(user=self.seller)
        created = self._create_listing(
            title="Vijayawada Banganapalli Mangoes",
            category=ProduceListing.Category.FRUIT,
            price_per_unit="65.00",
            unit="kg",
            quantity_available="120.00",
            location_name="Vijayawada",
            district="NTR",
            state="Andhra Pradesh",
            country="India",
            postal_code="520001",
            latitude=16.5062,
            longitude=80.6480,
        )
        self.assertEqual(created.status_code, 201)
        listing_id = created.data["id"]

        # Buyer account searches Vijayawada (both place name and geocoded coordinates + radius)
        self.client.force_authenticate(user=self.buyer)
        for query in (
            "location=Vijayawada",
            "location=Vijayawada&lat=16.5062&lng=80.6480&radius_km=25",
            "location=Andhra%20Pradesh&lat=15.9129&lng=79.7400&radius_km=25",
            "location=India&lat=20.5937&lng=78.9629&radius_km=25",
            "location=520001",
        ):
            res = self.client.get(f"/api/v1/marketplace/listings/?{query}")
            self.assertEqual(res.status_code, 200, query)
            self.assertEqual(res.data["count"], 1, query)
            item = res.data["results"][0]
            self.assertEqual(item["id"], listing_id)
            self.assertEqual(item["title"], "Vijayawada Banganapalli Mangoes")
            self.assertEqual(item["seller_name"], "Ramesh Grower")
            self.assertEqual(item["location_name"], "Vijayawada")
            self.assertEqual(item["country"], "India")
            self.assertEqual(item["quantity_available"], "120.00")
            self.assertEqual(item["price_per_unit"], "65.00")
            self.assertEqual(item["unit"], "kg")
            self.assertEqual(item["availability_status"], "available")
            if "lat=" in query:
                self.assertIsNotNone(item["distance_km"])

        # Buyer searches Jaipur -> no matching listings
        for empty_query in (
            "location=Jaipur",
            "location=Jaipur&lat=26.9124&lng=75.7873&radius_km=25",
        ):
            empty_res = self.client.get(f"/api/v1/marketplace/listings/?{empty_query}")
            self.assertEqual(empty_res.status_code, 200)
            self.assertEqual(empty_res.data["count"], 0)

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_key123",
        RAZORPAY_KEY_SECRET="rzp_test_secret456",
        ADVANCE_PAYMENT_DISCOUNT_PERCENT="5",
    )
    def test_online_upi_razorpay_and_pay_at_pickup_flows(self):
        self.client.force_authenticate(user=self.seller)
        listing_res = self._create_listing(quantity_available="50.00", price_per_unit="100.00", min_order_quantity="1.00")
        self.assertEqual(listing_res.status_code, 201)
        listing_id = listing_res.data["id"]

        # 1) Online / UPI flow with 5% advance-payment discount
        self.client.force_authenticate(user=self.buyer)
        upi_order = self.client.post(
            "/api/v1/marketplace/orders/",
            {"listing": listing_id, "quantity": "10.00", "payment_method": "online_upi"},
            format="json",
        )
        self.assertEqual(upi_order.status_code, 201)
        self.assertEqual(upi_order.data["total_price"], "1000.00")
        self.assertEqual(upi_order.data["discount_amount"], "50.00")
        self.assertEqual(upi_order.data["final_payable_amount"], "950.00")
        self.assertEqual(upi_order.data["payment_status"], ProduceOrder.PaymentStatus.PENDING)
        order_id = upi_order.data["id"]

        # Create Razorpay order (mocked external gateway call)
        with patch("apps.marketplace.views.create_razorpay_order", return_value={"id": "order_Test123"}):
            init = self.client.post(f"/api/v1/marketplace/orders/{order_id}/create-payment/")
        self.assertEqual(init.status_code, 200)
        self.assertEqual(init.data["razorpay_order_id"], "order_Test123")
        self.assertEqual(init.data["amount_paise"], 95000)

        # Invalid signature MUST NOT mark Paid
        bad_verify = self.client.post(
            f"/api/v1/marketplace/orders/{order_id}/verify-payment/",
            {
                "razorpay_order_id": "order_Test123",
                "razorpay_payment_id": "pay_Test999",
                "razorpay_signature": "bad_sig",
            },
            format="json",
        )
        self.assertEqual(bad_verify.status_code, 400)
        self.assertEqual(ProduceOrder.objects.get(pk=order_id).payment_status, ProduceOrder.PaymentStatus.FAILED)

        # Valid HMAC signature + Razorpay server verification -> Paid (order status stays Pending!)
        valid_sig = hmac.new(
            b"rzp_test_secret456",
            b"order_Test123|pay_Test999",
            hashlib.sha256,
        ).hexdigest()
        with patch(
            "apps.marketplace.views.fetch_razorpay_payment",
            return_value={
                "id": "pay_Test999",
                "order_id": "order_Test123",
                "amount": 95000,
                "currency": "INR",
                "status": "captured",
            },
        ):
            good_verify = self.client.post(
                f"/api/v1/marketplace/orders/{order_id}/verify-payment/",
                {
                    "razorpay_order_id": "order_Test123",
                    "razorpay_payment_id": "pay_Test999",
                    "razorpay_signature": valid_sig,
                },
                format="json",
            )
        self.assertEqual(good_verify.status_code, 200)
        self.assertEqual(good_verify.data["payment_status"], ProduceOrder.PaymentStatus.PAID)
        self.assertEqual(good_verify.data["status"], ProduceOrder.Status.PENDING)
        self.assertIsNotNone(good_verify.data["paid_at"])

        # Duplicate payment blocked
        self.assertEqual(self.client.post(f"/api/v1/marketplace/orders/{order_id}/create-payment/").status_code, 400)

        # Payment config endpoint reflects gateway + discount % without exposing secrets
        cfg = self.client.get("/api/v1/marketplace/payment-config/")
        self.assertEqual(cfg.status_code, 200)
        self.assertTrue(cfg.data["online_upi_enabled"])
        self.assertTrue(cfg.data["pay_at_pickup_enabled"])
        self.assertEqual(cfg.data["advance_discount_percent"], "5.00")

        # Duplicate order prevented when identical Idempotency-Key is retried
        idem_headers = {"HTTP_IDEMPOTENCY_KEY": "cart-item-req-001"}
        first_idem = self.client.post(
            "/api/v1/marketplace/orders/",
            {"listing": listing_id, "quantity": "2.00", "payment_method": "online_upi"},
            format="json",
            **idem_headers,
        )
        self.assertEqual(first_idem.status_code, 201)
        second_idem = self.client.post(
            "/api/v1/marketplace/orders/",
            {"listing": listing_id, "quantity": "2.00", "payment_method": "online_upi"},
            format="json",
            **idem_headers,
        )
        self.assertEqual(second_idem.status_code, 200)
        self.assertEqual(first_idem.data["id"], second_idem.data["id"])

        # Replaying a verified Razorpay payment_id across a different order is blocked
        with patch("apps.marketplace.views.create_razorpay_order", return_value={"id": "order_Replay456"}):
            self.assertEqual(
                self.client.post(f"/api/v1/marketplace/orders/{first_idem.data['id']}/create-payment/").status_code,
                200,
            )
        replay_sig = hmac.new(
            b"rzp_test_secret456",
            b"order_Replay456|pay_Test999",
            hashlib.sha256,
        ).hexdigest()
        replay = self.client.post(
            f"/api/v1/marketplace/orders/{first_idem.data['id']}/verify-payment/",
            {
                "razorpay_order_id": "order_Replay456",
                "razorpay_payment_id": "pay_Test999",
                "razorpay_signature": replay_sig,
            },
            format="json",
        )
        self.assertEqual(replay.status_code, 400)

        # 2) Pay at Pickup flow (no advance discount)
        pickup_order = self.client.post(
            "/api/v1/marketplace/orders/",
            {"listing": listing_id, "quantity": "5.00", "payment_method": "pay_at_pickup"},
            format="json",
        )
        self.assertEqual(pickup_order.status_code, 201)
        self.assertEqual(pickup_order.data["discount_amount"], "0.00")
        self.assertEqual(pickup_order.data["final_payable_amount"], "500.00")
        pickup_id = pickup_order.data["id"]

        # Cannot trigger online Razorpay checkout on Pay at Pickup order
        self.assertEqual(self.client.post(f"/api/v1/marketplace/orders/{pickup_id}/create-payment/").status_code, 400)

        # Buyer cannot confirm pickup payment
        self.assertEqual(self.client.post(f"/api/v1/marketplace/orders/{pickup_id}/confirm-pickup-payment/").status_code, 403)

        # Seller must accept order before confirming pickup payment
        self.client.force_authenticate(user=self.seller)
        self.assertEqual(self.client.post(f"/api/v1/marketplace/orders/{pickup_id}/confirm-pickup-payment/").status_code, 400)

        self.assertEqual(
            self.client.patch(
                f"/api/v1/marketplace/orders/{pickup_id}/",
                {"status": ProduceOrder.Status.ACCEPTED},
                format="json",
            ).status_code,
            200,
        )
        confirmed = self.client.post(f"/api/v1/marketplace/orders/{pickup_id}/confirm-pickup-payment/")
        self.assertEqual(confirmed.status_code, 200)
        self.assertEqual(confirmed.data["payment_status"], ProduceOrder.PaymentStatus.PAID)
        self.assertEqual(confirmed.data["status"], ProduceOrder.Status.ACCEPTED)

        # Duplicate confirmation blocked
        self.assertEqual(self.client.post(f"/api/v1/marketplace/orders/{pickup_id}/confirm-pickup-payment/").status_code, 400)

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_key123",
        RAZORPAY_KEY_SECRET="rzp_test_secret456",
    )
    def test_pickup_schedule_otp_verification_and_refund_flows(self):
        from django.utils import timezone

        self.client.force_authenticate(user=self.seller)
        listing_res = self._create_listing(quantity_available="30.00", price_per_unit="100.00", min_order_quantity="1.00")
        self.assertEqual(listing_res.status_code, 201)
        listing_id = listing_res.data["id"]

        # Past pickup date is rejected
        self.client.force_authenticate(user=self.buyer)
        yesterday = (timezone.localdate() - timedelta(days=1)).isoformat()
        past_res = self.client.post(
            "/api/v1/marketplace/orders/",
            {"listing": listing_id, "quantity": "2.00", "pickup_date": yesterday},
            format="json",
        )
        self.assertEqual(past_res.status_code, 400)

        # Future pickup date + slot accepted
        tomorrow = (timezone.localdate() + timedelta(days=1)).isoformat()
        order_res = self.client.post(
            "/api/v1/marketplace/orders/",
            {
                "listing": listing_id,
                "quantity": "3.00",
                "payment_method": "online_upi",
                "pickup_date": tomorrow,
                "pickup_time_slot": "09:00 AM - 12:00 PM",
            },
            format="json",
        )
        self.assertEqual(order_res.status_code, 201)
        self.assertEqual(order_res.data["pickup_date"], tomorrow)
        self.assertEqual(order_res.data["pickup_time_slot"], "09:00 AM - 12:00 PM")
        self.assertEqual(order_res.data["pickup_otp"], "")
        order_id = order_res.data["id"]

        # Simulate paid online payment
        ProduceOrder.objects.filter(pk=order_id).update(
            payment_status=ProduceOrder.PaymentStatus.PAID,
            razorpay_payment_id="pay_RefundTest1",
            final_payable_amount=Decimal("300.00"),
        )

        # Seller accepts & marks ready -> 6-digit OTP auto-generated
        self.client.force_authenticate(user=self.seller)
        self.assertEqual(
            self.client.patch(
                f"/api/v1/marketplace/orders/{order_id}/",
                {"status": ProduceOrder.Status.ACCEPTED},
                format="json",
            ).status_code,
            200,
        )
        ready_res = self.client.patch(
            f"/api/v1/marketplace/orders/{order_id}/",
            {"status": ProduceOrder.Status.READY},
            format="json",
        )
        self.assertEqual(ready_res.status_code, 200)
        # Seller MUST NOT see the buyer's pickup_otp
        self.assertEqual(ready_res.data["pickup_otp"], "")
        self.assertTrue(ready_res.data["has_pickup_otp"])

        # Buyer sees the 6-digit OTP
        self.client.force_authenticate(user=self.buyer)
        buyer_order = self.client.get(f"/api/v1/marketplace/orders/{order_id}/")
        self.assertEqual(buyer_order.status_code, 200)
        otp = buyer_order.data["pickup_otp"]
        self.assertRegex(otp, r"^\d{6}$")

        # Buyer cannot verify OTP themselves
        self.assertEqual(
            self.client.post(
                f"/api/v1/marketplace/orders/{order_id}/verify-pickup-otp/",
                {"otp": otp},
                format="json",
            ).status_code,
            403,
        )

        # Seller 5 wrong attempts lock OTP, then regenerate issues a new OTP
        self.client.force_authenticate(user=self.seller)
        wrong_otp = "000000" if otp != "000000" else "111111"
        for _ in range(5):
            bad_try = self.client.post(
                f"/api/v1/marketplace/orders/{order_id}/verify-pickup-otp/",
                {"otp": wrong_otp},
                format="json",
            )
            self.assertEqual(bad_try.status_code, 400)
        locked_try = self.client.post(
            f"/api/v1/marketplace/orders/{order_id}/verify-pickup-otp/",
            {"otp": otp},
            format="json",
        )
        self.assertEqual(locked_try.status_code, 429)

        regen = self.client.post(f"/api/v1/marketplace/orders/{order_id}/regenerate-pickup-otp/")
        self.assertEqual(regen.status_code, 200)

        self.client.force_authenticate(user=self.buyer)
        new_otp = self.client.get(f"/api/v1/marketplace/orders/{order_id}/").data["pickup_otp"]
        self.assertRegex(new_otp, r"^\d{6}$")

        # Seller verifies valid OTP -> order becomes DELIVERED & OTP cleared
        self.client.force_authenticate(user=self.seller)
        verified = self.client.post(
            f"/api/v1/marketplace/orders/{order_id}/verify-pickup-otp/",
            {"otp": new_otp},
            format="json",
        )
        self.assertEqual(verified.status_code, 200)
        self.assertEqual(verified.data["status"], ProduceOrder.Status.DELIVERED)
        self.assertIsNotNone(verified.data["pickup_verified_at"])
        self.assertFalse(verified.data["has_pickup_otp"])

        # Buyer cannot issue refund
        self.client.force_authenticate(user=self.buyer)
        self.assertEqual(
            self.client.post(
                f"/api/v1/marketplace/orders/{order_id}/refund/",
                {"reason": "Quality issue"},
                format="json",
            ).status_code,
            403,
        )

        # Seller issues Razorpay refund (mocked gateway)
        self.client.force_authenticate(user=self.seller)
        with patch(
            "apps.marketplace.views.create_razorpay_refund",
            return_value={"id": "rfnd_Test123", "status": "processed"},
        ):
            ref_res = self.client.post(
                f"/api/v1/marketplace/orders/{order_id}/refund/",
                {"reason": "Damaged crate"},
                format="json",
            )
        self.assertEqual(ref_res.status_code, 200)
        self.assertEqual(ref_res.data["payment_status"], ProduceOrder.PaymentStatus.REFUNDED)
        self.assertEqual(ref_res.data["refund_id"], "rfnd_Test123")
        self.assertEqual(ref_res.data["refund_amount"], "300.00")

        # Duplicate refund blocked
        self.assertEqual(
            self.client.post(
                f"/api/v1/marketplace/orders/{order_id}/refund/",
                {"reason": "Again"},
                format="json",
            ).status_code,
            400,
        )

    def test_device_push_token_registration_and_order_dispatch(self):
        self.client.force_authenticate(user=self.seller)
        listing_res = self._create_listing(quantity_available="20.00", price_per_unit="50.00", min_order_quantity="1.00")
        self.assertEqual(listing_res.status_code, 201)
        listing_id = listing_res.data["id"]

        # Invalid token rejected
        bad_tok = self.client.post(
            "/api/v1/marketplace/notifications/register-device/",
            {"token": "not-an-expo-token", "platform": "android"},
            format="json",
        )
        self.assertEqual(bad_tok.status_code, 400)

        # Valid Expo push token registered for seller
        ok_tok = self.client.post(
            "/api/v1/marketplace/notifications/register-device/",
            {"token": "ExponentPushToken[seller-test-token-1]", "platform": "android", "device_name": "Pixel 8"},
            format="json",
        )
        self.assertEqual(ok_tok.status_code, 201)

        # Buyer places order -> seller push dispatched on commit
        self.client.force_authenticate(user=self.buyer)
        with patch("apps.marketplace.views.dispatch_expo_push", return_value=1) as mock_push:
            with self.captureOnCommitCallbacks(execute=True):
                order_res = self.client.post(
                    "/api/v1/marketplace/orders/",
                    {"listing": listing_id, "quantity": "2.00"},
                    format="json",
                )
        self.assertEqual(order_res.status_code, 201)
        mock_push.assert_called()
        call_kwargs = mock_push.call_args.kwargs
        self.assertEqual(call_kwargs["tokens"], ["ExponentPushToken[seller-test-token-1]"])
        self.assertEqual(call_kwargs["title"], "New order request")

        # Unregister disables token
        self.client.force_authenticate(user=self.seller)
        unreg = self.client.post(
            "/api/v1/marketplace/notifications/unregister-device/",
            {"token": "ExponentPushToken[seller-test-token-1]"},
            format="json",
        )
        self.assertEqual(unreg.status_code, 200)

    def test_payment_config_and_create_payment_guard_missing_credentials_and_expose_merchant_upi(self):
        self.client.force_authenticate(user=self.seller)
        listing_res = self._create_listing(quantity_available="20.00", price_per_unit="150.00", min_order_quantity="1.00")
        self.assertEqual(listing_res.status_code, 201)
        listing_id = listing_res.data["id"]

        self.client.force_authenticate(user=self.buyer)
        order_res = self.client.post(
            "/api/v1/marketplace/orders/",
            {"listing": listing_id, "quantity": "2.00", "payment_method": "online_upi"},
            format="json",
        )
        self.assertEqual(order_res.status_code, 201)
        order_id = order_res.data["id"]

        # 1. Missing Razorpay credentials MUST return disabled config and HTTP 503 on create-payment
        with override_settings(RAZORPAY_KEY_ID="", RAZORPAY_KEY_SECRET="", MERCHANT_UPI_ID=""):
            cfg = self.client.get("/api/v1/marketplace/payment-config/")
            self.assertEqual(cfg.status_code, 200)
            self.assertFalse(cfg.data["online_upi_enabled"])
            self.assertFalse(cfg.data["direct_upi_enabled"])
            self.assertEqual(cfg.data["merchant_upi_id"], "")

            init_fail = self.client.post(f"/api/v1/marketplace/orders/{order_id}/create-payment/")
            self.assertEqual(init_fail.status_code, 503)
            self.assertIn("RAZORPAY_KEY_ID", init_fail.data["detail"])
            self.assertEqual(ProduceOrder.objects.get(pk=order_id).payment_status, ProduceOrder.PaymentStatus.PENDING)

        # 2. Invalid VPA is rejected cleanly without fallback hardcoding
        with override_settings(
            RAZORPAY_KEY_ID="rzp_test_key123",
            RAZORPAY_KEY_SECRET="rzp_test_secret456",
            MERCHANT_UPI_ID="not-a-valid-vpa",
            MERCHANT_UPI_NAME="AgriNest Farmers",
        ):
            cfg_bad_vpa = self.client.get("/api/v1/marketplace/payment-config/")
            self.assertEqual(cfg_bad_vpa.status_code, 200)
            self.assertTrue(cfg_bad_vpa.data["online_upi_enabled"])
            self.assertFalse(cfg_bad_vpa.data["direct_upi_enabled"])
            self.assertEqual(cfg_bad_vpa.data["merchant_upi_id"], "")

        # 3. Configured Razorpay + Merchant UPI exposes dynamic order, VPA, name, and reference
        with override_settings(
            RAZORPAY_KEY_ID="rzp_test_key123",
            RAZORPAY_KEY_SECRET="rzp_test_secret456",
            MERCHANT_UPI_ID="agrinest.market@icici",
            MERCHANT_UPI_NAME="AgriNest Fresh",
            ADVANCE_PAYMENT_DISCOUNT_PERCENT="10",
        ):
            cfg_ok = self.client.get("/api/v1/marketplace/payment-config/")
            self.assertEqual(cfg_ok.status_code, 200)
            self.assertTrue(cfg_ok.data["online_upi_enabled"])
            self.assertTrue(cfg_ok.data["direct_upi_enabled"])
            self.assertEqual(cfg_ok.data["merchant_upi_id"], "agrinest.market@icici")
            self.assertEqual(cfg_ok.data["merchant_name"], "AgriNest Fresh")

            with patch("apps.marketplace.views.create_razorpay_order", return_value={"id": "order_DynUpi123"}):
                init_ok = self.client.post(f"/api/v1/marketplace/orders/{order_id}/create-payment/")
            self.assertEqual(init_ok.status_code, 200)
            self.assertEqual(init_ok.data["merchant_upi_id"], "agrinest.market@icici")
            self.assertEqual(init_ok.data["merchant_name"], "AgriNest Fresh")
            self.assertEqual(init_ok.data["order_reference"], "order_DynUpi123")
            self.assertEqual(init_ok.data["razorpay_order_id"], "order_DynUpi123")
            self.assertEqual(init_ok.data["discount_amount"], "30.00")
            self.assertEqual(init_ok.data["final_payable_amount"], "270.00")
            # Initiating/returning from UPI intent does NOT mark order Paid
            self.assertEqual(ProduceOrder.objects.get(pk=order_id).payment_status, ProduceOrder.PaymentStatus.PENDING)

        # 4. Placeholder MERCHANT_UPI_ID is rejected cleanly and Seller's real UPI ID in Profile works
        self.client.force_authenticate(user=self.seller)
        bad_profile_vpa = self.client.patch("/api/v1/auth/me/", {"upi_id": "test@upi"}, format="json")
        self.assertEqual(bad_profile_vpa.status_code, 400)
        good_profile_vpa = self.client.patch("/api/v1/auth/me/", {"upi_id": "farmer.real@okicici"}, format="json")
        self.assertEqual(good_profile_vpa.status_code, 200)
        self.assertEqual(good_profile_vpa.data["upi_id"], "farmer.real@okicici")

        self.client.force_authenticate(user=self.buyer)
        with override_settings(
            RAZORPAY_KEY_ID="rzp_test_key123",
            RAZORPAY_KEY_SECRET="rzp_test_secret456",
            MERCHANT_UPI_ID="merchant@upi",
            MERCHANT_CATEGORY_CODE="5499",
        ):
            cfg_ph = self.client.get("/api/v1/marketplace/payment-config/")
            self.assertEqual(cfg_ph.status_code, 200)
            self.assertEqual(cfg_ph.data["merchant_upi_id"], "")
            self.assertIn("Placeholder", cfg_ph.data["upi_config_issue"])

            with patch("apps.marketplace.views.create_razorpay_order", return_value={"id": "order_DynUpi123"}):
                init_seller = self.client.post(f"/api/v1/marketplace/orders/{order_id}/create-payment/")
            self.assertEqual(init_seller.status_code, 200)
            self.assertEqual(init_seller.data["merchant_upi_id"], "farmer.real@okicici")
            self.assertEqual(init_seller.data["seller_upi_id"], "farmer.real@okicici")
            self.assertEqual(init_seller.data["upi_source"], "seller")
            self.assertEqual(init_seller.data["merchant_category_code"], "5499")
