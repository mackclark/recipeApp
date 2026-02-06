from collections import defaultdict
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import auth
from app.db import models
from app.db.session import get_db
from app.schemas import (
    AggregatedIngredient,
    ShoppingListGenerateRequest,
    ShoppingListGenerateResponse,
)

router = APIRouter(prefix="/shopping-list", tags=["shopping-list"])


@router.post("/generate", response_model=ShoppingListGenerateResponse)
def generate_shopping_list(
    payload: ShoppingListGenerateRequest,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[models.User, Depends(auth.get_current_user)],
):
    """Aggregate ingredients from selected recipes and quantities into one list."""
    if not payload.items:
        return ShoppingListGenerateResponse(ingredients=[])

    recipe_ids = [item.recipe_id for item in payload.items]
    recipes = (
        db.execute(
            select(models.Recipe)
            .where(
                models.Recipe.id.in_(recipe_ids),
                models.Recipe.user_id == current_user.id,
            )
            .options(
                selectinload(models.Recipe.recipe_ingredients).selectinload(
                    models.RecipeIngredient.ingredient
                )
            )
        )
        .scalars().all()
    )
    found_ids = {r.id for r in recipes}
    missing = set(recipe_ids) - found_ids
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Recipes not found or not yours: {sorted(missing)}",
        )

    recipe_qty = {item.recipe_id: item.quantity for item in payload.items}
    # key (ingredient_name, unit) -> total quantity
    totals: dict[tuple[str, str], float] = defaultdict(float)
    for recipe in recipes:
        mult = recipe_qty.get(recipe.id, 0)
        if mult <= 0:
            continue
        for ri in recipe.recipe_ingredients:
            key = (ri.ingredient.name, ri.unit)
            totals[key] += float(ri.quantity) * mult

    ingredients = [
        AggregatedIngredient(
            ingredient_name=name,
            quantity=round(qty, 2),
            unit=unit,
        )
        for (name, unit), qty in sorted(totals.items(), key=lambda x: (x[0][0].lower(), x[0][1]))
    ]
    return ShoppingListGenerateResponse(ingredients=ingredients)
