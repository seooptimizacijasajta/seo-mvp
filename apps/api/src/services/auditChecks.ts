import { URL } from "node:url";
import { checkAiBots, type AiBotAccess } from "./aiBots.js";
import { RETRY_AFTER_MS, isBotWall } from "./botWall.js";
import { readLocalFacts, type LocalFacts } from "./localSeo.js";

export interface BrokenLinkItem {
  sourceUrl: string;
  targetUrl: string;
  statusCode: number | null;
  anchorText: string;
  isExternal: boolean;
  error?: string;
}

export interface LlmsAuditResult {
  llmsTxtExists: boolean;
  llmsTxtStatus: number | null;
  llmsFullTxtExists: boolean;
  llmsFullTxtStatus: number | null;
  generatedLlmsTxt: string;
}

export interface UpsellSignal {
  code: "SLOW_HOSTING" | "BROKEN_LINKS" | "MISSING_LLMS_TXT";
  severity: "high" | "medium";
  title: string;
  offer: string;
}

export interface SiteAuditReport {
  targetUrl: string;
  ttfbMs: number | null;
  statusCode: number | null;
  brokenLinks: BrokenLinkItem[];
  llms: LlmsAuditResult;
  upsells: UpsellSignal[];
  checkedAt: string;
  page: PageFacts;
  internalLinks: string[];
  linksChecked: number;
  robotsTxt: string | null;
  sitemapFound: boolean;
  sitemapUrl: string;
  aiBots: AiBotAccess[];
  local: LocalFacts;
  /** The site served a bot protection page, so the findings are not about the real page. */
  blocked: boolean;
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

async function fetchWithTimeout(url: string, timeoutMs = 8000, method: "GET" | "HEAD" = "GET") {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();
  try {
    const res = await fetch(url, {
      method,
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "WebSEOSolutionsAudit/1.0 (+https://app.webseosolutions.net/)"
      }
    });
    const ttfbMs = Math.round(performance.now() - start);
    return { res, ttfbMs, error: undefined as string | undefined };
  } catch (err) {
    const ttfbMs = Math.round(performance.now() - start);
    return {
      res: null,
      ttfbMs,
      error: err instanceof Error ? err.message : "Request failed"
    };
  } finally {
    clearTimeout(timer);
  }
}

