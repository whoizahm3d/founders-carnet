import json
import logging
import os
import re
from functools import lru_cache
from pathlib import Path

from pydantic import (
    AliasChoices,
    EmailStr,
    Field,
    SecretStr,
    field_validator,
    model_validator,
)
from pydantic_settings import BaseSettings, SettingsConfigDict

_REPOSITORY_ROOT = Path(__file__).resolve().parents[2]
_BACKEND_DOTENV_PATH = _REPOSITORY_ROOT / "backend" / ".env"
_DEFAULT_EMBEDDING_MODEL = "intfloat/multilingual-e5-base"
_DEFAULT_COMPLIANCE_REFUSAL_THRESHOLDS = {
    "intfloat/multilingual-e5-base": 0.8428,
    "sentence-transformers/paraphrase-multilingual-mpnet-base-v2": 0.532562,
}
_VERIFICATION_CONFIG = json.loads(Path(__file__).with_name("verification_config.json").read_text(encoding="utf-8"))
logger = logging.getLogger(__name__)


class Settings(BaseSettings):
    app_name: str = "Founders Carnet API"
    app_env: str = Field(default="development", validation_alias="APP_ENV")
    rate_limit_enabled: bool = Field(default=True, validation_alias="RATE_LIMIT_ENABLED")
    rate_limit_storage_uri: str | None = Field(default=None, validation_alias="RATE_LIMIT_STORAGE_URI")
    auth_rate_limit_per_minute: int = Field(default=10, ge=1, le=1000, validation_alias="AUTH_RATE_LIMIT_PER_MINUTE")
    ai_rate_limit_per_minute: int = Field(default=20, ge=1, le=1000, validation_alias="AI_RATE_LIMIT_PER_MINUTE")
    cors_allowed_origins: str = Field(default="http://localhost:3000", validation_alias="CORS_ALLOWED_ORIGINS")
    password_reset_url: str | None = Field(default=None, validation_alias="PASSWORD_RESET_URL")
    email_verification_url: str = Field(
        default="http://localhost:3000/verify-email",
        validation_alias="EMAIL_VERIFICATION_URL",
    )
    email_verification_ttl_hours: int = Field(
        default=24,
        ge=1,
        le=168,
        validation_alias="EMAIL_VERIFICATION_TTL_HOURS",
    )
    account_deletion_grace_days: int = Field(
        default=14,
        ge=1,
        le=365,
        validation_alias=AliasChoices("ACCOUNT_DELETION_GRACE_DAYS", "account_deletion_grace_days"),
    )
    google_oauth_client_id: str | None = Field(default=None, validation_alias="GOOGLE_OAUTH_CLIENT_ID")
    google_oauth_client_secret: SecretStr | None = Field(default=None, validation_alias="GOOGLE_OAUTH_CLIENT_SECRET")
    google_oauth_redirect_uri: str | None = Field(default=None, validation_alias="GOOGLE_OAUTH_REDIRECT_URI")
    github_oauth_client_id: str | None = Field(default=None, validation_alias="GITHUB_OAUTH_CLIENT_ID")
    github_oauth_client_secret: SecretStr | None = Field(default=None, validation_alias="GITHUB_OAUTH_CLIENT_SECRET")
    github_oauth_redirect_uri: str | None = Field(default=None, validation_alias="GITHUB_OAUTH_REDIRECT_URI")
    linkedin_oauth_client_id: str | None = Field(default=None, validation_alias="LINKEDIN_OAUTH_CLIENT_ID")
    linkedin_oauth_client_secret: SecretStr | None = Field(default=None, validation_alias="LINKEDIN_OAUTH_CLIENT_SECRET")
    linkedin_oauth_redirect_uri: str | None = Field(default=None, validation_alias="LINKEDIN_OAUTH_REDIRECT_URI")
    secret_key: str = Field(
        default="dev-secret-key-change-me",
        validation_alias=AliasChoices("JWT_SECRET", "SECRET_KEY"),
    )
    algorithm: str = Field(
        default="HS256",
        validation_alias=AliasChoices("JWT_ALGORITHM", "ALGORITHM"),
    )
    access_token_expire_minutes: int = 60 * 24
    database_url: str = Field(
        default="sqlite:///./app.db",
        validation_alias=AliasChoices("DATABASE_URL", "database_url"),
    )
    redis_url: str = Field(
        default="redis://localhost:6379/0",
        validation_alias=AliasChoices("REDIS_URL", "redis_url"),
    )
    gemini_api_key: SecretStr | None = None
    firecrawl_api_key: SecretStr | None = None
    admin_contact_email: EmailStr | None = Field(
        default=None,
        validation_alias=AliasChoices("ADMIN_CONTACT_EMAIL", "admin_contact_email"),
    )
    contact_recipient_email: str = Field(
        default="",
        validation_alias=AliasChoices("CONTACT_RECIPIENT_EMAIL", "contact_recipient_email"),
    )
    smtp_host: str | None = Field(
        default=None, validation_alias=AliasChoices("SMTP_HOST", "smtp_host")
    )
    smtp_port: int = Field(
        default=587,
        ge=1,
        le=65535,
        validation_alias=AliasChoices("SMTP_PORT", "smtp_port"),
    )
    smtp_from_email: EmailStr | None = Field(
        default=None,
        validation_alias=AliasChoices("SMTP_FROM_EMAIL", "smtp_from_email"),
    )
    smtp_username: str | None = Field(
        default=None,
        validation_alias=AliasChoices("SMTP_USERNAME", "smtp_username"),
    )
    smtp_password: SecretStr | None = Field(
        default=None,
        validation_alias=AliasChoices("SMTP_PASSWORD", "smtp_password"),
    )
    smtp_starttls: bool = Field(
        default=True,
        validation_alias=AliasChoices("SMTP_STARTTLS", "smtp_starttls"),
    )
    smtp_timeout_seconds: int = Field(
        default=10,
        ge=1,
        le=60,
        validation_alias=AliasChoices("SMTP_TIMEOUT_SECONDS", "smtp_timeout_seconds"),
    )
    firecrawl_request_timeout_ms: int = Field(
        default=25_000,
        ge=5_000,
        le=55_000,
        validation_alias="FIRECRAWL_REQUEST_TIMEOUT_MS",
    )
    resume_storage_dir: Path = Field(
        default=_REPOSITORY_ROOT / "backend" / ".private" / "resumes",
        validation_alias="RESUME_STORAGE_DIR",
    )
    photo_storage_dir: Path = Field(
        default=_REPOSITORY_ROOT / "backend" / ".private" / "user_photos",
        validation_alias="PHOTO_STORAGE_DIR",
    )
    llm_cache_dir: Path = Field(
        default=_REPOSITORY_ROOT / "backend" / ".private" / "llm-cache",
        validation_alias="LLM_CACHE_DIR",
    )
    gemini_model: str = "gemini-3.1-flash-lite"
    gemini_fallback_model: str | None = Field(
        default=None,
        validation_alias="GEMINI_FALLBACK_MODEL",
    )
    gemini_models_raw: str = Field(
        default="gemini-3.1-flash-lite",
        validation_alias=AliasChoices("GEMINI_MODELS", "gemini_models_raw", "gemini_models"),
    )
    gemini_fallback_models_raw: str = Field(
        default="",
        validation_alias=AliasChoices(
            "GEMINI_FALLBACK_MODELS",
            "gemini_fallback_models_raw",
            "gemini_fallback_models",
        ),
    )

    @staticmethod
    def _parse_model_list(raw_value: str) -> list[str]:
        raw = (raw_value or "").strip()
        if raw.startswith("[") and raw.endswith("]"):
            try:
                parsed = json.loads(raw)
            except (ValueError, TypeError):
                parsed = None
            if isinstance(parsed, list):
                return [str(m).strip() for m in parsed if str(m).strip()]
        return [m.strip() for m in raw.split(",") if m.strip()]

    @property
    def gemini_models(self) -> list[str]:
        return self._parse_model_list(self.gemini_models_raw)

    @property
    def gemini_fallback_models(self) -> list[str]:
        return self._parse_model_list(self.gemini_fallback_models_raw)
    gemini_request_timeout_ms: int = Field(
        default=30_000,
        ge=10_000,
        le=120_000,
        validation_alias="GEMINI_REQUEST_TIMEOUT_MS",
    )
    embedding_model_name: str = Field(
        default=_DEFAULT_EMBEDDING_MODEL,
        validation_alias="EMBEDDING_MODEL_NAME",
    )
    compliance_top_k: int = 5
    compliance_minimum_similarity: float = 0.4
    compliance_refusal_threshold: float | None = Field(
        default=None,
        ge=0.0,
        le=1.0,
        description="Dense top-1 cosine refusal threshold, tuned for the configured embedding model",
    )
    verification_low_threshold: float = Field(default=_VERIFICATION_CONFIG["thresholds"]["low"], ge=0.0, le=1.0)
    verification_high_threshold: float = Field(default=_VERIFICATION_CONFIG["thresholds"]["high"], ge=0.0, le=1.0)
    verification_rule_version: str = _VERIFICATION_CONFIG["version"]
    verification_linkedin_weight: float = Field(default=_VERIFICATION_CONFIG["weights"]["linkedin"], ge=0.0, le=1.0)
    verification_secp_weight: float = Field(default=_VERIFICATION_CONFIG["weights"]["secp"], ge=0.0, le=1.0)
    verification_completeness_weight: float = Field(default=_VERIFICATION_CONFIG["weights"]["completeness"], ge=0.0, le=1.0)
    verification_github_weight: float = Field(default=_VERIFICATION_CONFIG["weights"]["github"], ge=0.0, le=1.0)
    verification_portfolio_weight: float = Field(default=_VERIFICATION_CONFIG["weights"]["portfolio"], ge=0.0, le=1.0)

    @model_validator(mode="after")
    def validate_verification_thresholds(self) -> "Settings":
        if self.compliance_refusal_threshold is None:
            self.compliance_refusal_threshold = _DEFAULT_COMPLIANCE_REFUSAL_THRESHOLDS.get(
                self.embedding_model_name,
                0.4,
            )
        if self.verification_high_threshold <= self.verification_low_threshold:
            raise ValueError(
                "Verification high threshold must exceed the low threshold"
            )
        weights = (
            self.verification_linkedin_weight,
            self.verification_secp_weight,
            self.verification_completeness_weight,
            self.verification_github_weight,
            self.verification_portfolio_weight,
        )
        if abs(sum(weights) - 1.0) > 0.0001:
            raise ValueError("Verification signal weights must sum to 1")
        if self.app_env.casefold() != "development" and (
            self.secret_key == "dev-secret-key-change-me" or len(self.secret_key) < 32
        ):
            raise ValueError("JWT_SECRET must be at least 32 characters and not the built-in default outside development")
        for model in (self.gemini_model, self.gemini_fallback_model):
            if model and _gemini_model_version(model) > (3, 1):
                logger.warning("Configured Gemini model %s is newer than the validated Gemini 3.1 tier", model)
        for model in (*self.gemini_models, *self.gemini_fallback_models):
            if model and _gemini_model_version(model) > (3, 1):
                logger.warning("Configured Gemini model %s is newer than the validated Gemini 3.1 tier", model)
        return self

    @field_validator("database_url", mode="before")
    @classmethod
    def select_installed_postgres_driver(cls, value: object) -> object:
        # requirements.txt installs psycopg 3, while bare postgresql:// selects psycopg2.
        if isinstance(value, str) and value.startswith("postgresql://"):
            return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value

    @field_validator("cors_allowed_origins")
    @classmethod
    def reject_wildcard_cors_origin(cls, value: str) -> str:
        origins = [origin.strip() for origin in value.split(",") if origin.strip()]
        if "*" in origins:
            raise ValueError("CORS_ALLOWED_ORIGINS cannot contain '*' when credentials are enabled")
        return value

    @field_validator(
        "admin_contact_email",
        "smtp_host",
        "smtp_from_email",
        "smtp_username",
        "password_reset_url",
        "google_oauth_client_id",
        "google_oauth_redirect_uri",
        "github_oauth_client_id",
        "github_oauth_redirect_uri",
        "linkedin_oauth_client_id",
        "linkedin_oauth_redirect_uri",
        mode="before",
    )
    @classmethod
    def normalize_optional_contact_settings(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip() or None
        return value

    @field_validator("smtp_password", mode="before")
    @classmethod
    def normalize_optional_smtp_password(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip() or None
        return value

    @model_validator(mode="after")
    def validate_contact_mail_configuration(self) -> "Settings":
        if self.admin_contact_email and not all((self.smtp_host, self.smtp_from_email)):
            raise ValueError(
                "SMTP_HOST and SMTP_FROM_EMAIL are required when ADMIN_CONTACT_EMAIL is set"
            )
        if bool(self.smtp_username) != bool(self.smtp_password):
            raise ValueError("SMTP_USERNAME and SMTP_PASSWORD must be configured together")
        return self

    @field_validator("gemini_model", mode="before")
    @classmethod
    def normalize_gemini_model(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip() or "gemini-3.1-flash-lite"
        return value

    @field_validator("gemini_fallback_model", mode="before")
    @classmethod
    def normalize_gemini_fallback_model(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip() or None
        return value

    @field_validator("gemini_models_raw", "gemini_fallback_models_raw", mode="before")
    @classmethod
    def normalize_gemini_models_raw(cls, value: object) -> object:
        if isinstance(value, list):
            return ",".join(str(m).strip() for m in value if str(m).strip())
        if isinstance(value, str):
            return value.strip()
        return value

    model_config = SettingsConfigDict(
        env_file=None
        if os.getenv("CARNET_DISABLE_DOTENV") == "1"
        else _BACKEND_DOTENV_PATH,
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()


def _gemini_model_version(model: str) -> tuple[int, int]:
    match = re.search(r"gemini-(\d+)\.(\d+)", model.casefold())
    return (int(match.group(1)), int(match.group(2))) if match else (0, 0)
