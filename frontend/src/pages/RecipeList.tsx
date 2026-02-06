import { useState, useEffect, useCallback } from "react";
import {
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Typography,
  Alert,
  CircularProgress,
} from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useAuth } from "../contexts/AuthContext";

interface RecipeListItem {
  id: number;
  name: string;
  servings: number | null;
}

export default function RecipeList() {
  const { setUnauthorized } = useAuth();
  const [recipes, setRecipes] = useState<RecipeListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadRecipes = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch("/recipes", {}, setUnauthorized);
      if (!res.ok) throw new Error("Failed to load recipes");
      const data = await res.json();
      setRecipes(data);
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

  const handleDeleteConfirm = async () => {
    if (deleteId == null) return;
    setDeleting(true);
    try {
      const res = await apiFetch(`/recipes/${deleteId}`, { method: "DELETE" }, setUnauthorized);
      if (!res.ok) throw new Error("Failed to delete");
      setDeleteId(null);
      loadRecipes();
    } catch (e) {
      if ((e as Error).message === "Unauthorized") return;
      setError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3 }}>
        <Typography variant="h5" component="h1">
          My recipes
        </Typography>
        <Button variant="contained" component={RouterLink} to="/recipes/new">
          Add recipe
        </Button>
      </Box>
      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
          <CircularProgress />
        </Box>
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : recipes.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4 }}>
          No recipes yet. Add one to get started.
        </Typography>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {recipes.map((r) => (
            <Card key={r.id}>
              <CardContent>
                <Typography variant="h6">{r.name}</Typography>
                {r.servings != null && (
                  <Typography variant="body2" color="text.secondary">
                    Serves {r.servings}
                  </Typography>
                )}
              </CardContent>
              <CardActions>
                <Button size="small" component={RouterLink} to={`/recipes/${r.id}/edit`}>
                  Edit
                </Button>
                <Button size="small" color="error" onClick={() => setDeleteId(r.id)}>
                  Delete
                </Button>
              </CardActions>
            </Card>
          ))}
        </Box>
      )}
      <Dialog open={deleteId != null} onClose={() => !deleting && setDeleteId(null)}>
        <DialogTitle>Delete recipe?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteId(null)} disabled={deleting}>
            Cancel
          </Button>
          <Button onClick={handleDeleteConfirm} color="error" disabled={deleting}>
            {deleting ? <CircularProgress size={24} /> : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
