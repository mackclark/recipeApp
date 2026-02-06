import os
from pathlib import Path

# .env at project root (parent of backend/) so it works when running from backend/
_env_path = Path(__file__).resolve().parent.parent.parent / ".env"

try:
    from pydantic_settings import BaseSettings, SettingsConfigDict

    class Settings(BaseSettings):
        model_config = SettingsConfigDict(env_file=_env_path)

        database_url: str
        secret_key: str = "CHANGE_ME_SECRET_KEY"
        access_token_expire_minutes: int = 60

    settings = Settings()
except ModuleNotFoundError:
    # Fallback when pydantic-settings isn't installed: load .env manually
    if _env_path.exists():
        with open(_env_path) as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        raise RuntimeError(
            "DATABASE_URL not set. Install pydantic-settings or set DATABASE_URL in .env or environment."
        )

    secret_key = os.environ.get("SECRET_KEY", "CHANGE_ME_SECRET_KEY")
    access_token_expire_minutes = int(os.environ.get("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))

    settings = type(
        "Settings",
        (),
        {
            "database_url": database_url,
            "secret_key": secret_key,
            "access_token_expire_minutes": access_token_expire_minutes,
        },
    )()
