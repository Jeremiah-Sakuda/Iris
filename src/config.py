"""Pydantic settings from environment."""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application config from env vars (Cloud Run)."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    google_cloud_project: str = ""
    gemini_model: str = "gemini-2.0-flash-exp"
    gemini_live_model: str = ""  # If set, use for Live API (e.g. gemini-2.0-flash-live-001)
    firestore_database: str = "(default)"
    jwt_secret: str = "change-me-in-production"
    sendgrid_api_key: str | None = None
    twilio_account_sid: str | None = None
    twilio_auth_token: str | None = None


settings = Settings()
