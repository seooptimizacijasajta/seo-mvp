import { type AiBotAccess, checkAiBots, isAllowed } from "./aiBots.js";
import { type BrokenLinkItem, type PageFacts, InvalidUrlError, extractLinks, parsePublicUrl, readPageFacts } from "./auditChecks.js";
import { RETRY_AFTER_MS, isBotWall } from "./botWall.js";
import { type HtmlError, htmlErrors } from "./htmlCheck.js";
import { type LocalFacts, readLocalFacts } from "./localSeo.js";
import { type PermalinkIssue, permalinkIssues } from "./permalinks.js";
import { type TextFacts, readText } from "./pageText.js";

export interface Limits {
  pages: number;
  links: number;
  /** Requests at the same time. Kept low, because it is someone else's server. */
  workers: number;
  /** Protection pages to accept before giving up. After each one the check waits and goes on more slowly. */
  walls: number;
  /** Latest moments, counted from the start of the check, to stop reading pages and checking links. */
  crawlMs: number;
  linksMs: number;
}
export const FREE_LIMITS: Limits = { pages: 25, links: 80, workers: 3, walls: 3, crawlMs: 75_000, linksMs: 115_000 };
/** The server stops a request after 300 seconds, so everything has to be done well before that. */
export const PAID_LIMITS: Limits = { pages: 200, links: 300, workers: 4, walls: 12, crawlMs: 170_000, linksMs: 230_000 };
const UA = "WebSEOSolutionsAudit/1.0 (+https://app.webseosolutions.net/)";
const SKIP_FILE = /\.(jpe?g|png|gif|webp|avif|svg|ico|pdf|zip|rar|mp[34]|webm|docx?|xlsx?|pptx?|css|js|xml|txt|json|rss)$/i;

export interface Fetched {
  status: number | null;
  url: string;
  hops: number;
  ms: number;
  headers: Headers;
  body: string;
}

