"""Security helpers: fail-closed X-API-Key verification with timing-safe comparison."""
from __future__ import annotations

import hmac
import re
from fastapi import Header, HTTPException, status

from app.core.config import get_env_str, is_insecure_dev_allowed

_SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9\-_]{0,119}$")
_CODE_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9\-_]{0,63}$")


def verify_api_key(x_api_key: str | None = Header(default=None, alias="X-API-Key")) -> None:
    """
    Fail-closed API key authentication for internal endpoints.
    - When AI_API_KEY is configured: requires timing-safe match via hmac.compare_digest.
    - When AI_API_KEY is NOT configured:
      * Rejects with 503/401 by default (production & staging fail-closed).
      * Only permits unauthenticated access when AI_ALLOW_INSECURE_DEV=true AND not in production.
    """
    expected = get_env_str("AI_API_KEY", "")
    if not expected:
        if is_insecure_dev_allowed():
            return
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI_API_KEY is not configured; internal endpoint is locked (fail-closed).",
        )

    provided = (x_api_key or "").strip()
    if not provided or not hmac.compare_digest(provided, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid X-API-Key header",
        )


def validate_slug(value: str | None, field_name: str = "slug") -> str | None:
    if value is None:
        return None
    cleaned = value.strip().lower()
    if not cleaned:
        return None
    if not _SLUG_RE.match(cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid {field_name} format.",
        )
    return cleaned


def validate_component_codes(codes: list[str] | None) -> list[str]:
    if not codes:
        return []
    result: list[str] = []
    seen: set[str] = set()
    for raw in codes[:40]:
        cleaned = raw.strip()
        if not cleaned:
            continue
        if not _CODE_RE.match(cleaned):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid component code format: '{cleaned[:24]}'.",
            )
        low = cleaned.lower()
        if low not in seen:
            seen.add(low)
            result.append(cleaned)
    return result
