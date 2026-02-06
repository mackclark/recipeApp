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
  TextField,
  Typography,
  Alert,
  CircularProgress,
} from "@mui/material";
import { apiFetch } from "../api/client";
import { useAuth } from "../contexts/AuthContext";

interface Item {
  id: number;
  name: string;
}

export default function Home() {
  const { setUnauthorized } = useAuth();
  const [name, setName] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch("/items", {}, setUnauthorized);
      if (!res.ok) throw new Error("Failed to load items");
      const data = await res.json();
      setItems(data);
    } catch (e) {
      if ((e as Error).message === "Unauthorized") return;
      setError(e instanceof Error ? e.message : "Could not load items.");
    } finally {
      setLoading(false);
    }
  }, [setUnauthorized]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmed = name.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      const res = await apiFetch(
        "/items",
        {
          method: "POST",
          body: JSON.stringify({ name: trimmed }),
        },
        setUnauthorized
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setFormError(data.detail || res.statusText || "Failed to save");
        return;
      }
      setName("");
      loadItems();
    } catch (e) {
      if ((e as Error).message === "Unauthorized") return;
      setFormError(e instanceof Error ? e.message : "Network error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Container maxWidth="sm" sx={{ py: 4 }}>
        <Typography variant="h5" component="h1" gutterBottom>
          Add item
        </Typography>
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <form onSubmit={handleSubmit}>
              <TextField
                fullWidth
                label="Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter a name"
                margin="normal"
                autoComplete="off"
                error={!!formError}
                helperText={formError}
              />
              <Button
                type="submit"
                variant="contained"
                disabled={submitting}
                startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : null}
                sx={{ mt: 1 }}
              >
                {submitting ? "Saving…" : "Save"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Typography variant="h6" component="h2" gutterBottom>
          Saved items
        </Typography>
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
            <CircularProgress />
          </Box>
        ) : error ? (
          <Alert severity="error" sx={{ mt: 1 }}>
            {error}
          </Alert>
        ) : items.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 2 }}>
            No items yet. Add one above.
          </Typography>
        ) : (
          <List disablePadding>
            {items.map((item) => (
              <ListItem
                key={item.id}
                component={Card}
                sx={{ mb: 1 }}
                variant="outlined"
              >
                <ListItemText
                  primary={item.name}
                  secondary={`#${item.id}`}
                  secondaryTypographyProps={{ variant: "caption" }}
                />
              </ListItem>
            ))}
          </List>
        )}
      </Container>
  );
}
