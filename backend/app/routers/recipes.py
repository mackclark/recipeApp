from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import auth
from app.db import models
from app.db.session import get_db
from app.schemas import (
    RecipeCreate,
    RecipeListItem,
    RecipeResponse,
    RecipeUpdate,
)

router = APIRouter(prefix="/recipes", tags=["recipes"])

# Suggest route must be declared before /{recipe_id} so it is not captured as an id.


@router.get("/ingredients/suggest", response_model=list[str])
def suggest_ingredients(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[models.User, Depends(auth.get_current_user)],
    q: str = "",
):
    """Return ingredient names that contain the query string (for typeahead)."""
    query = (q or "").strip()
    if len(query) < 1:
        return []
    search = f"%{query}%"
    print(search)
    result = (
        db.execute(
            select(models.Ingredient.name)
            .where(models.Ingredient.name.like(search))
            .order_by(models.Ingredient.name)
            .limit(15)
        )
        .scalars()
        .all()
    )
    print(result)
    return [r for r in result]


def _recipe_to_response(recipe: models.Recipe) -> RecipeResponse:
    return RecipeResponse(
        id=recipe.id,
        name=recipe.name,
        instructions=recipe.instructions,
        servings=recipe.servings,
        ingredients=[
            {
                "ingredient_name": ri.ingredient.name,
                "quantity": float(ri.quantity),
                "unit": ri.unit,
            }
            for ri in recipe.recipe_ingredients
        ],
    )


def _get_or_create_ingredient(db: Session, name: str) -> models.Ingredient:
    name = name.strip()
    if not name:
        raise ValueError("Ingredient name cannot be empty")
    existing = db.execute(
        select(models.Ingredient).where(models.Ingredient.name == name)
    ).scalar_one_or_none()
    if existing:
        return existing
    ing = models.Ingredient(name=name)
    db.add(ing)
    db.flush()
    return ing


def _set_recipe_ingredients(
    db: Session,
    recipe: models.Recipe,
    ingredients: list[dict],
) -> None:
    # Replace all recipe_ingredients
    for ri in recipe.recipe_ingredients:
        db.delete(ri)
    db.flush()
    for item in ingredients:
        ing = _get_or_create_ingredient(db, item["ingredient_name"])
        ri = models.RecipeIngredient(
            recipe_id=recipe.id,
            ingredient_id=ing.id,
            quantity=item["quantity"],
            unit=(item["unit"] or "").strip() or "unit",
        )
        db.add(ri)


@router.post("", response_model=RecipeResponse, status_code=status.HTTP_201_CREATED)
def create_recipe(
    payload: RecipeCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[models.User, Depends(auth.get_current_user)],
):
    recipe = models.Recipe(
        user_id=current_user.id,
        name=payload.name.strip(),
        instructions=payload.instructions.strip() if payload.instructions else None,
        servings=payload.servings,
    )
    db.add(recipe)
    db.commit()
    db.refresh(recipe)
    db.refresh(recipe, ["recipe_ingredients"])
    if payload.ingredients:
        _set_recipe_ingredients(
            db,
            recipe,
            [{"ingredient_name": i.ingredient_name, "quantity": i.quantity, "unit": i.unit} for i in payload.ingredients],
        )
        db.commit()
        db.refresh(recipe)
        db.refresh(recipe, ["recipe_ingredients"])
    # Load relationship for response
    recipe = db.execute(
        select(models.Recipe)
        .where(models.Recipe.id == recipe.id)
        .options(selectinload(models.Recipe.recipe_ingredients).selectinload(models.RecipeIngredient.ingredient))
    ).scalar_one()
    return _recipe_to_response(recipe)


@router.get("", response_model=list[RecipeListItem])
def list_recipes(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[models.User, Depends(auth.get_current_user)],
):
    result = (
        db.execute(
            select(models.Recipe)
            .where(models.Recipe.user_id == current_user.id)
            .order_by(models.Recipe.name)
        )
        .scalars()
        .all()
    )
    return [RecipeListItem(id=r.id, name=r.name, servings=r.servings) for r in result]


@router.get("/{recipe_id}", response_model=RecipeResponse)
def get_recipe(
    recipe_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[models.User, Depends(auth.get_current_user)],
):
    recipe = db.execute(
        select(models.Recipe)
        .where(
            models.Recipe.id == recipe_id,
            models.Recipe.user_id == current_user.id,
        )
        .options(selectinload(models.Recipe.recipe_ingredients).selectinload(models.RecipeIngredient.ingredient))
    ).scalar_one_or_none()
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found")
    return _recipe_to_response(recipe)


@router.put("/{recipe_id}", response_model=RecipeResponse)
def update_recipe(
    recipe_id: int,
    payload: RecipeUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[models.User, Depends(auth.get_current_user)],
):
    recipe = db.execute(
        select(models.Recipe).where(
            models.Recipe.id == recipe_id,
            models.Recipe.user_id == current_user.id,
        )
    ).scalar_one_or_none()
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found")
    if payload.name is not None:
        recipe.name = payload.name.strip()
    if payload.instructions is not None:
        recipe.instructions = payload.instructions.strip() or None
    if payload.servings is not None:
        recipe.servings = payload.servings
    if payload.ingredients is not None:
        _set_recipe_ingredients(
            db,
            recipe,
            [{"ingredient_name": i.ingredient_name, "quantity": i.quantity, "unit": i.unit} for i in payload.ingredients],
        )
    db.commit()
    db.refresh(recipe)
    recipe = db.execute(
        select(models.Recipe)
        .where(models.Recipe.id == recipe.id)
        .options(selectinload(models.Recipe.recipe_ingredients).selectinload(models.RecipeIngredient.ingredient))
    ).scalar_one()
    return _recipe_to_response(recipe)


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_recipe(
    recipe_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[models.User, Depends(auth.get_current_user)],
):
    recipe = db.execute(
        select(models.Recipe).where(
            models.Recipe.id == recipe_id,
            models.Recipe.user_id == current_user.id,
        )
    ).scalar_one_or_none()
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found")
    db.delete(recipe)
    db.commit()
    return None
