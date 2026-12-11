from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "REALity Gap API"
    app_version: str = "0.1.0"
    environment: str = "development"
    debug: bool = False
    # Comma-separated list of frontend origins allowed by CORS. Never "*".
    allowed_origins: str = "http://localhost:4200"
    database_url: str = (
        "postgresql+psycopg://reality_gap:reality_gap@localhost:5432/reality_gap"
    )

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def allowed_origin_list(self) -> list[str]:
        origins = [o.strip() for o in self.allowed_origins.split(",") if o.strip()]
        if "*" in origins:
            raise ValueError("ALLOWED_ORIGINS must list explicit origins, not '*'.")
        return origins


settings = Settings()
