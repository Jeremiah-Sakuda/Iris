"""Pydantic settings from environment."""
import logging

from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger(__name__)

_INSECURE_JWT_DEFAULTS = {"change-me-in-production", "change-me-use-secret-manager"}


class Settings(BaseSettings):
    """Application config from env vars (Cloud Run)."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    google_cloud_project: str = ""
    google_api_key: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash-exp"
    gemini_live_model: str = ""  # If set, use for Live API (e.g. gemini-2.0-flash-live-001)
    firestore_database: str = "(default)"
    jwt_secret: str = "change-me-in-production"
    sendgrid_api_key: str | None = None
    twilio_account_sid: str | None = None
    twilio_auth_token: str | None = None


settings = Settings()

if settings.jwt_secret in _INSECURE_JWT_DEFAULTS:
    logger.warning(
        "JWT_SECRET is set to an insecure default. "
        "Set a strong secret via environment variable or Secret Manager before production."
    )
