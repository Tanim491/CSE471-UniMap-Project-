from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/unimap"
    JWT_SECRET_KEY: str = "dev-secret-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    FRONTEND_URL: str = "http://localhost:5173"
    BREVO_API_KEY: str = ""
    BREVO_SENDER_EMAIL: str = "noreply@unimap.edu"
    BREVO_SENDER_NAME: str = "Unimap Platform"

    # Google Calendar API (optional; falls back to .ics + Jitsi Meet link when unset)
    GOOGLE_CALENDAR_ENABLED: bool = False
    GOOGLE_CALENDAR_ID: str = "primary"
    GOOGLE_OAUTH_ACCESS_TOKEN: str = ""
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REFRESH_TOKEN: str = ""
    GOOGLE_SERVICE_ACCOUNT_JSON: str = ""

    # Centralized Application Vault (private local storage by default; optional Supabase Storage)
    VAULT_STORAGE_DIR: str = "vault_storage"
    VAULT_SIGNED_URL_EXPIRE_SECONDS: int = 300
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_KEY: str = ""
    SUPABASE_VAULT_BUCKET: str = "application-vault"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
