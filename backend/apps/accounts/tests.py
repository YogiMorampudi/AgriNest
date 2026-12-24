import re
from datetime import timedelta
from urllib.parse import parse_qs, unquote, urlparse

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core import mail
from django.test import TestCase
from unittest.mock import MagicMock, patch
import os
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken, UntypedToken

from .models import AccountProfile

User = get_user_model()


class AuthenticationApiTests(TestCase):
    def setUp(self):
        cache.clear()
        mail.outbox = []
        self.client = APIClient()

    def register(self, email="farmer@example.com", password="Field!Harvest2026"):
        return self.client.post(
            "/api/v1/auth/register/",
            {
                "full_name": "Asha Farmer",
                "email": email,
                "mobile_number": "+14155550123",
                "password": password,
                "password_confirmation": password,
                "country": "United States",
                "state": "California",
                "account_type": "farmer",
                "terms_accepted": True,
            },
            format="json",
        )

    def verify_email(self, message):
        token = re.search(r"https?://\S+/verify-email\?token=([^&\s]+)", message.body)
        self.assertIsNotNone(token)
        return self.client.post(
            "/api/v1/auth/verify-email/",
            {"token": unquote(token.group(1))},
            format="json",
        )

    def login(self, email="farmer@example.com", password="Field!Harvest2026"):
        return self.client.post(
            "/api/v1/auth/login/",
            {"email": email, "password": password, "client_type": "web"},
            format="json",
        )

    def test_registration_validates_password_and_prevents_duplicate_email(self):
        weak_password = self.register(password="weak")
        self.assertEqual(weak_password.status_code, 400)
        self.assertFalse(User.objects.filter(email="farmer@example.com").exists())

        response = self.register()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(mail.outbox), 1)
        self.assertFalse(AccountProfile.objects.get(user__email="farmer@example.com").email_verified)

        duplicate = self.register()
        self.assertEqual(duplicate.status_code, 400)
        self.assertIn("email", duplicate.data)

    def test_verification_login_refresh_rotation_and_logout(self):
        self.register()
        verification = self.verify_email(mail.outbox[0])
        self.assertEqual(verification.status_code, 200)

        login = self.login()
        self.assertEqual(login.status_code, 200)
        self.assertIn("access", login.data)
        old_refresh = self.client.cookies["agrinest_refresh"].value

        refreshed = self.client.post(
            "/api/v1/auth/refresh/",
            {"client_type": "web"},
            format="json",
        )
        self.assertEqual(refreshed.status_code, 200)
        old_token = OutstandingToken.objects.get(jti=UntypedToken(old_refresh)["jti"])
        self.assertTrue(BlacklistedToken.objects.filter(token=old_token).exists())
        new_refresh = self.client.cookies["agrinest_refresh"].value
        self.assertNotEqual(new_refresh, old_refresh)

        logout = self.client.post(
            "/api/v1/auth/logout/",
            {"client_type": "web"},
            format="json",
        )
        self.assertEqual(logout.status_code, 204)
        new_token = OutstandingToken.objects.get(jti=UntypedToken(new_refresh)["jti"])
        self.assertTrue(BlacklistedToken.objects.filter(token=new_token).exists())

    def test_mobile_client_jwt_login_refresh_rotation_and_logout(self):
        self.register(email="mobilefarmer@example.com")
        self.verify_email(mail.outbox[0])

        login = self.client.post(
            "/api/v1/auth/login/",
            {"email": "mobilefarmer@example.com", "password": "Field!Harvest2026", "client_type": "mobile"},
            format="json",
        )
        self.assertEqual(login.status_code, 200)
        self.assertIn("access", login.data)
        self.assertIn("refresh", login.data)
        self.assertIn("user", login.data)
        old_refresh = login.data["refresh"]

        refreshed = self.client.post(
            "/api/v1/auth/refresh/",
            {"client_type": "mobile", "refresh": old_refresh},
            format="json",
        )
        self.assertEqual(refreshed.status_code, 200)
        new_refresh = refreshed.data["refresh"]
        self.assertNotEqual(new_refresh, old_refresh)
        old_token = OutstandingToken.objects.get(jti=UntypedToken(old_refresh)["jti"])
        self.assertTrue(BlacklistedToken.objects.filter(token=old_token).exists())

        logout = self.client.post(
            "/api/v1/auth/logout/",
            {"client_type": "mobile", "refresh": new_refresh},
            format="json",
        )
        self.assertEqual(logout.status_code, 204)
        new_token = OutstandingToken.objects.get(jti=UntypedToken(new_refresh)["jti"])
        self.assertTrue(BlacklistedToken.objects.filter(token=new_token).exists())

    def test_invalid_credentials_and_unverified_email_are_rejected(self):
        self.register()
        unverified = self.login()
        self.assertEqual(unverified.status_code, 403)
        self.verify_email(mail.outbox[0])

        invalid = self.login(password="incorrect")
        self.assertEqual(invalid.status_code, 401)

    def test_resend_verification_sends_a_link_without_revealing_account_state(self):
        unknown = self.client.post(
            "/api/v1/auth/resend-verification/",
            {"email": "missing@example.com"},
            format="json",
        )
        self.assertEqual(unknown.status_code, 202)
        self.assertEqual(len(mail.outbox), 0)

        self.register()
        resent = self.client.post(
            "/api/v1/auth/resend-verification/",
            {"email": "farmer@example.com"},
            format="json",
        )
        self.assertEqual(resent.status_code, 202)
        self.assertEqual(len(mail.outbox), 2)

    def test_password_reset_revokes_existing_refresh_tokens(self):
        self.register()
        self.verify_email(mail.outbox[0])
        login = self.login()
        self.assertEqual(login.status_code, 200)

        requested = self.client.post(
            "/api/v1/auth/forgot-password/",
            {"email": "farmer@example.com"},
            format="json",
        )
        self.assertEqual(requested.status_code, 202)
        reset_email = mail.outbox[-1]
        query = parse_qs(urlparse(re.search(r"https?://\S+", reset_email.body).group(0)).query)
        reset = self.client.post(
            "/api/v1/auth/reset-password/",
            {
                "uid": query["uid"][0],
                "token": query["token"][0],
                "password": "NewField!Harvest2026",
                "password_confirmation": "NewField!Harvest2026",
            },
            format="json",
        )
        self.assertEqual(reset.status_code, 200)
        old_refresh = self.client.cookies["agrinest_refresh"].value
        old_token = OutstandingToken.objects.get(jti=UntypedToken(old_refresh)["jti"])
        self.assertTrue(BlacklistedToken.objects.filter(token=old_token).exists())

        self.assertEqual(self.login(password="Field!Harvest2026").status_code, 401)
        self.assertEqual(self.login(password="NewField!Harvest2026").status_code, 200)

    def test_private_profile_rejects_anonymous_requests(self):
        response = self.client.get("/api/v1/auth/me/")
        self.assertEqual(response.status_code, 401)

    def test_cookie_auth_endpoints_require_a_csrf_token(self):
        client = APIClient(enforce_csrf_checks=True)
        blocked = client.post(
            "/api/v1/auth/login/",
            {"email": "missing@example.com", "password": "irrelevant"},
            format="json",
        )
        self.assertEqual(blocked.status_code, 403)

        csrf = client.get("/api/v1/auth/csrf/")
        self.assertEqual(csrf.status_code, 200)
        allowed = client.post(
            "/api/v1/auth/login/",
            {"email": "missing@example.com", "password": "irrelevant"},
            format="json",
            HTTP_X_CSRFTOKEN=csrf.json()["csrfToken"],
        )
        self.assertEqual(allowed.status_code, 401)

    def test_expired_access_and_refresh_tokens_are_rejected(self):
        self.register()
        self.verify_email(mail.outbox[0])
        self.assertEqual(self.login().status_code, 200)

        user = User.objects.get(email="farmer@example.com")
        expired_access = AccessToken.for_user(user)
        expired_access.set_exp(lifetime=timedelta(seconds=-1))
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {expired_access}")
        self.assertEqual(self.client.get("/api/v1/auth/me/").status_code, 401)

        self.client.credentials()
        expired_refresh = RefreshToken(self.client.cookies["agrinest_refresh"].value)
        expired_refresh.set_exp(lifetime=timedelta(seconds=-1))
        self.client.cookies["agrinest_refresh"] = str(expired_refresh)
        response = self.client.post(
            "/api/v1/auth/refresh/",
            {"client_type": "web"},
            format="json",
        )
        self.assertEqual(response.status_code, 401)

    def test_login_by_email_works_when_username_differs_and_profile_syncs_name(self):
        user = User.objects.create_user(
            username="staff_handle",
            email="staff@example.com",
            password="Field!Harvest2026",
            is_staff=True,
        )
        login = self.login(email="staff@example.com", password="Field!Harvest2026")
        self.assertEqual(login.status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")
        patched = self.client.patch(
            "/api/v1/auth/me/",
            {"full_name": "Priya Patel"},
            format="json",
        )
        self.assertEqual(patched.status_code, 200)
        user.refresh_from_db()
        self.assertEqual(user.first_name, "Priya")
        self.assertEqual(user.last_name, "Patel")

    def test_send_account_email_uses_brevo_https_api_when_configured(self):
        import io
        import json
        import urllib.error
        from .emailing import EmailConfigurationError, EmailDeliveryError, get_email_configuration_issues, send_account_email

        mock_resp = MagicMock()
        mock_resp.status = 201
        mock_resp.__enter__.return_value = mock_resp
        mock_resp.__exit__.return_value = False

        # Strips accidental surrounding quotes/whitespace and uses api-key (not Authorization)
        with patch.dict(os.environ, {"BREVO_API_KEY": '  "xkeysib-test123456"  ', "RESEND_API_KEY": ""}):
            with patch("urllib.request.urlopen", return_value=mock_resp) as mock_open:
                send_account_email("Verify", "Body text", "user@example.com")
                self.assertEqual(mock_open.call_count, 1)
                req = mock_open.call_args.args[0]
                self.assertEqual(req.full_url, "https://api.brevo.com/v3/smtp/email")
                self.assertEqual(req.get_header("Api-key"), "xkeysib-test123456")
                self.assertIsNone(req.get_header("Authorization"))
                payload = json.loads(req.data.decode("utf-8"))
                self.assertEqual(payload["to"], [{"email": "user@example.com"}])
                self.assertEqual(payload["textContent"], "Body text")

        # Rejects SMTP key (xsmtpsib-) without leaking secret
        smtp_secret = "xsmtpsib-super-secret-value"
        with patch.dict(os.environ, {"BREVO_API_KEY": smtp_secret, "RESEND_API_KEY": ""}):
            issues = get_email_configuration_issues()
            self.assertTrue(any(code == "agrinest.E001" for code, _ in issues))
            with self.assertLogs("apps.accounts.emailing", level="ERROR") as logs:
                with self.assertRaises(EmailConfigurationError) as ctx:
                    send_account_email("Verify", "Body", "user@example.com")
            self.assertNotIn(smtp_secret, str(ctx.exception))
            self.assertNotIn(smtp_secret, "\n".join(logs.output))

        # Handles Resend Authorization: Bearer header
        with patch.dict(os.environ, {"RESEND_API_KEY": "re_test_key_999", "BREVO_API_KEY": ""}):
            with patch("urllib.request.urlopen", return_value=mock_resp) as mock_open:
                send_account_email("Verify", "Body", "user@example.com")
                req = mock_open.call_args.args[0]
                self.assertEqual(req.full_url, "https://api.resend.com/emails")
                self.assertEqual(req.get_header("Authorization"), "Bearer re_test_key_999")

        # Handles Brevo HTTP 401 safely, redacts secret from logs, and never crashes registration/resend
        api_secret = "xkeysib-secret-never-log"
        http_401 = urllib.error.HTTPError(
            url="https://api.brevo.com/v3/smtp/email",
            code=401,
            msg="Unauthorized",
            hdrs={},
            fp=io.BytesIO(json.dumps({"code": "unauthorized", "message": f"Bad key {api_secret}"}).encode("utf-8")),
        )
        with patch.dict(os.environ, {"BREVO_API_KEY": api_secret, "RESEND_API_KEY": ""}):
            with patch("urllib.request.urlopen", side_effect=http_401):
                with self.assertLogs("apps.accounts.emailing", level="ERROR") as logs:
                    reg = self.register(email="safe401@example.com")
                self.assertEqual(reg.status_code, 503)
                self.assertNotIn(api_secret, str(reg.data))
                self.assertNotIn(api_secret, "\n".join(logs.output))
                # Account remains unverified — security preserved
                self.assertFalse(AccountProfile.objects.get(user__email="safe401@example.com").email_verified)

                resend = self.client.post(
                    "/api/v1/auth/resend-verification/",
                    {"email": "safe401@example.com"},
                    format="json",
                )
                self.assertEqual(resend.status_code, 503)
                self.assertNotIn(api_secret, str(resend.data))

            with patch("urllib.request.urlopen", side_effect=urllib.error.HTTPError(
                url="https://api.brevo.com/v3/smtp/email",
                code=401,
                msg="Unauthorized",
                hdrs={},
                fp=io.BytesIO(b'{"message":"unauthorized"}'),
            )):
                with self.assertRaises(EmailDeliveryError):
                    send_account_email("Verify", "Body", "user@example.com")

    def test_in_app_account_deletion_authorization_anonymization_and_isolation(self):
        from decimal import Decimal
        from apps.farms.models import Farm, FarmMembership
        from apps.marketplace.models import (
            DevicePushToken,
            ListingEnquiry,
            MarketplaceNotification,
            ProduceListing,
            ProduceOrder,
            SavedListing,
        )

        # Unauthenticated deletion rejected
        self.assertEqual(
            self.client.post("/api/v1/auth/delete-account/", {"password": "x", "confirmation": "DELETE"}, format="json").status_code,
            401,
        )

        # Provision buyer, seller, and unrelated teammate
        self.register(email="buyer_del@example.com")
        self.verify_email(mail.outbox[-1])
        self.register(email="seller_del@example.com")
        self.verify_email(mail.outbox[-1])
        self.register(email="other_del@example.com")
        self.verify_email(mail.outbox[-1])

        buyer = User.objects.get(email="buyer_del@example.com")
        seller = User.objects.get(email="seller_del@example.com")
        other = User.objects.get(email="other_del@example.com")

        seller_farm = Farm.objects.create(
            owner=seller,
            name="Seller Orchard",
            location="Vijayawada",
            land_area_acres=Decimal("4.00"),
        )
        buyer_solo_farm = Farm.objects.create(
            owner=buyer,
            name="Buyer Home Plot",
            location="Guntur",
            land_area_acres=Decimal("1.50"),
        )
        FarmMembership.objects.create(farm=seller_farm, user=buyer, role=FarmMembership.Role.FARM_WORKER)

        listing = ProduceListing.objects.create(
            seller=seller,
            farm=seller_farm,
            title="Fresh Mangoes",
            price_per_unit=Decimal("80.00"),
            unit="kg",
            quantity_available=Decimal("25.00"),
            location_name="Vijayawada",
        )
        SavedListing.objects.create(user=buyer, listing=listing)
        ListingEnquiry.objects.create(listing=listing, sender=buyer, recipient=seller, message="Available?")
        DevicePushToken.objects.create(user=buyer, token="ExponentPushToken[buyer-del-1]", platform="android")

        paid_order = ProduceOrder.objects.create(
            listing=listing,
            buyer=buyer,
            seller=seller,
            quantity=Decimal("2.00"),
            unit_price=Decimal("80.00"),
            total_price=Decimal("160.00"),
            final_payable_amount=Decimal("160.00"),
            status=ProduceOrder.Status.ACCEPTED,
            payment_status=ProduceOrder.PaymentStatus.PAID,
            delivery_location="123 Buyer Street",
            contact_phone="+14155550123",
            notes="Gate code 44",
        )
        pending_order = ProduceOrder.objects.create(
            listing=listing,
            buyer=buyer,
            seller=seller,
            quantity=Decimal("1.00"),
            unit_price=Decimal("80.00"),
            total_price=Decimal("80.00"),
            final_payable_amount=Decimal("80.00"),
            status=ProduceOrder.Status.PENDING,
            delivery_location="123 Buyer Street",
            contact_phone="+14155550123",
        )
        MarketplaceNotification.objects.create(recipient=buyer, order=paid_order, title="Accepted", message="Accepted")

        # Sign in as buyer (mobile tokens)
        buyer_login = self.client.post(
            "/api/v1/auth/login/",
            {"email": "buyer_del@example.com", "password": "Field!Harvest2026", "client_type": "mobile"},
            format="json",
        )
        self.assertEqual(buyer_login.status_code, 200)
        buyer_access = buyer_login.data["access"]
        buyer_refresh = buyer_login.data["refresh"]

        # Unrelated user deleting themselves NEVER affects buyer or seller
        other_login = self.client.post(
            "/api/v1/auth/login/",
            {"email": "other_del@example.com", "password": "Field!Harvest2026", "client_type": "mobile"},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {other_login.data['access']}")
        other_del = self.client.post(
            "/api/v1/auth/delete-account/",
            {"password": "Field!Harvest2026", "confirmation": "DELETE", "user_id": seller.pk},
            format="json",
        )
        self.assertEqual(other_del.status_code, 200)
        seller.refresh_from_db()
        buyer.refresh_from_db()
        self.assertTrue(seller.is_active)
        self.assertTrue(buyer.is_active)

        # Wrong password & wrong confirmation rejected for buyer
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {buyer_access}")
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/delete-account/",
                {"password": "WrongPassword!99", "confirmation": "DELETE"},
                format="json",
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/delete-account/",
                {"password": "Field!Harvest2026", "confirmation": "CANCEL"},
                format="json",
            ).status_code,
            400,
        )

        # Valid in-app deletion succeeds and anonymizes personal data while keeping seller order history
        deleted = self.client.post(
            "/api/v1/auth/delete-account/",
            {"password": "Field!Harvest2026", "confirmation": "DELETE"},
            format="json",
        )
        self.assertEqual(deleted.status_code, 200)
        self.assertNotIn("buyer_del@example.com", str(deleted.data))

        buyer.refresh_from_db()
        buyer_profile = AccountProfile.objects.get(user=buyer)
        self.assertFalse(buyer.is_active)
        self.assertFalse(buyer.has_usable_password())
        self.assertTrue(buyer.email.endswith("@deleted.agrinest.invalid"))
        self.assertEqual(buyer_profile.full_name, "Deleted Account")
        self.assertEqual(buyer_profile.mobile_number, "")
        self.assertEqual(buyer_profile.country, "")
        self.assertEqual(buyer_profile.state, "")
        self.assertFalse(Farm.objects.filter(pk=buyer_solo_farm.pk).exists())
        self.assertFalse(FarmMembership.objects.filter(user=buyer).exists())
        self.assertFalse(SavedListing.objects.filter(user=buyer).exists())
        self.assertFalse(ListingEnquiry.objects.filter(sender=buyer).exists())
        self.assertFalse(DevicePushToken.objects.filter(user=buyer).exists())
        self.assertFalse(MarketplaceNotification.objects.filter(recipient=buyer).exists())

        # Old JWT access & refresh tokens are rejected
        self.assertEqual(self.client.get("/api/v1/auth/me/").status_code, 401)
        self.client.credentials()
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/refresh/",
                {"client_type": "mobile", "refresh": buyer_refresh},
                format="json",
            ).status_code,
            401,
        )

        # Counterparty (seller) still sees paid order intact with anonymized buyer PII
        paid_order.refresh_from_db()
        pending_order.refresh_from_db()
        self.assertEqual(paid_order.status, ProduceOrder.Status.ACCEPTED)
        self.assertEqual(paid_order.total_price, Decimal("160.00"))
        self.assertEqual(paid_order.delivery_location, "")
        self.assertEqual(paid_order.contact_phone, "")
        self.assertEqual(paid_order.notes, "")
        self.assertEqual(pending_order.status, ProduceOrder.Status.CANCELLED)

        # Super admin self-deletion blocked
        admin = User.objects.create_superuser(
            username="super@example.com",
            email="super@example.com",
            password="Field!Harvest2026",
        )
        admin_login = self.client.post(
            "/api/v1/auth/login/",
            {"email": "super@example.com", "password": "Field!Harvest2026", "client_type": "mobile"},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_login.data['access']}")
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/delete-account/",
                {"password": "Field!Harvest2026", "confirmation": "DELETE"},
                format="json",
            ).status_code,
            400,
        )

    def test_public_account_deletion_request_and_confirmation_hides_user_data(self):
        from decimal import Decimal
        from apps.farms.models import Farm
        from apps.marketplace.models import ProduceListing, ProduceOrder

        self.register(email="publicdel@example.com")
        self.verify_email(mail.outbox[-1])
        self.register(email="publicbuyer@example.com")
        self.verify_email(mail.outbox[-1])
        mail.outbox = []

        seller = User.objects.get(email="publicdel@example.com")
        buyer = User.objects.get(email="publicbuyer@example.com")
        farm = Farm.objects.create(
            owner=seller,
            name="Seller Protected Farm",
            location="Khammam",
            land_area_acres=Decimal("5.00"),
        )
        ordered_listing = ProduceListing.objects.create(
            seller=seller,
            farm=farm,
            title="Ordered Paddy",
            price_per_unit=Decimal("30.00"),
            unit="kg",
            quantity_available=Decimal("40.00"),
            location_name="Khammam",
        )
        unordered_listing = ProduceListing.objects.create(
            seller=seller,
            farm=farm,
            title="Draft Chillies",
            price_per_unit=Decimal("90.00"),
            unit="kg",
            quantity_available=Decimal("10.00"),
            location_name="Khammam",
        )
        ProduceOrder.objects.create(
            listing=ordered_listing,
            buyer=buyer,
            seller=seller,
            quantity=Decimal("5.00"),
            unit_price=Decimal("30.00"),
            total_price=Decimal("150.00"),
            final_payable_amount=Decimal("150.00"),
            status=ProduceOrder.Status.DELIVERED,
            payment_status=ProduceOrder.PaymentStatus.PAID,
        )

        # Unknown email returns identical non-leaking 202 without sending email
        unknown_res = self.client.post(
            "/api/v1/auth/request-account-deletion/",
            {"email": "nobody@example.com"},
            format="json",
        )
        self.assertEqual(unknown_res.status_code, 202)
        self.assertEqual(len(mail.outbox), 0)

        # Known email returns generic 202 and sends signed deletion link
        known_res = self.client.post(
            "/api/v1/auth/request-account-deletion/",
            {"email": "publicdel@example.com", "reason": "Switching devices"},
            format="json",
        )
        self.assertEqual(known_res.status_code, 202)
        self.assertEqual(known_res.data, unknown_res.data)
        self.assertEqual(len(mail.outbox), 1)
        token_match = re.search(r"https?://\S+/delete-account\?token=([^&\s]+)", mail.outbox[0].body)
        self.assertIsNotNone(token_match)
        del_token = unquote(token_match.group(1))

        # Invalid token rejected
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/confirm-account-deletion/",
                {"token": "tampered-token", "confirmation": "DELETE"},
                format="json",
            ).status_code,
            400,
        )

        # Valid token completes deletion without exposing PII and preserves historical order (PROTECT safe)
        confirm_res = self.client.post(
            "/api/v1/auth/confirm-account-deletion/",
            {"token": del_token, "confirmation": "DELETE"},
            format="json",
        )
        self.assertEqual(confirm_res.status_code, 200)
        self.assertNotIn("publicdel@example.com", str(confirm_res.data))
        self.assertNotIn("Asha Farmer", str(confirm_res.data))

        seller.refresh_from_db()
        ordered_listing.refresh_from_db()
        self.assertFalse(seller.is_active)
        self.assertFalse(ProduceListing.objects.filter(pk=unordered_listing.pk).exists())
        self.assertEqual(ordered_listing.availability_status, ProduceListing.AvailabilityStatus.PAUSED)
        self.assertEqual(ordered_listing.location_name, "Unavailable")
        self.assertEqual(ProduceOrder.objects.filter(listing=ordered_listing).count(), 1)

        # Single-use token: replay returns 400
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/confirm-account-deletion/",
                {"token": del_token, "confirmation": "DELETE"},
                format="json",
            ).status_code,
            400,
        )

    def test_https_mobile_auth_works_without_browser_referer_while_web_csrf_remains_enforced(self):
        self.register(email="httpsmobile@example.com")
        self.verify_email(mail.outbox[-1])

        client = APIClient(enforce_csrf_checks=True)
        https_headers = {"HTTP_X_FORWARDED_PROTO": "https", "HTTP_HOST": "testserver"}

        # 1. Native mobile missing X-CSRFToken MUST still be blocked with 403
        blocked_no_token = client.post(
            "/api/v1/auth/login/",
            {"email": "httpsmobile@example.com", "password": "Field!Harvest2026", "client_type": "mobile"},
            format="json",
            **https_headers,
        )
        self.assertEqual(blocked_no_token.status_code, 403)

        # 2. Fetch /csrf/ over HTTPS and log in WITHOUT Origin or Referer (simulating Android OkHttp APK)
        csrf_res = client.get("/api/v1/auth/csrf/", **https_headers)
        self.assertEqual(csrf_res.status_code, 200)
        token = csrf_res.json()["csrfToken"]

        mobile_login = client.post(
            "/api/v1/auth/login/",
            {"email": "httpsmobile@example.com", "password": "Field!Harvest2026", "client_type": "mobile"},
            format="json",
            HTTP_X_CSRFTOKEN=token,
            **https_headers,
        )
        self.assertEqual(mobile_login.status_code, 200)
        self.assertIn("access", mobile_login.data)
        self.assertIn("refresh", mobile_login.data)

        # 3. Also succeeds over HTTPS if Android WebView CookieManager drops csrftoken cookie
        cookie_less = APIClient(enforce_csrf_checks=True)
        mobile_refresh = cookie_less.post(
            "/api/v1/auth/refresh/",
            {"client_type": "mobile", "refresh": mobile_login.data["refresh"]},
            format="json",
            HTTP_X_CSRFTOKEN=token,
            **https_headers,
        )
        self.assertEqual(mobile_refresh.status_code, 200)
        self.assertIn("access", mobile_refresh.data)
        self.assertIn("refresh", mobile_refresh.data)

        # 4. Native client sending explicit trusted API Referer over HTTPS also succeeds,
        # while untrusted Referer is still rejected with 403
        with_referer = client.post(
            "/api/v1/auth/logout/",
            {"client_type": "mobile", "refresh": mobile_refresh.data["refresh"]},
            format="json",
            HTTP_X_CSRFTOKEN=token,
            HTTP_REFERER="https://testserver/",
            **https_headers,
        )
        self.assertEqual(with_referer.status_code, 204)

        evil_referer = client.post(
            "/api/v1/auth/login/",
            {"email": "httpsmobile@example.com", "password": "Field!Harvest2026", "client_type": "mobile"},
            format="json",
            HTTP_X_CSRFTOKEN=token,
            HTTP_REFERER="https://evil.example/",
            **https_headers,
        )
        self.assertEqual(evil_referer.status_code, 403)

        # 5. Browser/Web CSRF enforcement remains strict even if body lies client_type='mobile'
        evil_origin = client.post(
            "/api/v1/auth/login/",
            {"email": "httpsmobile@example.com", "password": "Field!Harvest2026", "client_type": "mobile"},
            format="json",
            HTTP_X_CSRFTOKEN=token,
            HTTP_ORIGIN="https://evil.example",
            **https_headers,
        )
        self.assertEqual(evil_origin.status_code, 403)

        sec_fetch = client.post(
            "/api/v1/auth/login/",
            {"email": "httpsmobile@example.com", "password": "Field!Harvest2026", "client_type": "mobile"},
            format="json",
            HTTP_X_CSRFTOKEN=token,
            HTTP_SEC_FETCH_SITE="cross-site",
            **https_headers,
        )
        self.assertEqual(sec_fetch.status_code, 403)

        web_without_referer = client.post(
            "/api/v1/auth/login/",
            {"email": "httpsmobile@example.com", "password": "Field!Harvest2026", "client_type": "web"},
            format="json",
            HTTP_X_CSRFTOKEN=token,
            **https_headers,
        )
        self.assertEqual(web_without_referer.status_code, 403)
