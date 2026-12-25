export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "https://webseosolutions-api.vercel.app").trim().replace(/\/+$/, "");

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "https://example.com";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
