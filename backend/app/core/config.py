import os
from typing import List
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    APP_NAME: str = "CivicTrack API"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    ENABLE_DEMO_ACCOUNTS: bool = True
    
    # Basis Data MySQL
    # Contoh: mysql+pymysql://root:@localhost:3306/civictrack_db
    DATABASE_URL: str = "mysql+pymysql://root:@localhost:3306/civictrack_db"
    
    # Keamanan JWT — WAJIB dibaca dari environment / .env (tidak ada nilai default)
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Daftar origin CORS eksplisit (dipisahkan koma)
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5175,http://127.0.0.1:5175"

    @field_validator("SECRET_KEY")
    @classmethod
    def validate_secret_key(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("SECRET_KEY wajib diisi melalui environment variable atau file .env.")
        cleaned = v.strip()
        env = os.getenv("ENVIRONMENT", "development").strip().lower()
        if env == "production":
            if len(cleaned) < 32 or "dev-secret" in cleaned.lower() or "changeme" in cleaned.lower():
                raise ValueError("SECRET_KEY produksi harus minimal 32 karakter dan bukan nilai default/placeholder.")
        return cleaned
    
    # Groq AI
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "openai/gpt-oss-20b"
    VISION_ENABLED: bool = False
    GROQ_VISION_MODEL: str = "qwen/qwen3.8-27b"
    VISION_TIMEOUT: int = Field(default=20, ge=1, le=60)
    VISION_MAX_IMAGE_SIZE_MB: int = Field(default=5, ge=1, le=20)

    # Geocoding & Routing Engine (Nominatim & OSRM)
    # Catatan: server demo OSRM hanya menyediakan profil 'driving' (mobil).
    # Untuk profil motor & truk yang benar-benar terpisah, isi URL self-host / layanan lain di .env.
    NOMINATIM_URL: str = "https://nominatim.openstreetmap.org"
    NOMINATIM_USER_AGENT: str = "CivicTrack-Lamongan/1.0 (civictrack-route-finder)"
    OSRM_CAR_URL: str = "https://router.project-osrm.org"
    OSRM_MOTOR_URL: str = ""
    OSRM_TRUCK_URL: str = ""
    ROUTE_TIMEOUT_SEC: float = 12.0
    
    # Penyimpanan Berkas Media
    UPLOAD_DIR: str = "uploads"
    MAX_FILE_SIZE_MB: int = 25
    MAX_IMAGE_SIZE_MB: int = 10
    MAX_VIDEO_SIZE_MB: int = 30
    ALLOWED_EXTENSIONS: str = "jpg,jpeg,png,webp,mp4,mov,avi,webm"

    # Ambang batas pemantauan keterlambatan proyek (persentase selisih progres rencana vs aktual)
    DELAY_WARNING_THRESHOLD_PCT: float = 5.0
    DELAY_CRITICAL_THRESHOLD_PCT: float = 10.0
    DELAY_CHECK_INTERVAL_HOURS: int = 3
    APP_TIMEZONE: str = "Asia/Jakarta"

    @field_validator("DELAY_CHECK_INTERVAL_HOURS")
    @classmethod
    def validate_delay_check_interval(cls, v: int) -> int:
        if v < 1 or v > 24:
            raise ValueError("DELAY_CHECK_INTERVAL_HOURS harus antara 1 hingga 24 jam.")
        return v

    # Web Push VAPID Keys (konfigurasikan via .env di produksi)
    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_CLAIM_EMAIL: str = "mailto:admin.civictrack@lamongankab.go.id"

    @property
    def allowed_extensions_list(self) -> List[str]:
        return [ext.strip().lower() for ext in self.ALLOWED_EXTENSIONS.split(",") if ext.strip()]

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

settings = Settings()
