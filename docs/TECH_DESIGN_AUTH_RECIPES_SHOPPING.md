# Technical Design: Auth, Recipes & Shopping List

## 1. Overview

### 1.1 Goals

- **Accounts**: Users can register and log in. All data is scoped to the logged-in user.
- **Recipes**: Users can create recipes (name, instructions, ingredients with quantities/units) and store them on their account.
- **Shopping list**: Users select which recipes they will make and in what quantities (e.g. “2× Chili”, “1× Salad”). The app aggregates ingredients and produces a single shopping list with total amounts per ingredient.

### 1.2 Out of Scope (for this design)

- Social / sharing, public recipes, or discovery.
- Unit conversion (e.g. “cups” → “grams”); v1 assumes same unit per ingredient when aggregating.
- Recipe categories/tags, search, or images (can be added later).

### 1.3 Stack (unchanged)

- **Backend**: FastAPI, SQLAlchemy, MySQL, Alembic.
- **Frontend**: React, Material UI, Vite.
- **Auth**: Stateless JWT (access token); optional refresh token or “remember me” in a later iteration.

---

## 2. Authentication & Authorization

### 2.1 Model

- **User**
  - `id` (PK)
  - `email` (unique, not null) — used as login identifier
  - `password_hash` (not null) — bcrypt or argon2
  - `created_at`, `updated_at` (optional but recommended)

No separate “sessions” table for v1; we use signed JWTs.

### 2.2 Auth Flows

| Action   | Flow |
|----------|------|
| Register | POST body: `email`, `password` → validate → hash password → create User → return JWT (and optionally user payload). |
| Login    | POST body: `email`, `password` → load User → verify password → return JWT (and user payload). |
| Protected routes | Client sends `Authorization: Bearer <access_token>`. Backend validates JWT and resolves `user_id`; all queries filter by `user_id`. |

### 2.3 API Contract (Auth)

- `POST /auth/register`  
  - Body: `{ "email": "...", "password": "..." }`  
  - Returns: `{ "access_token": "...", "token_type": "bearer", "user": { "id", "email" } }`  
  - Errors: 400 if email taken or validation fails.

- `POST /auth/login`  
  - Body: `{ "email": "...", "password": "..." }`  
  - Returns: same as register.  
  - Errors: 401 if credentials invalid.

- `GET /auth/me` (optional, for “current user”)  
  - Header: `Authorization: Bearer <token>`  
  - Returns: `{ "id", "email" }`  
  - Errors: 401 if missing/invalid token.

### 2.4 Implementation Notes

- Use **passlib** (e.g. bcrypt) or **argon2-cffi** for hashing; **python-jose** or **PyJWT** for JWT.
- Access token: include `sub` = user id, `exp` (expiry). Keep secret in env (e.g. `SECRET_KEY`).
- Dependency: `get_current_user(token: Annotated[str, Depends(oauth2_scheme)], db: Session)` → validate JWT, load User, return user or 401. Use this on all recipe and shopping-list endpoints.

---

## 3. Data Model

### 3.1 ER Overview

- **User** (as above).
- **Recipe**: belongs to User; has name, instructions, optional servings; has many **RecipeIngredient**.
- **RecipeIngredient**: recipe_id, ingredient name (or FK to Ingredient), quantity (decimal), unit (string, e.g. "cups", "g").
- **Shopping list**: optional “session” or “list” entity: user picks (recipe_id, quantity) and we either store that or compute on the fly. For v1, the list can be **ephemeral** (computed from request body) or **saved** (see below).

### 3.2 Tables

**user**

| Column         | Type        | Notes                    |
|----------------|-------------|--------------------------|
| id             | int PK      | autoincrement            |
| email          | varchar(255)| unique, not null        |
| password_hash  | varchar(255)| not null                 |
| created_at     | datetime    | default now              |
| updated_at     | datetime    | default now, on update   |

**recipe**

| Column      | Type         | Notes                          |
|-------------|--------------|--------------------------------|
| id          | int PK       | autoincrement                  |
| user_id     | int FK       | not null, index                |
| name        | varchar(255) | not null                       |
| instructions| text         | nullable                       |
| servings    | int          | nullable (default 1)           |
| created_at  | datetime     |                                |
| updated_at  | datetime     |                                |

