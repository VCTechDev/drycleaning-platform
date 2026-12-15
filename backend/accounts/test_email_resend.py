"""Automated tests for Resend HTTPS API email integration and temporary test-mode routing."""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
from datetime import time
from io import BytesIO
from pathlib import Path
from unittest import mock

from anymail.exceptions import AnymailRequestsAPIError
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, TransactionTestCase, override_settings
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from config.email import (
    EmailTestRoutingError,
    check_email_configuration,
    deliver_email,
    prepare_email_delivery,
)
from logistics.models import DeliveryAgent
from shops.models import Shop, ShopApplication, ShopApplicationNotification
from shops.services import approve_shop_application
from users.models import User


class ResendBackendIntegrationTests(TestCase):
    """Verify django-anymail Resend backend behavior with mocked HTTPS API transport."""

    @override_settings(
        EMAIL_BACKEND="anymail.backends.resend.EmailBackend",
        DEFAULT_FROM_EMAIL="onboarding@resend.dev",
        ANYMAIL={
            "RESEND_API_KEY": "re_mocked_test_key_do_not_use",
            "REQUESTS_TIMEOUT": 5,
        },
        EMAIL_TEST_MODE=False,
        EMAIL_TEST_RECIPIENT="owner-test@example.com",
    )
    def test_resend_backend_posts_to_resend_https_api_without_redirect_when_test_mode_disabled(self):
        fake_response = mock.MagicMock()
        fake_response.status_code = 200
        fake_response.text = '{"id": "email_12345"}'
        fake_response.json.return_value = {"id": "email_12345"}

        with mock.patch("requests.Session.request", return_value=fake_response) as mock_request:
            sent_count = deliver_email(
                subject="VeeCleen password reset code",
                message="Your code is 654321.",
                recipient_list=["customer@example.com"],
                purpose="password_reset",
            )

        self.assertEqual(sent_count, 1)
        mock_request.assert_called_once()
        call_kwargs = mock_request.call_args.kwargs
        self.assertEqual(call_kwargs["method"], "POST")
        self.assertEqual(call_kwargs["url"], "https://api.resend.com/emails")
        self.assertEqual(call_kwargs["timeout"], 5)
        self.assertEqual(
            call_kwargs["headers"]["Authorization"],
            "Bearer re_mocked_test_key_do_not_use",
        )
        payload = json.loads(call_kwargs["data"])
        self.assertEqual(payload["from"], "onboarding@resend.dev")
        # Never silently redirect when EMAIL_TEST_MODE is disabled
        self.assertEqual(payload["to"], ["customer@example.com"])
        self.assertEqual(payload["subject"], "VeeCleen password reset code")
        self.assertEqual(payload["text"], "Your code is 654321.")

    @override_settings(
        EMAIL_BACKEND="anymail.backends.resend.EmailBackend",
        DEFAULT_FROM_EMAIL="onboarding@resend.dev",
        ANYMAIL={
            "RESEND_API_KEY": "re_mocked_test_key_do_not_use",
            "REQUESTS_TIMEOUT": 5,
        },
        EMAIL_TEST_MODE=True,
        EMAIL_TEST_RECIPIENT="verified-dev@example.com",
    )
    def test_resend_backend_routes_to_test_recipient_when_test_mode_enabled(self):
        fake_response = mock.MagicMock()
        fake_response.status_code = 200
        fake_response.text = '{"id": "email_67890"}'
        fake_response.json.return_value = {"id": "email_67890"}

        with mock.patch("requests.Session.request", return_value=fake_response) as mock_request, \
             self.assertLogs("config.email", level="INFO") as log_ctx:
            sent_count = deliver_email(
                subject="Your VeeCleen Delivery Agent Login Code",
                message="Your VeeCleen delivery agent login verification code is 998877.",
                recipient_list=["agent1@example.com"],
                purpose="delivery_agent_login_otp",
            )

        self.assertEqual(sent_count, 1)
        payload = json.loads(mock_request.call_args.kwargs["data"])
        self.assertEqual(payload["to"], ["verified-dev@example.com"])
        self.assertEqual(
            payload["subject"],
            "[TEST -> agent1@example.com] Your VeeCleen Delivery Agent Login Code",
        )
        self.assertIn("Intended recipient(s): agent1@example.com", payload["text"])

        joined_logs = "\n".join(log_ctx.output)
        self.assertIn("purpose=delivery_agent_login_otp", joined_logs)
        self.assertIn("intended_recipient_count=1", joined_logs)
        self.assertNotIn("agent1@example.com", joined_logs)
        self.assertNotIn("verified-dev@example.com", joined_logs)
        self.assertNotIn("998877", joined_logs)
        self.assertNotIn("re_mocked_test_key_do_not_use", joined_logs)

    @override_settings(
        EMAIL_BACKEND="anymail.backends.resend.EmailBackend",
        DEFAULT_FROM_EMAIL="onboarding@resend.dev",
        ANYMAIL={
            "RESEND_API_KEY": "re_mocked_test_key_do_not_use",
            "REQUESTS_TIMEOUT": 5,
        },
        EMAIL_TEST_MODE=False,
    )
    def test_resend_backend_raises_on_api_error_response(self):
        fake_response = mock.MagicMock()
        fake_response.status_code = 403
        fake_response.text = '{"statusCode": 403, "message": "Forbidden", "name": "validation_error"}'
        fake_response.json.return_value = {
            "statusCode": 403,
            "message": "Forbidden",
            "name": "validation_error",
        }

        with mock.patch("requests.Session.request", return_value=fake_response):
            with self.assertRaises(AnymailRequestsAPIError):
                deliver_email(
                    subject="Test",
                    message="Body",
                    recipient_list=["user@example.com"],
                )