/** Follows redirects by hand, so that every address is checked before it is requested. */
export async function safeFetch(address: string, { method = "GET", timeoutMs = 10_000 } = {}): Promise<Fetched> {
  const started = performance.now();
  let url = address;
  let hops = 0;
  const fail = (status: number | null = null): Fetched => ({ status, url, hops, ms: Math.round(performance.now() - started), headers: new Headers(), body: "" });
  try {
    for (;;) {
      url = parsePublicUrl(url).toString();
      const hopStart = performance.now();
      const res = await fetch(url, { method, redirect: "manual", signal: AbortSignal.timeout(timeoutMs), headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,*/*;q=0.8" } });
      const ms = Math.round(performance.now() - hopStart);
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        void res.body?.cancel().catch(() => {});
        if (++hops > 6) return fail(res.status);
        url = new URL(location, url).toString();
        continue;
      }
      if (Number(res.headers.get("content-length") || 0) > 8_000_000) {
        void res.body?.cancel().catch(() => {});
        return { status: res.status, url, hops, ms, headers: res.headers, body: "" };
      }
      return { status: res.status, url, hops, ms, headers: res.headers, body: method === "HEAD" ? "" : (await res.text()).slice(0, 5_000_000) };
    }
  } catch {
    return fail();
  }
}

export interface PageInfo {
  url: string;
  status: number;
  ms: number;
  facts: PageFacts;
  words: number;
  noindex: boolean;
  questions: number;
  emptyLinks: number;
  ogReady: boolean;
  brokenJsonLd: number;
  mixed: number;
  local: LocalFacts;
  links: { href: string; anchor: string }[];
  /** Has a link whose text or address looks like an about or contact page. */
  aboutLink: boolean;
  text: TextFacts;
  hreflang: { lang: string; href: string }[];
  /** Clicks from the start page along the pages that were read, or null when no path was seen. */
  depth: number | null;
  htmlErrors: number;
}

export interface SiteFacts {
  start: string;
  origin: string;
  host: string;
  checkedAt: string;
  blocked: boolean;
  statusCode: number | null;
  ttfbMs: number | null;
  headers: Record<string, string>;
  pages: PageInfo[];
  pagesFound: number;
  badPages: { url: string; status: number | null }[];
  robotsTxt: string | null;
  sitemapUrl: string;
  sitemapUrls: string[] | null;
  llmsTxt: boolean;
  aiBots: AiBotAccess[];
  googlebotAllowed: boolean;
  httpRedirects: boolean | null;
  wwwUnified: boolean | null;
  missingPageStatus: number | null;
  linksChecked: number;
  brokenLinks: BrokenLinkItem[];
  redirectedLinks: number;
  sameAs: string[];
  orgName: string | null;
  hasHours: boolean;
  /** True when every page that was found could be read, so that links between pages can be judged. */
  complete: boolean;
  permalinks: PermalinkIssue[];
  htmlErrors: HtmlError[];
  htmlChecked: number;
  /** The start page is made by WordPress. Old pictures in wp-content/uploads do not count: they often stay after a move. */
  wordpress: boolean;
}

const ABOUT = /\b(about|contact|kontakt|impressum|o nama|über uns|contatti|contacto|à propos|who we are)\b/i;
const ABOUT_PATH = /[\/#-](about|contact|kontakt|impressum|imprint|o-nama|onama|ueber-uns|chi-siamo|contatti|contacto|a-propos|team)/i;

const isHtml = (f: Fetched) => /html/i.test(f.headers.get("content-type") || "") || /^\s*(<!doctype html|<html)/i.test(f.body);
const isText = (f: Fetched) => f.status === 200 && !isHtml(f) && f.body.trim().length > 0;
const cleanHost = (h: string) => h.toLowerCase().replace(/^www\./, "");

function pageInfo(f: Fetched): PageInfo {
  const html = f.body;
  const facts = readPageFacts(html);
  const noScript = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ");
  const text = noScript.replace(/<head\b[\s\S]*?<\/head>/i, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ");
  const robots = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]).filter((m) => /name\s*=\s*["']?(robots|googlebot)["'\s>]/i.test(m)).join(" ");
  const headings = [...noScript.matchAll(/<(h[2-4]|summary|dt)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => m[2].replace(/<[^>]+>/g, " ").trim());
  const og = (key: string) => new RegExp(`<meta\\b[^>]*property\\s*=\\s*["']og:${key}["'][^>]*content\\s*=\\s*["'][^"']|<meta\\b[^>]*content\\s*=\\s*["'][^"'][^>]*property\\s*=\\s*["']og:${key}["']`, "i").test(html);
  let brokenJsonLd = 0;
  for (const m of html.matchAll(/<script[^>]+type\s*=\s*["']?application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      JSON.parse(m[1].trim());
    } catch {
      brokenJsonLd++;
    }
  }
  const emptyLinks = [...noScript.matchAll(/<a\b([^>]*href[^>]*)>([\s\S]*?)<\/a>/gi)].filter(
    ([, attrs, inner]) => !/aria-label|title\s*=/i.test(attrs) && !inner.replace(/<[^>]+>/g, "").trim() && !/alt\s*=\s*["'][^"']/i.test(inner) && !/aria-label/i.test(inner),
  ).length;
  const mixed = f.url.startsWith("https:")
    ? (html.replace(/<!--[\s\S]*?-->/g, "").match(/<(?:img|script|iframe|video|audio|source)\b[^>]*\ssrc\s*=\s*["']http:\/\/|<link\b(?=[^>]*rel\s*=\s*["']?stylesheet)[^>]*href\s*=\s*["']http:\/\//gi) || []).length
    : 0;
  return {
    url: f.url,
    status: f.status ?? 0,
    ms: f.ms,
    facts,
    words: (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length,
    noindex: /noindex/i.test(robots) || /noindex/i.test(f.headers.get("x-robots-tag") || ""),
    questions: headings.filter((h) => h.endsWith("?")).length,
    emptyLinks,
    ogReady: og("title") && og("image"),
    brokenJsonLd,
    mixed,
    local: readLocalFacts(html),
    links: extractLinks(html, f.url),
    text: readText(html),
    hreflang: [...html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<link\b[^>]*>/gi)]
      .map((m) => m[0])
      .filter((t) => /rel\s*=\s*["']?alternate/i.test(t) && /hreflang/i.test(t))
      .map((t) => ({ lang: /hreflang\s*=\s*["']?([^"'\s>]+)/i.exec(t)?.[1] || "", href: (/href\s*=\s*["']([^"']+)/i.exec(t.replace(/hreflang\s*=\s*["']?[^"'\s>]+["']?/i, ""))?.[1] || "").replace(/&amp;/g, "&") })),
    depth: null,
    htmlErrors: 0,
    aboutLink: [...noScript.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].some(([, a, t]) => ABOUT.test(t.replace(/<[^>]+>/g, " ")) || ABOUT_PATH.test(/href\s*=\s*["']([^"']*)/i.exec(a)?.[1] || "")),
  };
}

async function eachLimited<T>(items: T[], limit: number, until: number, work: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < items.length && Date.now() < until) await work(items[next++]);
    }),
  );
}

async function readSitemap(url: string, host: string): Promise<string[] | null> {
  const locs = (xml: string) => [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
  const f = await safeFetch(url);
  if (f.status !== 200 || !/<(urlset|sitemapindex)\b/i.test(f.body)) return null;
  if (!/<sitemapindex\b/i.test(f.body)) return locs(f.body).slice(0, 5000);
  const out: string[] = [];
  for (const child of locs(f.body).slice(0, 4)) {
    try {
      if (cleanHost(new URL(child).hostname) !== host) continue;
    } catch {
      continue;
    }
    const c = await safeFetch(child);
    if (c.status === 200 && /<urlset\b/i.test(c.body)) out.push(...locs(c.body));
  }
  return out.slice(0, 5000);
}

function siteIdentity(html: string) {
  const sameAs = new Set<string>();
  let orgName: string | null = null;
  let hasHours = false;
  const walk = (n: any, depth: number) => {
    if (!n || typeof n !== "object" || depth > 8) return;
    if (Array.isArray(n)) return n.forEach((x) => walk(x, depth + 1));
    const types = [n["@type"]].flat().filter((t: unknown) => typeof t === "string") as string[];
    if (n.openingHours || n.openingHoursSpecification) hasHours = true;
    if (types.length && !types.some((t) => /^(WebSite|WebPage|BreadcrumbList|ListItem|ImageObject|Question|Answer|FAQPage)$/.test(t))) {
      if (!orgName && typeof n.name === "string" && (n.address || types.some((t) => /Organization|Business|Person|Corporation|Store/.test(t))) && !types.some((t) => /Article|Posting|Product|Event/.test(t))) orgName = n.name.slice(0, 120);
      [n.sameAs].flat().forEach((s: unknown) => typeof s === "string" && sameAs.add(s));
    }
    Object.values(n).forEach((x) => walk(x, depth + 1));
  };
  for (const m of html.matchAll(/<script[^>]+type\s*=\s*["']?application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1].trim()), 0);
    } catch {
      // counted elsewhere
    }
  }
  return { sameAs: [...sameAs], orgName, hasHours };
}

/** What a waiting buyer sees: pages read, pages to read, and the current step. */
export interface Progress {
  read: number;
  of: number;
  step: "pages" | "links" | "files";
}

export async function collectSite(rawUrl: unknown, limits: Limits = FREE_LIMITS, onProgress?: (p: Progress) => void): Promise<SiteFacts> {
  const startedAt = Date.now();
  const asked = parsePublicUrl(rawUrl);
  let home = await safeFetch(asked.toString());
  if (isBotWall(home.status, home.body)) {
    await new Promise((r) => setTimeout(r, RETRY_AFTER_MS));
    home = await safeFetch(asked.toString());
  }
  const blocked = isBotWall(home.status, home.body);
  const start = new URL(home.url);
  start.hash = "";
  const origin = start.origin;
  const host = cleanHost(start.hostname);
  const readable = !blocked && home.status !== null && home.status < 400;

  const base: SiteFacts = {
    start: start.toString(), origin, host, checkedAt: new Date().toISOString(), blocked,
    statusCode: home.status, ttfbMs: home.status === null ? null : home.ms, headers: Object.fromEntries(home.headers.entries()),
    pages: [], pagesFound: 0, badPages: [], robotsTxt: null, sitemapUrl: `${origin}/sitemap.xml`, sitemapUrls: null, llmsTxt: false,
    aiBots: checkAiBots(null, "/"), googlebotAllowed: true, httpRedirects: null, wwwUnified: null, missingPageStatus: null,
    linksChecked: 0, brokenLinks: [], redirectedLinks: 0, sameAs: [], orgName: null, hasHours: false,
    complete: false, permalinks: [], htmlErrors: [], htmlChecked: 0,
    wordpress: /\/wp-content\/(?:themes|plugins)\/|\/wp-includes\/|<meta\b[^>]*generator[^>]*WordPress/i.test(home.body) || /api\.w\.org/i.test(home.headers.get("link") || ""),
  };
  if (!readable) return base;

  const twin = start.hostname.startsWith("www.") ? start.hostname.slice(4) : start.hostname.split(".").length === 2 ? `www.${start.hostname}` : null;
  const [robots, llms, plain, other, missing] = await Promise.all([
    safeFetch(`${origin}/robots.txt`),
    safeFetch(`${origin}/llms.txt`),
    origin.startsWith("https:") ? safeFetch(`http://${start.hostname}/`, { timeoutMs: 8000 }) : null,
    twin ? safeFetch(`https://${twin}/`, { timeoutMs: 8000 }) : null,
    safeFetch(`${origin}/page-that-does-not-exist-${Date.now().toString(36)}`, { timeoutMs: 8000 }),
  ]);
  const wall = (f: Fetched) => isBotWall(f.status, f.body);
  const robotsTxt = isText(robots) ? robots.body.replace(/^\uFEFF/, "").slice(0, 100_000) : null;
  const declared = /^\s*sitemap\s*:\s*(\S+)/im.exec(robotsTxt || "")?.[1];
  let sitemapUrl = `${origin}/sitemap.xml`;
  try {
    if (declared) sitemapUrl = parsePublicUrl(new URL(declared, origin).toString()).toString();
  } catch {
    // An unusable address in robots.txt: the usual place is tried instead.
  }
  let sitemapUrls = await readSitemap(sitemapUrl, host);
  if (!sitemapUrls && !declared) {
    const second = await readSitemap(`${origin}/sitemap_index.xml`, host);
    if (second) (sitemapUrls = second), (sitemapUrl = `${origin}/sitemap_index.xml`);
  }

  // Pages: the start page, then links found on the way, then the sitemap.
  const key = (u: string) => u.replace(/\/+$/, "").replace(/^https?:\/\/(www\.)?/, "");
  const seen = new Set<string>([key(start.toString())]);
  const queue: string[] = [];
  const add = (u: string) => {
    try {
      const x = new URL(u);
      x.hash = "";
      if (cleanHost(x.hostname) !== host || !/^https?:$/.test(x.protocol) || x.search || SKIP_FILE.test(x.pathname)) return;
      if (/\/(wp-admin|wp-login|cart|checkout|login|logout|admin)(\/|\.|$)/i.test(x.pathname) || !isAllowed(robotsTxt, "WebSEOSolutionsAudit", x.pathname)) return;
      const k = key(x.toString());
      if (!seen.has(k)) seen.add(k), queue.push(x.toString());
    } catch {
      // not an address
    }
  };
  const first = pageInfo(home);
  const pages = [first];
  const found: HtmlError[] = [];
  let htmlChecked = 0;
  const check = async (info: PageInfo, html: string) => {
    if (html.length > 1_500_000) return;
    const errors = await htmlErrors(info.url, html);
    info.htmlErrors = errors.length;
    htmlChecked++;
    // Enough to repair a page. On large sites the same mistakes come back on every page.
    if (found.length < 4000) found.push(...errors.slice(0, limits.pages > 50 ? 30 : 100));
  };
  await check(first, home.body);
  const badPages: SiteFacts["badPages"] = [];
  first.links.forEach((l) => add(l.href));
  (sitemapUrls || []).slice(0, 2000).forEach(add);
  const crawlUntil = startedAt + limits.crawlMs;
  let walls = 0;
  let taken = 0;
  let reading = 0;
  let quietUntil = 0;
  let gap = 0;
  let givenUp = 0;
  const again = new Map<string, number>();
  await Promise.all(
    Array.from({ length: limits.workers }, async () => {
      while (pages.length < limits.pages && taken < limits.pages * 4 && Date.now() < crawlUntil && walls < limits.walls) {
        if (Date.now() < quietUntil) {
          await new Promise((r) => setTimeout(r, 250));
          continue;
        }
        if (taken >= queue.length) {
          // Another worker may still find links on the page it is reading.
          if (!reading) break;
          await new Promise((r) => setTimeout(r, 100));
          continue;
        }
        reading++;
        const address = queue[taken++];
        // Once the site has asked for a slower pace, all workers share one request per gap.
        if (gap) {
          const turn = Math.max(Date.now(), quietUntil) + gap;
          quietUntil = turn;
        }
        const f = await safeFetch(address).finally(() => reading--);
        if (wall(f) || f.status === 429) {
          walls++;
          const tries = (again.get(address) || 0) + 1;
          again.set(address, tries);
          if (tries < 3) queue.push(address);
          else givenUp++;
          gap = Math.min(3000, gap ? gap * 2 : 800);
          quietUntil = Date.now() + (limits.pages > 50 ? 8000 : 2500);
        } else if (f.status !== null && f.status < 400 && isHtml(f)) {
          const k = key(f.url);
          if (cleanHost(new URL(f.url).hostname) !== host || pages.some((p) => key(p.url) === k) || pages.length >= limits.pages) continue;
          const info = pageInfo(f);
          pages.push(info);
          info.links.forEach((l) => add(l.href));
          gap = gap > 150 ? gap * 0.8 : 0;
          onProgress?.({ read: pages.length, of: Math.min(limits.pages, Math.max(seen.size, pages.length)), step: "pages" });
          await check(info, f.body);
        } else if (f.status === 404 || f.status === 410 || (f.status !== null && f.status >= 500)) badPages.push({ url: f.url, status: f.status });
      }
    }),
  );

  // Clicks from the start page, along the links of the pages that were read.
  const byKey = new Map(pages.map((p) => [key(p.url), p]));
  first.depth = 0;
  for (let level = [first]; level.length; ) {
    const next: PageInfo[] = [];
    for (const p of level)
      for (const l of p.links) {
        const to = byKey.get(key(l.href.replace(/[?#].*$/, "")));
        if (to && to.depth === null) (to.depth = p.depth! + 1), next.push(to);
      }
    level = next;
  }
  const complete = taken >= queue.length && givenUp === 0 && walls < limits.walls && pages.length < limits.pages;

  // Addresses: pages that were read, other links to this site and the sitemap.
  const titles = new Map(pages.map((p) => [p.url, p.facts.title]));
  const addresses = new Set<string>(pages.map((p) => p.url));
  for (const u of [...pages.flatMap((p) => p.links.map((l) => l.href)), ...(sitemapUrls || [])]) {
    if (addresses.size >= 1500) break;
    try {
      const x = new URL(u);
      if (cleanHost(x.hostname) !== host || SKIP_FILE.test(x.pathname) || /\/(wp-|cdn-cgi|cart|checkout|login|admin)/i.test(x.pathname)) continue;
      if (x.search && !/[?&](p|page_id|id|cat|post|article|product_id|itemid)=/i.test(x.search)) continue;
      addresses.add(u.replace(/#.*$/, ""));
    } catch {
      // not an address
    }
  }

  // Links: each address once, internal ones first. Pages that were read are known to work.
  const known = new Set(pages.map((p) => key(p.url)));
  const bySource = new Map<string, { source: string; anchor: string; count: number }>();
  for (const p of pages) for (const l of p.links) if (!bySource.has(l.href)) bySource.set(l.href, { source: p.url, anchor: l.anchor, count: 1 });
  const candidates = [...bySource.keys()].filter((h) => !known.has(key(h)));
  const internal = (h: string) => cleanHost(new URL(h).hostname) === host;
  const targets = [...candidates.filter(internal), ...candidates.filter((h) => !internal(h))].slice(0, limits.links);
  onProgress?.({ read: pages.length, of: pages.length, step: "links" });
  const brokenLinks: BrokenLinkItem[] = [];
  const unclear = new Set([202, 401, 403, 405, 406, 429, 503, 999]);
  let redirectedLinks = 0;
  let linksChecked = 0;
  await eachLimited(targets, 8, startedAt + limits.linksMs, async (href) => {
    let f = await safeFetch(href, { method: "HEAD", timeoutMs: 6000 });
    if (f.status === null || f.status >= 400) f = await safeFetch(href, { timeoutMs: 8000 });
    linksChecked++;
    if (internal(href) && f.hops > 0 && f.status !== null && f.status < 400) redirectedLinks++;
    if (f.status !== null && (f.status < 400 || unclear.has(f.status))) return;
    if (f.status === null && !internal(href) && walls) return;
    const from = bySource.get(href)!;
    brokenLinks.push({ sourceUrl: from.source, targetUrl: href, statusCode: f.status, anchorText: from.anchor, isExternal: !internal(href), error: f.status === null ? "No answer" : undefined });
  });

  onProgress?.({ read: pages.length, of: pages.length, step: "files" });
  return {
    ...base,
    pages,
    pagesFound: Math.max(seen.size, pages.length),
    badPages,
    robotsTxt,
    sitemapUrl,
    sitemapUrls,
    llmsTxt: isText(llms),
    aiBots: checkAiBots(robotsTxt, start.pathname),
    googlebotAllowed: isAllowed(robotsTxt, "Googlebot", start.pathname),
    httpRedirects: plain && plain.status !== null && !wall(plain) ? plain.url.startsWith("https:") : null,
    wwwUnified: other && other.status !== null && !wall(other) ? new URL(other.url).hostname === start.hostname : null,
    missingPageStatus: wall(missing) ? null : missing.status,
    linksChecked: linksChecked + pages.length,
    brokenLinks,
    redirectedLinks,
    complete,
    permalinks: permalinkIssues([...addresses].map((url) => ({ url, title: titles.get(url) ?? null })), addresses, first.facts.siteName),
    htmlErrors: found,
    htmlChecked,
    ...siteIdentity(home.body),
  };
}

export { InvalidUrlError };
