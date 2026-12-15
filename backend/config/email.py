"""Shared email delivery and explicit temporary test-mode routing helpers."""

from __future__ import annotations

import logging
from typing import Callable, Iterable

from django.conf import settings
from django.core import checks
from django.core.exceptions import ImproperlyConfigured, ValidationError
from django.core.mail import send_mail as django_send_mail
from django.core.validators import validate_email


logger = logging.getLogger("config.email")


class EmailTestRoutingError(ImproperlyConfigured):
    """Raised when temporary email test mode is misconfigured or missing a recipient."""


def _parse_bool(value: object) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        return value.strip().lower() in ("true", "1", "yes")
    return bool(value)


def is_email_test_mode_enabled() -> bool:
    """Return True only when explicit temporary email test mode is enabled."""
    return _parse_bool(getattr(settings, "EMAIL_TEST_MODE", False))


def _validated_test_recipient() -> str:
    raw = str(getattr(settings, "EMAIL_TEST_RECIPIENT", "") or "").strip()
    if not raw:
        raise EmailTestRoutingError(
            "EMAIL_TEST_RECIPIENT must be configured when EMAIL_TEST_MODE is enabled."
        )
    try:
        validate_email(raw)
    except ValidationError as exc:
        raise EmailTestRoutingError(
            "EMAIL_TEST_RECIPIENT must be a valid email address when EMAIL_TEST_MODE is enabled."
        ) from exc
    return raw


def prepare_email_delivery(
    *,
    subject: str,
    message: str,
    recipient_list: Iterable[str],
    purpose: str = "general",
) -> tuple[str, str, list[str]]:
    """Resolve effective subject, body, and recipients for an outgoing email.

    When EMAIL_TEST_MODE is disabled, recipients and content pass through
    unchanged without silent redirection. When EMAIL_TEST_MODE is enabled,
    emails are explicitly routed to EMAIL_TEST_RECIPIENT with safe diagnostics
    identifying the original intended recipient(s).
    """
    intended_recipients = [
        str(addr).strip()
        for addr in (recipient_list or [])
        if str(addr).strip()
    ]
    if not intended_recipients:
        raise ValueError("Cannot deliver email without at least one recipient.")

    if not is_email_test_mode_enabled():
        return subject, message, intended_recipients

    test_recipient = _validated_test_recipient()
    intended_display = ", ".join(intended_recipients)

    effective_subject = f"[TEST -> {intended_display}] {subject}"
    effective_message = (
        f"{message}\n\n"
        "---\n"
        "[Temporary Email Test Mode]\n"
        f"Intended recipient(s): {intended_display}"
    )

    logger.info(
        "Temporary email test mode active: redirecting outgoing email "
        "(purpose=%s, intended_recipient_count=%d)",
        purpose,
        len(intended_recipients),
    )
    return effective_subject, effective_message, [test_recipient]


def deliver_email(
    *,
    subject: str,
    message: str,
    recipient_list: Iterable[str],
    from_email: str | None = None,
    purpose: str = "general",
    send_mail_fn: Callable[..., int] | None = None,
) -> int:
    """Send an email via Django's mail abstraction with optional test-mode routing."""
    effective_subject, effective_message, effective_recipients = prepare_email_delivery(
        subject=subject,
        message=message,
        recipient_list=recipient_list,
        purpose=purpose,
    )
    sender = send_mail_fn or django_send_mail
    return sender(
        subject=effective_subject,
        message=effective_message,
        from_email=from_email,
        recipient_list=effective_recipients,
        fail_silently=False,
    )


@checks.register()
def check_email_configuration(app_configs, **kwargs):
    """Validate temporary email test-mode configuration during Django system checks."""
    errors = []
    if is_email_test_mode_enabled():
        try:
            _validated_test_recipient()
        except EmailTestRoutingError as exc:
            errors.append(
                checks.Error(
                    str(exc),
                    id="config.email.E001",
                )
            )
    return errors