function extractLinks(html: string, baseUrl: string) {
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

export async function runSiteAudit(rawUrl: string, maxLinksToCheck = 25): Promise<SiteAuditReport> {
  const rootUrl = parsePublicUrl(rawUrl);
  const origin = rootUrl.origin;
  const targetUrl = rootUrl.toString();

  let home = await fetchWithTimeout(targetUrl, 10000, "GET");
  let html = home.res ? await home.res.text() : "";
  if (isBotWall(home.res?.status ?? null, html)) {
    await new Promise((r) => setTimeout(r, RETRY_AFTER_MS));
    home = await fetchWithTimeout(targetUrl, 10000, "GET");
    html = home.res ? await home.res.text() : "";
  }
  const blocked = isBotWall(home.res?.status ?? null, html);
  const page = readPageFacts(html);
  const title = page.title || rootUrl.hostname;
  const description = page.description || "";

  // 1) Provjera llms.txt i llms-full.txt
  const llmsRes = await fetchWithTimeout(`${origin}/llms.txt`, 6000, "GET");
  const llmsFullRes = await fetchWithTimeout(`${origin}/llms-full.txt`, 6000, "HEAD");
  const robotsRes = await fetchWithTimeout(`${origin}/robots.txt`, 6000, "GET");
  const isText = (r: Response | null) => Boolean(r && r.status === 200 && !/html/i.test(r.headers.get("content-type") || ""));
  const robotsTxt = isText(robotsRes.res) ? (await robotsRes.res!.text()).replace(/^\uFEFF/, "").slice(0, 50000) : null;
  const declaredSitemap = /^\s*sitemap\s*:\s*(\S+)/im.exec(robotsTxt || "");
  const sitemapFound = declaredSitemap
    ? true
    : isText((await fetchWithTimeout(`${origin}/sitemap.xml`, 6000, "GET")).res);

  const extracted = extractLinks(html, targetUrl);
  const uniqueLinks = Array.from(new Map(extracted.map((x) => [x.href, x])).values()).slice(0, maxLinksToCheck);

  // 2) Broken links, checked in small batches. Login walls and bot protection are not broken links.
  const notProof = new Set([401, 403, 405, 429, 999]);
  const brokenLinks: BrokenLinkItem[] = [];
  for (let i = 0; i < uniqueLinks.length; i += 8) {
    const batch = await Promise.all(
      uniqueLinks.slice(i, i + 8).map(async (link) => {
        let check = await fetchWithTimeout(link.href, 6000, "HEAD");
        if (!check.res || check.res.status >= 400) check = await fetchWithTimeout(link.href, 7000, "GET");
        return { link, check, status: check.res ? check.res.status : null };
      })
    );
    for (const { link, check, status } of batch) {
      if (status !== null && (status < 400 || notProof.has(status))) continue;
      brokenLinks.push({
        sourceUrl: targetUrl,
        targetUrl: link.href,
        statusCode: status,
        anchorText: link.anchor,
        isExternal: new URL(link.href).origin !== origin,
        error: check.error
      });
    }
  }

  // 3) Nacrt llms.txt
  const broken = new Set(brokenLinks.map((b) => b.targetUrl));
  const internalLinks = uniqueLinks
    .filter((l) => new URL(l.href).origin === origin && !broken.has(l.href))
    .slice(0, 20)
    .map((l) => `- [${(l.anchor || new URL(l.href).pathname).replace(/[[\]]/g, "")}](${l.href})`)
    .join("\n");

  const generatedLlmsTxt = [
    `# ${title}`,
    ...(description ? [`> ${description}`] : []),
    "",
    "## Key Pages",
    internalLinks || `- [Home](${targetUrl})`
  ].join("\n");

  const llms: LlmsAuditResult = {
    llmsTxtExists: isText(llmsRes.res),
    llmsTxtStatus: llmsRes.res ? llmsRes.res.status : null,
    llmsFullTxtExists: isText(llmsFullRes.res),
    llmsFullTxtStatus: llmsFullRes.res ? llmsFullRes.res.status : null,
    generatedLlmsTxt
  };

  // 4) Upsell pravila za tvoj hosting i uslugu
  const upsells: UpsellSignal[] = [];
  if ((home.ttfbMs ?? 0) > 600) {
    upsells.push({
      code: "SLOW_HOSTING",
      severity: "high",
      title: `Spor odgovor servera (TTFB ${home.ttfbMs} ms)`,
      offer: "Migracija na moj brzi hosting + keširanje"
    });
  }
  if (brokenLinks.length >= 3) {
    upsells.push({
      code: "BROKEN_LINKS",
      severity: "medium",
      title: `Pronađeno ${brokenLinks.length} polomljenih linkova`,
      offer: "Paket ručnog čišćenja 404 linkova i 301 redirecta"
    });
  }
  if (!llms.llmsTxtExists) {
    upsells.push({
      code: "MISSING_LLMS_TXT",
      severity: "medium",
      title: "Nedostaje /llms.txt za AI pretragu",
      offer: "GEO / LLM paket: postavljanje llms.txt i JSON-LD šeme"
    });
  }

  return {
    targetUrl,
    ttfbMs: home.res ? home.ttfbMs : null,
    statusCode: home.res ? home.res.status : null,
    brokenLinks,
    llms,
    upsells,
    checkedAt: new Date().toISOString(),
    page,
    internalLinks: uniqueLinks
      .filter((l) => new URL(l.href).origin === origin && !broken.has(l.href))
      .map((l) => l.href)
      .filter((h) => !/\.(jpe?g|png|gif|webp|svg|pdf|zip|mp4|css|js|xml|txt)$/i.test(new URL(h).pathname)),
    linksChecked: uniqueLinks.length,
    robotsTxt,
    sitemapFound,
    sitemapUrl: declaredSitemap?.[1] || `${origin}/sitemap.xml`,
    aiBots: checkAiBots(robotsTxt, rootUrl.pathname + rootUrl.search),
    local: readLocalFacts(html),
    blocked
  };
}
