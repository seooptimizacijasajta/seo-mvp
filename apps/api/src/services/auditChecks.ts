import { URL } from "node:url";

export interface BrokenLinkItem {
  sourceUrl: string;
  targetUrl: string;
  statusCode: number | null;
  anchorText: string;
  isExternal: boolean;
  error?: string;
}

export interface PageFacts {
  title: string | null;
  description: string | null;
  siteName: string | null;
  h1Count: number;
  canonical: string | null;
  lang: string | null;
  hasViewport: boolean;
  hasJsonLd: boolean;
  imagesTotal: number;
  imagesMissingAlt: number;
}

export class InvalidUrlError extends Error {
  statusCode = 400;
}

/** Accepts public http(s) websites only. Local names and IP addresses are refused. */
export function parsePublicUrl(raw: unknown): URL {
  const value = typeof raw === "string" ? raw.trim() : "";
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    throw new InvalidUrlError("Enter a valid website address.");
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const isIp = host.startsWith("[") || /^[\d.]+$/.test(host);
  if (!/^https?:$/.test(url.protocol) || url.username || isIp || !host.includes(".") || /\.(local|internal|localhost)$/.test(host))
    throw new InvalidUrlError("Enter a valid public website address.");
  url.hash = "";
  return url;
}

const decodeEntities = (s: string) =>
  s
    .replace(/&#x([0-9a-f]{1,6});/gi, (m, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch { return m; } })
    .replace(/&#(\d{1,7});/g, (m, n) => { try { return String.fromCodePoint(Number(n)); } catch { return m; } })
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return m ? decodeEntities(m[1] ?? m[2] ?? m[3] ?? "").replace(/\s+/g, " ").trim() : null;
}

export function readPageFacts(rawHtml: string): PageFacts {
  const hasJsonLd = /<script[^>]+application\/ld\+json/i.test(rawHtml);
  const html = rawHtml.replace(/<!--[\s\S]*?-->/g, "").replace(/<script\b[\s\S]*?<\/script>/gi, "");
  const noSvg = html.replace(/<svg\b[\s\S]*?<\/svg>/gi, "");
  const metas = html.match(/<meta\b[^>]*>/gi) || [];
  const meta = (key: string) => {
    const tag = metas.find((m) => (attr(m, "name") || attr(m, "property") || "").toLowerCase() === key);
    return (tag && attr(tag, "content")) || null;
  };
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(noSvg);
  const canonical = (html.match(/<link\b[^>]*>/gi) || []).find((l) => (attr(l, "rel") || "").toLowerCase() === "canonical");
  const images = html.match(/<img\b[^>]*>/gi) || [];
  return {
    title: (title && decodeEntities(title[1]).replace(/\s+/g, " ").trim()) || null,
    description: meta("description"),
    siteName: meta("og:site_name"),
    h1Count: (html.match(/<h1\b/gi) || []).length,
    canonical: (canonical && attr(canonical, "href")) || null,
    lang: attr((html.match(/<html\b[^>]*>/i) || [""])[0], "lang") || null,
    hasViewport: Boolean(meta("viewport")),
    hasJsonLd,
    imagesTotal: images.length,
    imagesMissingAlt: images.filter((i) => !/\salt(\s|=|>|\/)/i.test(i)).length,
  };
}

export function extractLinks(html: string, baseUrl: string) {
  const links: { href: string; anchor: string }[] = [];
  const regex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const rawHref = match[1].trim();
    if (!rawHref || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:") || rawHref.startsWith("#") || rawHref.startsWith("javascript:")) {
      continue;
    }
    try {
      const parsed = new URL(decodeEntities(rawHref), baseUrl);
      if (!/^https?:$/.test(parsed.protocol)) continue;
      parsed.hash = "";
      const resolved = parsed.toString();
      const anchor = decodeEntities(match[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 120);
      links.push({ href: resolved, anchor });
    } catch {
      // Ignoriši nevalidne URL-ove
    }
  }
  return links;
}
