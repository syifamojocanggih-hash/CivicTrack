import sys
import os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
os.environ.setdefault("SECRET_KEY", "pytest-ephemeral-secret-key-not-for-production")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.models
from app.core.database import Base, get_db
from app.main import app

# Gunakan in-memory SQLite untuk menjalankan automated unit & integration test
SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

@pytest.fixture(autouse=True)
def setup_and_teardown_tables():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)

@pytest.fixture(autouse=True)
def reset_rate_limiter_state():
    """
    Memastikan state in-memory rate limiter direset sebelum dan sesudah
    setiap test function dieksekusi guna mencegah kebocoran kuota request
    antar-pengujian yang menggunakan user_id yang sama (mis. user:2).
    """
    from app.core.limiter import limiter
    from app.routers.projects import reset_verify_access_lockouts
    if hasattr(limiter, "_storage") and hasattr(limiter._storage, "reset"):
        limiter._storage.reset()
    reset_verify_access_lockouts()
    yield
    if hasattr(limiter, "_storage") and hasattr(limiter._storage, "reset"):
        limiter._storage.reset()
    reset_verify_access_lockouts()

@pytest.fixture(autouse=True)
def isolate_upload_dir(tmp_path, monkeypatch):
    """
    Mengarahkan settings.UPLOAD_DIR ke direktori sementara selama pengujian
    agar file dummy hasil test upload tidak menumpuk di folder uploads/ aplikasi.
    """
    from app.core.config import settings
    test_upload_dir = str(tmp_path / "uploads")
    os.makedirs(test_upload_dir, exist_ok=True)
    monkeypatch.setattr(settings, "UPLOAD_DIR", test_upload_dir)
    yield

@pytest.fixture
def db_session():
    """
    Fixture untuk menyediakan sesi database pengujian yang terikat
    ke in-memory SQLite test engine.
    """
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()

@pytest.fixture
def client(db_session):
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
