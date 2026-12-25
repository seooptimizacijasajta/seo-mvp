export interface PermalinkIssue {
  url: string;
  reasons: string[];
  /** Null when a person has to choose the name. */
  suggestion: string | null;
}

const LATIN: Record<string, string> = { đ: "dj", ß: "ss", ł: "l", ø: "o", æ: "ae", œ: "oe", ı: "i" };
const slug = (s: string) =>
  s.toLowerCase().replace(/[đßłøæœı]/g, (c) => LATIN[c]).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");

const shorten = (s: string, max = 60) => {
  if (s.length <= max) return s;
  const cut = s.slice(0, max + 1);
  return cut.slice(0, Math.max(cut.lastIndexOf("-"), 20)).replace(/-+$/, "");
};

/** Looks only for addresses with a clear drawback. Words, dates and endings such as .html are fine as they are. */
export function permalinkIssue(address: string, title: string | null, siteName: string | null): PermalinkIssue | null {
  const url = new URL(address);
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return { url: address, reasons: ["contains characters that cannot be read"], suggestion: null };
  }
  const reasons: string[] = [];
  const parts = path.split("/").filter(Boolean);
  const last = parts[parts.length - 1] || "";
  const [, stem, ending] = /^(.*?)(\.(?:html?|php|aspx?|jsp))?$/i.exec(last) || [, last, ""];
  const id = [...url.searchParams.keys()].find((k) => /^(p|page_id|id|cat|post|article|product_id|itemid)$/i.test(k));
  if (id) reasons.push("a number in a parameter instead of words");
  else if (/^\d+$/.test(stem!) && !/^(19|20)\d\d$/.test(stem!) && !/^(page|strana|seite)$/i.test(parts[parts.length - 2] || "")) reasons.push("only a number instead of words");
  if (/[A-ZČĆŠŽĐ]/.test(path)) reasons.push("capital letters");
  if (path.includes("_")) reasons.push("underscores instead of hyphens");
  if (/[\s+,;'"()!|<>\\]/.test(path)) reasons.push("spaces or punctuation");
  if (/--/.test(path)) reasons.push("repeated hyphens");
  if (/\/\//.test(path)) reasons.push("repeated slashes");
  if (path.length > 115) reasons.push(`${path.length} characters long`);
  if (!reasons.length) return null;

  const fromTitle = title ? shorten(slug(title.split(/\s[|–—-]\s/).filter((t) => t.trim() !== siteName)[0] || "")) : "";
  if (id || /only a number/.test(reasons.join())) {
    if (!fromTitle) return { url: address, reasons, suggestion: null };
    const folder = id ? [] : parts.slice(0, -1).map(slug);
    return { url: address, reasons, suggestion: `${url.origin}/${[...folder, fromTitle].join("/")}${ending || (url.pathname.endsWith("/") ? "/" : "")}` };
  }
  const folders = parts.slice(0, -1).map(slug).filter(Boolean);
  const name = path.length > 115 ? shorten(slug(stem!)) : slug(stem!);
  const suggestion = `${url.origin}/${[...folders, name].filter(Boolean).join("/")}${(ending || "").toLowerCase()}${!ending && url.pathname.endsWith("/") ? "/" : ""}`;
  return { url: address, reasons, suggestion: suggestion === address ? null : suggestion };
}

/** Problems for all addresses. A suggestion that is already in use, or suggested twice, is dropped. */
export function permalinkIssues(pages: { url: string; title: string | null }[], used: Set<string>, siteName: string | null): PermalinkIssue[] {
  const found = pages.map((p) => permalinkIssue(p.url, p.title, siteName)).filter((x): x is PermalinkIssue => x !== null);
  const times = new Map<string, number>();
  found.forEach((f) => f.suggestion && times.set(f.suggestion, (times.get(f.suggestion) || 0) + 1));
  return found.map((f) => (f.suggestion && (used.has(f.suggestion) || times.get(f.suggestion)! > 1) ? { ...f, suggestion: null } : f));
}
