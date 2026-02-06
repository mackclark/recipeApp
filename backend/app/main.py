from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from starlette.middleware.cors import CORSMiddleware
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.db.session import engine, get_db
from app.db.models import Item
from app.schemas import ItemCreate, ItemResponse
from app.routers import auth as auth_router
from app.routers import recipes as recipes_router
from app.routers import shopping_list as shopping_list_router

app = FastAPI()

# Allow frontend (e.g. on another port or static file server) to call the API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router.router)
app.include_router(recipes_router.router)
app.include_router(shopping_list_router.router)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/health/db")
def health_db():
    """Check that the app can connect to the database."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception as e:
        from fastapi.responses import JSONResponse
        return JSONResponse(
            status_code=500,
            content={"status": "error", "database": str(e)},
        )


@app.post("/items", response_model=ItemResponse)
def create_item(item: ItemCreate, db: Annotated[Session, Depends(get_db)]):
    """Accept form/JSON input and store in the database."""
    row = Item(name=item.name)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@app.get("/items", response_model=list[ItemResponse])
def list_items(db: Annotated[Session, Depends(get_db)]):
    """Retrieve all stored items."""
    result = db.execute(select(Item).order_by(Item.id))
    return list(result.scalars().all())


@app.get("/items/{item_id}", response_model=ItemResponse)
def get_item(item_id: int, db: Annotated[Session, Depends(get_db)]):
    """Retrieve one item by id."""
    row = db.execute(select(Item).where(Item.id == item_id)).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Item not found")
    return row

# Serve frontend at / — use React build (frontend/dist) if present, else static frontend
_frontend_root = Path(__file__).resolve().parent.parent.parent / "frontend"
_frontend = _frontend_root / "dist" if (_frontend_root / "dist").exists() else _frontend_root
if _frontend.exists():
    app.mount("/", StaticFiles(directory=str(_frontend), html=True), name="frontend")