const KEY = "imersao-workspace:after-sign-in";

/** Accepts only same-origin relative paths (blocks open redirects). */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  return value.slice(0, 300);
}

export function rememberNext(path: string | null) {
  if (path) sessionStorage.setItem(KEY, path);
  else sessionStorage.removeItem(KEY);
}

export function takeNext(): string | null {
  const v = safeNextPath(sessionStorage.getItem(KEY));
  sessionStorage.removeItem(KEY);
  return v;
}
