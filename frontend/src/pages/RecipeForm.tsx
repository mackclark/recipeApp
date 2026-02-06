import { useState, useEffect, useCallback } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
  Container,
  TextField,
  Typography,
  Alert,
  CircularProgress,
} from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useAuth } from "../contexts/AuthContext";
import IngredientAutocomplete from "../components/IngredientAutocomplete";

interface IngredientRow {
  ingredient_name: string;
  quantity: number;
  unit: string;
}

const defaultIngredient = (): IngredientRow => ({
  ingredient_name: "",
  quantity: 0,
  unit: "",
});

export default function RecipeForm() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { setUnauthorized } = useAuth();
  const isEdit = id != null;
  const [name, setName] = useState("");
  const [instructions, setInstructions] = useState("");
  const [servings, setServings] = useState<number | "">("");
  const [ingredients, setIngredients] = useState<IngredientRow[]>([defaultIngredient()]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRecipe = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const res = await apiFetch(`/recipes/${id}`, {}, setUnauthorized);
      if (!res.ok) throw new Error("Failed to load recipe");
      const data = await res.json();
      setName(data.name);
      setInstructions(data.instructions ?? "");
      setServings(data.servings ?? "");
      setIngredients(
        data.ingredients?.length
          ? data.ingredients.map((i: { ingredient_name: string; quantity: number; unit: string }) => ({
              ingredient_name: i.ingredient_name,
              quantity: i.quantity,
              unit: i.unit,
            }))
          : [defaultIngredient()]
      );
    } catch (e) {
      if ((e as Error).message === "Unauthorized") return;
      setError(e instanceof Error ? e.message : "Could not load recipe");
    } finally {
      setLoading(false);
    }
  }, [id, setUnauthorized]);

  useEffect(() => {
    loadRecipe();
  }, [loadRecipe]);

  const addIngredient = () => {
    setIngredients((prev) => [...prev, defaultIngredient()]);
  };

  const removeIngredient = (index: number) => {
    setIngredients((prev) => prev.filter((_, i) => i !== index));
  };

  const updateIngredient = (index: number, field: keyof IngredientRow, value: string | number) => {
    setIngredients((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Name is required");
      return;
    }
    const ingredientList = ingredients.filter((i) => i.ingredient_name.trim() !== "");
    const payload = {
      name: trimmedName,
      instructions: instructions.trim() || null,
      servings: servings === "" ? null : Number(servings),
      ingredients: ingredientList.map((i) => ({
        ingredient_name: i.ingredient_name.trim(),
        quantity: Number(i.quantity) || 0,
        unit: (i.unit || "unit").trim(),
      })),
    };
    setSaving(true);
    try {
      if (isEdit) {
        const res = await apiFetch(`/recipes/${id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        }, setUnauthorized);
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.detail || "Failed to update");
        }
      } else {
        const res = await apiFetch("/recipes", {
          method: "POST",
          body: JSON.stringify(payload),
        }, setUnauthorized);
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.detail || "Failed to create");
        }
      }
      navigate("/recipes", { replace: true });
    } catch (e) {
      if ((e as Error).message === "Unauthorized") return;
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <Typography variant="h5" component="h1" gutterBottom>
        {isEdit ? "Edit recipe" : "New recipe"}
      </Typography>
      <Card>
        <CardContent>
          <form onSubmit={handleSubmit}>
            <TextField
              fullWidth
              label="Recipe name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              margin="normal"
              required
            />
            <TextField
              fullWidth
              label="Instructions"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              margin="normal"
              multiline
              minRows={3}
            />
            <TextField
              type="number"
              label="Servings"
              value={servings}
              onChange={(e) => setServings(e.target.value === "" ? "" : Number(e.target.value))}
              margin="normal"
              inputProps={{ min: 1 }}
              sx={{ width: 120 }}
            />
            <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>
              Ingredients
            </Typography>
            {ingredients.map((row, index) => (
              <Box key={index} sx={{ display: "flex", gap: 1, alignItems: "center", mb: 1 }}>
                <IngredientAutocomplete
                  value={row.ingredient_name}
                  onChange={(v) => updateIngredient(index, "ingredient_name", v)}
                  placeholder="Ingredient"
                  size="small"
                />
                <TextField
                  type="number"
                  placeholder="Qty"
                  value={row.quantity || ""}
                  onChange={(e) => updateIngredient(index, "quantity", e.target.value)}
                  size="small"
                  inputProps={{ min: 0, step: 0.25 }}
                  sx={{ width: 80 }}
                />
                <TextField
                  placeholder="Unit"
                  value={row.unit}
                  onChange={(e) => updateIngredient(index, "unit", e.target.value)}
                  size="small"
                  sx={{ width: 100 }}
                />
                <Button
                  size="small"
                  color="error"
                  onClick={() => removeIngredient(index)}
                  disabled={ingredients.length <= 1}
                >
                  Remove
                </Button>
              </Box>
            ))}
            <Button type="button" size="small" onClick={addIngredient} sx={{ mt: 1 }}>
              + Add ingredient
            </Button>
            {error && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {error}
              </Alert>
            )}
            <Box sx={{ mt: 3, display: "flex", gap: 2 }}>
              <Button type="submit" variant="contained" disabled={saving}>
                {saving ? <CircularProgress size={24} /> : isEdit ? "Save" : "Create"}
              </Button>
              <Button type="button" onClick={() => navigate("/recipes")}>
                Cancel
              </Button>
            </Box>
          </form>
        </CardContent>
      </Card>
    </Container>
  );
}
