import { useState, useEffect, useCallback } from "react";
import { Autocomplete, TextField } from "@mui/material";
import { apiFetch } from "../api/client";
import { useAuth } from "../contexts/AuthContext";

const DEBOUNCE_MS = 300;

interface IngredientAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  size?: "small" | "medium";
  sx?: object;
}

export default function IngredientAutocomplete({
  value,
  onChange,
  placeholder = "Ingredient",
  size = "small",
  sx,
}: IngredientAutocompleteProps) {
  const { setUnauthorized } = useAuth();
  const [options, setOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [inputValue, setInputValue] = useState(value);

  useEffect(() => {
    setInputValue(value);
  }, [value]);

  useEffect(() => {
    const q = inputValue.trim();
    if (q.length < 2) {
      setOptions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await apiFetch(
          `/recipes/ingredients/suggest?q=${encodeURIComponent(q)}`,
          {},
          setUnauthorized
        );
        if (!res.ok) {
          setOptions([]);
          return;
        }
        const data = (await res.json()) as string[];
        setOptions(data);
      } catch {
        setOptions([]);
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [inputValue, setUnauthorized]);

  const handleChange = useCallback(
    (_: unknown, newValue: string | null) => {
      const next = newValue ?? "";
      onChange(next);
      setInputValue(next);
    },
    [onChange]
  );

  const handleInputChange = useCallback(
    (_: unknown, newInputValue: string) => {
      setInputValue(newInputValue);
      onChange(newInputValue);
    },
    [onChange]
  );

  return (
    <Autocomplete
      freeSolo
      options={options}
      value={value}
      inputValue={inputValue}
      onInputChange={handleInputChange}
      onChange={handleChange}
      loading={loading}
      size={size}
      sx={{ flex: 2, ...sx }}
      openOnFocus
      filterOptions={(opts) => opts}
      slotProps={{
        paper: {
          sx: { zIndex: 1400 },
        },
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          placeholder={placeholder}
          size={size}
        />
      )}
    />
  );
}
