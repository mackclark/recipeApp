from pydantic import BaseModel, EmailStr, Field, field_validator


def _password_bytes_validator(v: str) -> str:
    if len(v.encode("utf-8")) > 72:
        raise ValueError("Password must be at most 72 bytes (UTF-8); use a shorter password.")
    return v


class UserBase(BaseModel):
    email: EmailStr


class UserCreate(UserBase):
    password: str = Field(..., min_length=1, max_length=72)

    @field_validator("password")
    @classmethod
    def password_length(cls, v: str) -> str:
        return _password_bytes_validator(v)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str

    @field_validator("password")
    @classmethod
    def password_length(cls, v: str) -> str:
        return _password_bytes_validator(v)


class UserRead(UserBase):
    id: int

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserRead


class ItemCreate(BaseModel):
    name: str


class ItemResponse(BaseModel):
    id: int
    name: str

    class Config:
        from_attributes = True


# --- Recipe schemas ---

class IngredientInRecipe(BaseModel):
    ingredient_name: str
    quantity: float
    unit: str


class RecipeIngredientResponse(BaseModel):
    ingredient_name: str
    quantity: float
    unit: str

    class Config:
        from_attributes = True


class RecipeCreate(BaseModel):
    name: str
    instructions: str | None = None
    servings: int | None = None
    ingredients: list[IngredientInRecipe] = []


class RecipeUpdate(BaseModel):
    name: str | None = None
    instructions: str | None = None
    servings: int | None = None
    ingredients: list[IngredientInRecipe] | None = None


class RecipeResponse(BaseModel):
    id: int
    name: str
    instructions: str | None
    servings: int | None
    ingredients: list[RecipeIngredientResponse] = []

    class Config:
        from_attributes = True


class RecipeListItem(BaseModel):
    id: int
    name: str
    servings: int | None

    class Config:
        from_attributes = True


# --- Shopping list schemas ---

class ShoppingListItem(BaseModel):
    recipe_id: int
    quantity: int  # how many times to make this recipe


class ShoppingListGenerateRequest(BaseModel):
    items: list[ShoppingListItem]  # only include items with quantity > 0


class AggregatedIngredient(BaseModel):
    ingredient_name: str
    quantity: float
    unit: str


class ShoppingListGenerateResponse(BaseModel):
    ingredients: list[AggregatedIngredient]
