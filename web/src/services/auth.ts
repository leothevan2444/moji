export interface SessionStatus { required: boolean; authenticated: boolean }
export const AUTH_REQUIRED_EVENT = "moji:auth-required";
export type AuthErrorCode = "INVALID_CREDENTIALS" | "ORIGIN_NOT_ALLOWED" | "LOGIN_RATE_LIMITED" | "SESSION_LIMIT" | "UNAVAILABLE";
export class AuthError extends Error {
  constructor(public readonly code: AuthErrorCode) { super(code); this.name = "AuthError"; }
}
export async function sessionStatus(): Promise<SessionStatus> {
  const response = await fetch("/api/auth/session", { cache: "no-store" });
  if (!response.ok) throw new AuthError("UNAVAILABLE");
  return response.json() as Promise<SessionStatus>;
}
export async function login(username: string, password: string) {
  let response: Response;
  try {
    response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
  } catch { throw new AuthError("UNAVAILABLE"); }
  if (response.ok) return;
  const body = await response.json().catch(() => null) as { error?: string } | null;
  if (response.status === 401 && body?.error === "INVALID_CREDENTIALS") throw new AuthError("INVALID_CREDENTIALS");
  if (response.status === 403 && body?.error === "ORIGIN_NOT_ALLOWED") throw new AuthError("ORIGIN_NOT_ALLOWED");
  if (response.status === 429) throw new AuthError(body?.error === "SESSION_LIMIT" ? "SESSION_LIMIT" : "LOGIN_RATE_LIMITED");
  throw new AuthError("UNAVAILABLE");
}
export async function logout() {
  const response = await fetch("/api/auth/logout", { method: "POST" });
  if (!response.ok) throw new Error("LOGOUT_FAILED");
  window.location.reload();
}
export const authenticatedFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  if (response.status === 401) window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT));
  return response;
};
