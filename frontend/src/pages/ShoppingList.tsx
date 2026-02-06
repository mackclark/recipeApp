import { useState, useEffect, useCallback } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
  Container,
  List,
  ListItem,
  ListItemText,
  Typography,
  Alert,
  CircularProgress,
  TextField,
} from "@mui/material";
import { apiFetch } from "../api/client";
import { useAuth } from "../contexts/AuthContext";

interface RecipeListItem {
  id: number;
  name: string;
  servings: number | null;
}

interface AggregatedIngredient {
  ingredient_name: string;
  quantity: number;
  unit: string;
}

export default function ShoppingList() {
  const { setUnauthorized } = useAuth();
  const [recipes, setRecipes] = useState<RecipeListItem[]>([]);
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [ingredients, setIngredients] = useState<AggregatedIngredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRecipes = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch("/recipes", {}, setUnauthorized);
      if (!res.ok) throw new Error("Failed to load recipes");
      const data = await res.json();
      setRecipes(data);
      setQuantities((prev) => {
        const next = { ...prev };
        data.forEach((r: RecipeListItem) => {
          if (next[r.id] === undefined) next[r.id] = 0;
        });
        return next;
      });
    } catch (e) {
      if ((e as Error).message === "Unauthorized") return;
      setError(e instanceof Error ? e.message : "Could not load recipes.");
    } finally {
      setLoading(false);
    }
  }, [setUnauthorized]);

  useEffect(() => {
    loadRecipes();
  }, [loadRecipes]);

  const setQuantity = (recipeId: number, value: number) => {
    setQuantities((prev) => ({ ...prev, [recipeId]: Math.max(0, value) }));
  };

  const handleGenerate = async () => {
    const items = Object.entries(quantities)
      .filter(([, qty]) => qty > 0)
      .map(([recipe_id, quantity]) => ({ recipe_id: Number(recipe_id), quantity }));
    if (items.length === 0) {
      setError("Select at least one recipe with quantity > 0.");
      return;
    }
    setError(null);
    setGenerating(true);
    try {
      const res = await apiFetch(
        "/shopping-list/generate",
        {
          method: "POST",
          body: JSON.stringify({ items }),
        },
        setUnauthorized
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || "Failed to generate list");
      }
      const data = await res.json();
      setIngredients(data.ingredients ?? []);
    } catch (e) {
      if ((e as Error).message === "Unauthorized") return;
      setError(e instanceof Error ? e.message : "Failed to generate list");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <Typography variant="h5" component="h1" gutterBottom>
        Shopping list
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        Choose how many times you'll make each recipe, then generate your list.
      </Typography>
      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
          <CircularProgress />
        </Box>
      ) : error && !ingredients.length ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      ) : null}
      {!loading && recipes.length === 0 ? (
        <Typography color="text.secondary">
          Add some recipes first, then come back to build a shopping list.
        </Typography>
      ) : (
        <>
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="subtitle1" gutterBottom>
                Recipes
              </Typography>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {recipes.map((r) => (
                  <Box
                    key={r.id}
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 1,
                    }}
                  >
                    <Typography sx={{ flex: 1, minWidth: 120 }}>{r.name}</Typography>
                    <TextField
                      type="number"
                      size="small"
                      label="Times"
                      value={quantities[r.id] ?? 0}
                      onChange={(e) => setQuantity(r.id, Number(e.target.value) || 0)}
                      inputProps={{ min: 0, step: 1 }}
                      sx={{ width: 100 }}
                    />
                  </Box>
                ))}
              </Box>
              <Button
                variant="contained"
                onClick={handleGenerate}
                disabled={generating}
                startIcon={generating ? <CircularProgress size={20} color="inherit" /> : null}
                sx={{ mt: 2 }}
              >
                {generating ? "Generating…" : "Generate list"}
              </Button>
            </CardContent>
          </Card>
          {ingredients.length > 0 && (
            <Card>
              <CardContent>
                <Typography variant="subtitle1" gutterBottom>
                  Your list
                </Typography>
                <List dense disablePadding>
                  {ingredients.map((row, i) => (
                    <ListItem key={i}>
                      <ListItemText
                        primary={row.ingredient_name}
                        secondary={`${row.quantity} ${row.unit}`}
                        primaryTypographyProps={{ fontWeight: 500 }}
                      />
                    </ListItem>
                  ))}
                </List>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </Container>
  );
}
