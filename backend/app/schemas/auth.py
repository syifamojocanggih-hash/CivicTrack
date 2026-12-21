from datetime import datetime
import re
from typing import Optional
from pydantic import BaseModel, EmailStr, Field, ConfigDict, field_validator
from app.models.user import UserRole

class UserRegisterRequest(BaseModel):
    nama: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=100)
    privacy_accepted: bool = True

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, v: str) -> str:
        if not re.search(r"[A-Za-z]", v) or not re.search(r"\d", v):
            raise ValueError("Kata sandi minimal 8 karakter dan harus mengandung kombinasi huruf dan angka.")
        return v

    @field_validator("privacy_accepted")
    @classmethod
    def validate_privacy_accepted(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Anda wajib menyetujui Kebijakan Privasi & Ketentuan Layanan untuk mendaftar.")
        return v

class UserLoginRequest(BaseModel):
    email: str = Field(..., description="Email atau Username pengguna")
    password: str
    expected_role: Optional[str] = Field(default=None, description="Validasi kesesuaian pintu masuk role gateway")

class RefreshTokenRequest(BaseModel):
    refresh_token: str

class UserBrief(BaseModel):
    id: int
    nama: str
    email: str
    role: UserRole
    dinas_id: Optional[int] = None
    privacy_accepted_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)

class PublicUserBrief(BaseModel):
    id: int
    nama: str
    role: UserRole
    dinas_id: Optional[int] = None

    model_config = ConfigDict(from_attributes=True)

class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserBrief
