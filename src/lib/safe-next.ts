export function safeNext(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/";
  const base = "https://ritmeia.invalid";
  try {
    const target = new URL(value, base);
    if (target.origin !== base || target.pathname.replace(/\/+$/, "") === "/login") return "/";
    return value;
  } catch {
    return "/";
  }
}
