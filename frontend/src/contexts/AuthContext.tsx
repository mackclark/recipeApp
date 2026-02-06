import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  apiFetch,
  clearAuth,
  getStoredUser,
  getToken,
  setStoredUser,
  setToken as persistToken,
} from "../api/client";

interface User {
  id: number;
  email: string;
}

interface AuthState {
  token: string | null;
  user: User | null;
  loading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => void;
  setUnauthorized: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

interface AuthProviderProps {
  children: ReactNode;
  onUnauthorized?: () => void;
}

export function AuthProvider({ children, onUnauthorized }: AuthProviderProps) {
  const [state, setState] = useState<AuthState>({
    token: null,
    user: null,
    loading: true,
  });

  const setUnauthorized = useCallback(() => {
    clearAuth();
    setState({ token: null, user: null, loading: false });
    onUnauthorized?.();
  }, [onUnauthorized]);

  const loadStored = useCallback(async () => {
    const token = getToken();
    const user = getStoredUser();
    if (!token || !user) {
      setState({ token: null, user: null, loading: false });
      return;
    }
    try {
      const res = await fetch("/api/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        clearAuth();
        setState({ token: null, user: null, loading: false });
        return;
      }
      const me = (await res.json()) as User;
      setStoredUser(me);
      setState({ token, user: me, loading: false });
    } catch {
      clearAuth();
      setState({ token: null, user: null, loading: false });
    }
  }, []);

  useEffect(() => {
    loadStored();
  }, [loadStored]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.detail || "Login failed");
    }
    const data = (await res.json()) as {
      access_token: string;
      token_type: string;
      user: User;
    };
    persistToken(data.access_token);
    setStoredUser(data.user);
    setState({ token: data.access_token, user: data.user, loading: false });
  }, []);

  const register = useCallback(async (email: string, password: string) => {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.detail || "Registration failed");
    }
    const data = (await res.json()) as {
      access_token: string;
      token_type: string;
      user: User;
    };
    persistToken(data.access_token);
    setStoredUser(data.user);
    setState({ token: data.access_token, user: data.user, loading: false });
  }, []);

  const logout = useCallback(() => {
    clearAuth();
    setState({ token: null, user: null, loading: false });
  }, []);

  const value: AuthContextValue = {
    ...state,
    login,
    register,
    logout,
    setUnauthorized,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
