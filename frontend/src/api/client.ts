const API = "/api";
const TOKEN_KEY = "recipe_app_token";
const USER_KEY = "recipe_app_user";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function getStoredUser(): { id: number; email: string } | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as { id: number; email: string };
  } catch {
    return null;
  }
}

export function setStoredUser(user: { id: number; email: string }): void {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export type AuthError = { status: 401; message: string };

/**
 * Fetch with Authorization header. On 401, clears stored auth and throws.
 * Caller should redirect to login when this throws.
 */
export async function apiFetch(
  path: string,
  options: RequestInit = {},
  onUnauthorized?: () => void
): Promise<Response> {
  const token = getToken();
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (!headers.has("Content-Type") && options.body && typeof options.body === "string") {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(`${API}${path}`, { ...options, headers });
  if (res.status === 401) {
    clearAuth();
    onUnauthorized?.();
    throw new Error("Unauthorized");
  }
  return res;
}

export { API };
