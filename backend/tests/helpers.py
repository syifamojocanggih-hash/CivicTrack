from app.core.security import get_password_hash, create_access_token, create_refresh_token
from app.models.user import User, UserRole
from conftest import TestingSessionLocal


class _FakeRegisterResponse:
    def __init__(self, payload: dict):
        self.status_code = 201
        self._payload = payload
        self.text = str(payload)

    def json(self):
        return self._payload


def create_privileged_register_response(payload: dict) -> _FakeRegisterResponse:
    """
    Helper pengujian untuk membuat akun berprivilese (admin_dinas / pimpinan_instansi)
    langsung di database pengujian (karena endpoint publik POST /auth/register kini dikunci ke role 'warga').
    """
    role_val = payload.get("role", "admin_dinas")
    role_enum = UserRole(role_val) if not isinstance(role_val, UserRole) else role_val
    dinas_id = payload.get("dinas_id")
    if not dinas_id and role_enum in (UserRole.admin_dinas, UserRole.pimpinan_instansi):
        dinas_id = 1

    db = TestingSessionLocal()
    try:
        user = User(
            nama=(payload.get("nama") or "Admin Test").strip(),
            email=(payload.get("email") or "admin@test.local").strip().lower(),
            password_hash=get_password_hash(payload.get("password", "password123")),
            role=role_enum,
            dinas_id=dinas_id,
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        token_data = {"sub": user.id, "email": user.email, "role": user.role.value}
        return _FakeRegisterResponse({
            "access_token": create_access_token(token_data),
            "refresh_token": create_refresh_token(token_data),
            "token_type": "bearer",
            "user": {
                "id": user.id,
                "nama": user.nama,
                "email": user.email,
                "role": user.role.value,
                "dinas_id": user.dinas_id,
            },
        })
    finally:
        db.close()
