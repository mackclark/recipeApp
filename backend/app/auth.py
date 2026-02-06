from datetime import datetime, timedelta, timezone
from typing import Annotated, Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
import bcrypt
from sqlalchemy.orm import Session

from app.db import models
from app.db.session import get_db
from app.settings import settings

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

ALGORITHM = "HS256"
_expire = getattr(settings, "access_token_expire_minutes", 60)
ACCESS_TOKEN_EXPIRE_MINUTES = int(_expire) if _expire is not None else 60


def _get_secret_key() -> str:
    secret = getattr(settings, "secret_key", None) or ""
    if not secret:
        import os
        secret = os.environ.get("SECRET_KEY", "") or "CHANGE_ME_SECRET_KEY"
    return secret


SECRET_KEY = _get_secret_key()


# Bcrypt accepts at most 72 bytes; we pass only the first 72 bytes to bcrypt
BCRYPT_MAX_BYTES = 72


def _password_bytes(s: str) -> bytes:
    """Encode password to bytes and truncate to 72 bytes (bcrypt limit)."""
    if not isinstance(s, str):
        s = str(s)
    return s.encode("utf-8")[:BCRYPT_MAX_BYTES]


def get_password_hash(password: str) -> str:
    pwd_bytes = _password_bytes(password)
    hashed = bcrypt.hashpw(pwd_bytes, bcrypt.gensalt())
    return hashed.decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    pwd_bytes = _password_bytes(plain_password)
    stored = hashed_password.encode("utf-8") if isinstance(hashed_password, str) else hashed_password
    return bcrypt.checkpw(pwd_bytes, stored)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    # JWT 'sub' is commonly a string; store user id as string for compatibility
    if "sub" in to_encode and not isinstance(to_encode["sub"], str):
        to_encode["sub"] = str(to_encode["sub"])
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt if isinstance(encoded_jwt, str) else encoded_jwt.decode("utf-8")


def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> models.User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        sub = payload.get("sub")
        if sub is None:
            raise credentials_exception
        user_id = int(sub) if not isinstance(sub, int) else sub
    except (JWTError, ValueError, TypeError):
        raise credentials_exception

    user = db.get(models.User, user_id)
    if user is None:
        raise credentials_exception
    return user

