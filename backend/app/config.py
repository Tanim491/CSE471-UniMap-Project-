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

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