**ingredient** (normalized name for reuse and aggregation)

| Column | Type         | Notes     |
|--------|--------------|-----------|
| id     | int PK       |           |
| name   | varchar(255) | not null, unique (e.g. "all-purpose flour") |

**recipe_ingredient** (many-to-many with quantity/unit)

| Column       | Type         | Notes                    |
|--------------|--------------|--------------------------|
| id           | int PK       |                          |
| recipe_id    | int FK       | not null                 |
| ingredient_id| int FK       | not null                 |
| quantity     | decimal(10,2)| not null                 |
| unit         | varchar(50)  | not null (e.g. "cups", "g") |

**shopping_list** (optional — “saved list” for later use)

| Column     | Type   | Notes     |
|------------|--------|-----------|
| id         | int PK |           |
| user_id    | int FK | not null  |
| name       | varchar(255) | e.g. "Weekly shop" |
| created_at| datetime    |           |

**shopping_list_recipe** (which recipes and how many in this list)

| Column           | Type | Notes    |
|------------------|------|----------|
| id               | int PK |         |
| shopping_list_id | int FK | not null |
| recipe_id        | int FK | not null |
| quantity         | int   | not null (e.g. 2 = make twice) |

For **v1**, the “generate list” endpoint can work **without** persisting a shopping list: client sends `{ "items": [ { "recipe_id": 1, "quantity": 2 }, ... ] }`, backend aggregates and returns list. Saving named lists can be a follow-up using the tables above.

### 3.3 Aggregation Rule (Shopping List)

- Input: list of `(recipe_id, quantity)` where quantity = “how many times to make this recipe”.
- For each recipe, fetch its recipe_ingredients; multiply each ingredient’s quantity by the recipe quantity.
- Group by `(ingredient_id, unit)` and sum quantities. Same ingredient in different units (e.g. “1 cup” and “100 g”) stay as separate lines in v1 unless we add conversion.
- Output: list of `{ "ingredient_name", "quantity", "unit" }` (and optionally `recipe_ids` that contributed).

---

## 4. API Design

### 4.1 Auth (see §2.3)

- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me` (optional)

### 4.2 Recipes

All recipe endpoints require auth (`Authorization: Bearer <token>`); filter by `current_user.id`.

| Method | Path            | Description                    |
|--------|-----------------|--------------------------------|
| POST   | /recipes        | Create recipe + ingredients   |
| GET    | /recipes        | List user’s recipes           |
| GET    | /recipes/{id}   | Get one recipe (with ingredients) |
| PUT    | /recipes/{id}   | Update recipe + ingredients   |
| DELETE | /recipes/{id}   | Delete recipe                 |

**Request (create/update)**  
- Recipe: `name`, `instructions` (optional), `servings` (optional).  
- Ingredients: list of `{ "ingredient_name": "...", "quantity": number, "unit": "..." }`.  
  - Backend: resolve or create `Ingredient` by name; create/update `RecipeIngredient` rows.

**Response**  
- Recipe with `id`, `name`, `instructions`, `servings`, `ingredients` (list of `{ "ingredient_name", "quantity", "unit" }` or `ingredient_id`).

### 4.3 Shopping List (Generate)

- **POST /shopping-list/generate** (or **POST /shopping-list** with body)  
  - Auth: required.  
  - Body: `{ "items": [ { "recipe_id": 1, "quantity": 2 }, ... ] }`  
  - Validation: all `recipe_id`s must belong to the current user.  
  - Logic: aggregate ingredients as in §3.3.  
  - Response: `{ "ingredients": [ { "ingredient_name", "quantity", "unit" }, ... ] }`  
  - Optional: include “from recipes” for each line (e.g. for UI tooltips).

Optional later:

- **POST /shopping-list** — create saved list (name + items).
- **GET /shopping-list** — list user’s saved lists.
- **GET /shopping-list/{id}** — get one list (with aggregated ingredients).

---

## 5. Frontend Flows

### 5.1 Auth

- **Register / Login**: Forms (email + password) → call `/auth/register` or `/auth/login` → store token (e.g. in memory + optional `localStorage` or httpOnly cookie later) and user info in state/context.
- **Navigation**: If no token, redirect to login (or show login/register). If token present, show main app; optional “Log out” clears token and redirects to login.
- **API client**: Attach `Authorization: Bearer <token>` to every request; on 401, clear token and redirect to login.

### 5.2 Recipes

- **List**: Screen “My recipes” → GET /recipes → table or cards with name, optional edit/delete.
- **Create**: Form (name, instructions, servings, dynamic list of ingredients: name, quantity, unit) → POST /recipes.
- **Edit**: Pre-fill form from GET /recipes/{id} → PUT /recipes/{id}.
- **Delete**: Confirm → DELETE /recipes/{id}.

### 5.3 Shopping List

- **Build list**: Screen “Shopping list” or “Plan meals”.
  - Load user’s recipes (GET /recipes).
  - UI: for each recipe, allow user to choose “quantity” (e.g. 0, 1, 2).
  - “Generate list” button → POST /shopping-list/generate with `{ "items": [ { "recipe_id", "quantity" }, ... ] }` (only recipes with quantity > 0).
- **Result**: Show aggregated list (ingredient, quantity, unit). Optional: print or “save list” (when that API exists).

---

## 6. Implementation Phases

| Phase | Scope | Deliverables |
|-------|--------|---------------|
| **1. Auth** | User model, register/login, JWT, dependency | DB migration (user), /auth/register, /auth/login, get_current_user, frontend login/register + token storage and protected layout. |
| **2. Recipes** | Recipe + Ingredient + RecipeIngredient models and CRUD | Migrations, POST/GET/PUT/DELETE /recipes, frontend “My recipes” and create/edit/delete. |
| **3. Shopping list (generate)** | No persistence of lists yet | POST /shopping-list/generate, frontend “Plan meals” + quantity selectors + generated list view. |
| **4. (Optional)** | Saved shopping lists | shopping_list + shopping_list_recipe, APIs to save/load lists, frontend “Saved lists”. |

---

## 7. Assumptions & Alternatives

### 7.1 Assumptions

- One user per email; email is the login identifier.
- Recipes are private to the user (no sharing in v1).
- Ingredient names are normalized per name (e.g. “all-purpose flour” one row in `ingredient`); duplicate names create one ingredient, reused across recipes.
- Shopping list aggregation uses the same unit per ingredient line; no automatic unit conversion in v1.
- Frontend is a SPA; auth is JWT in header (or cookie in a later iteration).

### 7.2 Alternatives Considered

- **Auth**: Session cookies instead of JWT — better for “logout all devices” and revocation; JWT chosen for statelessness and simple mobile/future client support.
- **Ingredient model**: Free-text “ingredient + quantity + unit” per recipe (no normalized Ingredient table) — simpler schema but harder to aggregate; normalized ingredient table chosen for correct shopping aggregation.
- **Saved shopping lists**: Deferred to after “generate” works; keeps first version minimal.

### 7.3 Security / Validation

- Passwords: min length (e.g. 8), hash with bcrypt/argon2.
- Rate limit login/register in production.
- Validate recipe ownership on every recipe_id (user_id = current_user.id).
- Sanitize/validate ingredient names and units (max length, no script injection).

---

## 8. File / Module Sketch (Backend)

- `app/models.py`: User, Recipe, Ingredient, RecipeIngredient; optional ShoppingList, ShoppingListRecipe.
- `app/schemas.py`: Auth (Register, Login, Token, User), Recipe (create/update/response), Shopping (GenerateRequest, AggregatedIngredient).
- `app/auth.py`: hash_password, verify_password, create_access_token, get_current_user (dependency).
- `app/main.py`: include auth and recipe routers; mount existing health/items if kept.
- `app/routers/auth.py`: register, login, me.
- `app/routers/recipes.py`: CRUD recipes (and resolve ingredients inside).
- `app/routers/shopping_list.py`: generate (and later save/list).

---

This design is enough to implement auth, recipes, and shopping-list generation in the order above. Saved shopping lists and unit conversion can be added in a later iteration.