class EmailTestModeConfigurationTests(TestCase):
    """Verify explicit temporary test-mode safeguards and system checks."""

    @override_settings(EMAIL_TEST_MODE=False, EMAIL_TEST_RECIPIENT="dev@example.com")
    def test_disabled_test_mode_preserves_original_recipients(self):
        subject, message, recipients = prepare_email_delivery(
            subject="Hello",
            message="OTP 123456",
            recipient_list=["real-user@example.com"],
        )
        self.assertEqual(subject, "Hello")
        self.assertEqual(message, "OTP 123456")
        self.assertEqual(recipients, ["real-user@example.com"])
        self.assertEqual(check_email_configuration(None), [])

    @override_settings(EMAIL_TEST_MODE=True, EMAIL_TEST_RECIPIENT="")
    def test_enabled_test_mode_without_recipient_fails_closed(self):
        with self.assertRaises(EmailTestRoutingError):
            prepare_email_delivery(
                subject="Hello",
                message="OTP 123456",
                recipient_list=["real-user@example.com"],
            )
        errors = check_email_configuration(None)
        self.assertEqual(len(errors), 1)
        self.assertEqual(errors[0].id, "config.email.E001")

    @override_settings(EMAIL_TEST_MODE=True, EMAIL_TEST_RECIPIENT="not-an-email")
    def test_enabled_test_mode_with_invalid_recipient_fails_closed(self):
        with self.assertRaises(EmailTestRoutingError):
            prepare_email_delivery(
                subject="Hello",
                message="OTP 123456",
                recipient_list=["real-user@example.com"],
            )
        errors = check_email_configuration(None)
        self.assertEqual(len(errors), 1)
        self.assertEqual(errors[0].id, "config.email.E001")

    def test_production_settings_select_resend_backend_and_disable_test_mode_by_default(self):
        backend_dir = str(Path(__file__).resolve().parent.parent)
        env = os.environ.copy()
        for key in (
            "EMAIL_BACKEND",
            "EMAIL_TEST_MODE",
            "EMAIL_TEST_RECIPIENT",
            "RESEND_API_KEY",
        ):
            env.pop(key, None)
        env["DJANGO_DEBUG"] = "False"
        env["DJANGO_SECRET_KEY"] = "test-prod-settings-key"
        env["RESEND_API_KEY"] = "re_mocked_prod_check_key"
        env["DJANGO_SETTINGS_MODULE"] = "config.settings"

        probe = (
            "import json, dotenv; "
            "dotenv.load_dotenv = lambda *a, **kw: False; "
            "import django; django.setup(); "
            "from django.conf import settings; "
            "print(json.dumps({"
            "'email_backend': settings.EMAIL_BACKEND, "
            "'email_test_mode': settings.EMAIL_TEST_MODE, "
            "'has_resend_key': bool(settings.ANYMAIL.get('RESEND_API_KEY'))"
            "}))"
        )
        result = subprocess.run(
            [sys.executable, "-c", probe],
            cwd=backend_dir,
            env=env,
            capture_output=True,
            text=True,
            check=True,
        )
        parsed = json.loads(result.stdout.strip())
        self.assertEqual(parsed["email_backend"], "anymail.backends.resend.EmailBackend")
        self.assertFalse(parsed["email_test_mode"])
        self.assertTrue(parsed["has_resend_key"])


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    DEFAULT_FROM_EMAIL="onboarding@resend.dev",
    EMAIL_TEST_MODE=True,
    EMAIL_TEST_RECIPIENT="verified-resend-owner@example.com",
    DELIVERY_AGENT_LOGIN_CHALLENGE_ID_SECRET="dedicated-challenge-id-secret-0123456789-32bytes",
    DELIVERY_AGENT_LOGIN_RATE_LIMIT_HMAC_SECRET="current-rate-limit-secret-0123456789",
    DELIVERY_AGENT_LOGIN_RATE_LIMIT_HMAC_KEY_VERSION="v2",
    DELIVERY_AGENT_LOGIN_RATE_LIMIT_LOCK_SECRET="stable-advisory-lock-secret-0123456789",
    DELIVERY_AGENT_LOGIN_TRUSTED_PROXY_CIDRS=[],
)
class EmailFlowsTemporaryRoutingTests(TransactionTestCase):
    """Verify all existing auth and shop email flows honor temporary test-mode routing."""

    def setUp(self):
        super().setUp()
        self.client = APIClient()
        mail.outbox = []
        self.password = "StrongPassword123!"
        self.customer = User.objects.create_user(
            username="flow_customer",
            email="customer-real@example.com",
            password=self.password,
            role="customer",
        )
        self.platform_admin = User.objects.create_user(
            username="flow_platform_admin",
            email="platform-real@example.com",
            password=self.password,
            role="platform_admin",
        )
        self.shop_admin = User.objects.create_user(
            username="flow_shop_admin",
            email="shopadmin-real@example.com",
            password=self.password,
            role="shop_admin",
        )
        self.shop = Shop.objects.create(
            shop_admin=self.shop_admin,
            shop_name="Flow Cleaners",
            contact_number="9876543210",
            address_line="10 Main St",
            city="Kochi",
            district="Ernakulam",
            state="Kerala",
            pincode="682001",
            opening_time=time(8, 0),
            closing_time=time(20, 0),
            is_approved=True,
        )
        self.agent_user = User.objects.create_user(
            username="flow_agent",
            email="agent-real@example.com",
            password=self.password,
            phone_number="+919876543299",
            role="delivery_agent",
        )
        self.agent = DeliveryAgent.objects.create(
            user=self.agent_user,
            shop=self.shop,
            shift_starts_at=time(8, 0),
            shift_ends_at=time(20, 0),
            is_active=True,
            is_online=True,
            email_verified=True,
            phone_verified=True,
        )

    def test_forgot_password_routes_to_test_recipient_and_verifies_otp(self):
        res = self.client.post(
            "/api/auth/forgot-password/",
            {"identifier": self.customer.username},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        sent_msg = mail.outbox[0]
        self.assertEqual(sent_msg.from_email, "onboarding@resend.dev")
        self.assertEqual(sent_msg.to, ["verified-resend-owner@example.com"])
        self.assertIn("customer-real@example.com", sent_msg.subject)
        self.assertIn("Intended recipient(s): customer-real@example.com", sent_msg.body)

        otp = re.search(r"\b\d{6}\b", sent_msg.body).group()
        verify_res = self.client.post(
            "/api/auth/verify-otp/",
            {"identifier": self.customer.username, "otp": otp},
            format="json",
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)

    def test_delivery_agent_login_otp_routes_to_test_recipient_and_verifies(self):
        res = self.client.post(
            "/api/auth/delivery-agent/request-otp/",
            {"identifier": self.agent.agent_id},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual(len(mail.outbox), 1)
        sent_msg = mail.outbox[0]
        self.assertEqual(sent_msg.to, ["verified-resend-owner@example.com"])
        self.assertIn("agent-real@example.com", sent_msg.subject)
        self.assertIn("Intended recipient(s): agent-real@example.com", sent_msg.body)

        otp = re.search(r"\b\d{6}\b", sent_msg.body).group()
        verify_res = self.client.post(
            "/api/auth/delivery-agent/verify-otp/",
            {"challenge_id": res.data["challenge_id"], "otp": otp},
            format="json",
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK, verify_res.data)
        self.assertIn("access", verify_res.data)

    def test_delivery_agent_email_verification_routes_to_test_recipient(self):
        self.agent.email_verified = False
        self.agent.save(update_fields=["email_verified"])

        res = self.client.post(
            "/api/auth/delivery-agent/verify-email/request/",
            {"identifier": self.agent.agent_id},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        sent_msg = mail.outbox[0]
        self.assertEqual(sent_msg.to, ["verified-resend-owner@example.com"])
        self.assertIn("agent-real@example.com", sent_msg.subject)
        self.assertIn("Intended recipient(s): agent-real@example.com", sent_msg.body)

    def test_shop_application_approval_routes_to_test_recipient(self):
        image_buffer = BytesIO()
        Image.new("RGB", (10, 10), color="blue").save(image_buffer, format="PNG")
        image_file = SimpleUploadedFile(
            "shop_logo.png",
            image_buffer.getvalue(),
            content_type="image/png",
        )

        with tempfile.TemporaryDirectory() as tmp_media_dir, \
             override_settings(MEDIA_ROOT=tmp_media_dir):
            application = ShopApplication.objects.create(
                access_token_hash="test-token-hash-resend-routing",
                owner_name="Maya Owner",
                email="applicant-real@example.com",
                phone_number="+919876543211",
                shop_name="Maya Cleaners",
                description="Test shop",
                image=image_file,
                address_line="50 Park Road",
                city="Kochi",
                district="Ernakulam",
                state="Kerala",
                pincode="682001",
                opening_time=time(9, 0),
                closing_time=time(18, 0),
                status=ShopApplication.STATUS_UNDER_REVIEW,
            )

            _, _, _, notification = approve_shop_application(application.pk, self.platform_admin)

        self.assertEqual(notification.status, ShopApplicationNotification.SENT)
        self.assertEqual(len(mail.outbox), 1)
        sent_msg = mail.outbox[0]
        self.assertEqual(sent_msg.to, ["verified-resend-owner@example.com"])
        self.assertIn("applicant-real@example.com", sent_msg.subject)
        self.assertIn("Intended recipient(s): applicant-real@example.com", sent_msg.body)
