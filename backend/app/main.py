import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.core.config import settings
from app.routers import (
    auth, wilayah, dinas, projects, documentation,
    reports, subscriptions, stats, open_data, ratings,
    ai_routes, evaluations, saved_routes, escalations, print_documents, route_finder, vision, approvals
)
from contextlib import asynccontextmanager
from slowapi.errors import RateLimitExceeded
from app.core.limiter import limiter, rate_limit_exceeded_handler
from app.core.scheduler import start_scheduler, stop_scheduler

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Start APScheduler
    try:
        start_scheduler()
    except Exception as e:
        import logging
        logging.getLogger(__name__).warning(f"Gagal inisialisasi scheduler: {e}")
    yield
    # Shutdown
    try:
        stop_scheduler()
    except Exception:
        pass

# Inisialisasi Aplikasi FastAPI
app = FastAPI(
    title=settings.APP_NAME,
    lifespan=lifespan,
    description="""
# CivicTrack Backend REST API
Platform Transparansi dan Akuntabilitas Proyek Pembangunan Daerah.
Mengintegrasikan visualisasi linimasa, pelaporan partisipasi warga, sistem notifikasi terpadu,
Open Data API, dan Groq AI untuk analisis dampak pengalihan rute serta evaluasi mutu infrastruktur.
    """,
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# Integrasi Rate Limiter (SlowAPI)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, rate_limit_exceeded_handler)

# Konfigurasi CORS Middleware (Daftar origin eksplisit, bukan wildcard "*")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)

# Pastikan folder uploads tersedia dan dimount sebagai static files
upload_path = os.path.abspath(os.path.join(os.getcwd(), settings.UPLOAD_DIR))
os.makedirs(upload_path, mode=0o755, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=upload_path), name="uploads")

# Pendaftaran Seluruh Router API v1 (12 Fitur PRD)
api_prefix = "/api/v1"
app.include_router(auth.router, prefix=api_prefix)
app.include_router(wilayah.router, prefix=api_prefix)
app.include_router(dinas.router, prefix=api_prefix)
app.include_router(projects.router, prefix=api_prefix)
app.include_router(documentation.router, prefix=api_prefix)
app.include_router(reports.router, prefix=api_prefix)
app.include_router(subscriptions.router, prefix=api_prefix)
app.include_router(stats.router, prefix=api_prefix)
app.include_router(open_data.router, prefix=api_prefix)
app.include_router(ratings.router, prefix=api_prefix)
app.include_router(ai_routes.router, prefix=api_prefix)
app.include_router(evaluations.router, prefix=api_prefix)
app.include_router(saved_routes.router, prefix=api_prefix)
app.include_router(escalations.router, prefix=api_prefix)
app.include_router(print_documents.router, prefix=api_prefix)
app.include_router(vision.router, prefix=api_prefix)
app.include_router(approvals.router, prefix=api_prefix)
app.include_router(route_finder.router)

from app.routers.stats import _compute_lead_time_advantage
from app.schemas.stats import LeadTimeAdvantageResponse
from app.core.database import get_db
from sqlalchemy.orm import Session
from fastapi import Depends

@app.get(f"{api_prefix}/statistik/lead-time-advantage", response_model=LeadTimeAdvantageResponse, tags=["Statistik & Agregat"])
def get_lead_time_advantage_direct(db: Session = Depends(get_db)):
    return _compute_lead_time_advantage(db)

@app.get("/", tags=["Sistem"])
def root_endpoint():
    return {
        "app": settings.APP_NAME,
        "status": "online",
        "version": "1.0.0",
        "docs": "/docs",
        "redoc": "/redoc",
        "open_data_api": f"{api_prefix}/open-data/proyek"
    }

@app.get("/health", tags=["Sistem"])
def health_check():
    return {"status": "healthy"}
