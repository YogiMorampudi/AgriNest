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
