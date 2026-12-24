import { URL } from "node:url";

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
        "User-Agent": "SEO-MVP-AuditBot/1.0 (+https://example.com)"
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
      const resolved = new URL(rawHref, baseUrl).toString();
      const anchor = match[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
      links.push({ href: resolved, anchor });
    } catch {
      // Ignoriši nevalidne URL-ove
    }
  }
  return links;
}

function extractTitleAndDescription(html: string) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i);
  return {
    title: titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim() : "Website",
    description: descMatch ? descMatch[1].trim() : "Technical SEO and LLM readiness audited site."
  };
}

export async function runSiteAudit(rawUrl: string, maxLinksToCheck = 25): Promise<SiteAuditReport> {
  const rootUrl = new URL(rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`);
  const origin = rootUrl.origin;
  const targetUrl = rootUrl.toString();

  const home = await fetchWithTimeout(targetUrl, 10000, "GET");
  const html = home.res ? await home.res.text() : "";
  const { title, description } = extractTitleAndDescription(html);

  // 1) Provjera llms.txt i llms-full.txt
  const llmsRes = await fetchWithTimeout(`${origin}/llms.txt`, 6000, "GET");
  const llmsFullRes = await fetchWithTimeout(`${origin}/llms-full.txt`, 6000, "HEAD");

  const extracted = extractLinks(html, targetUrl);
  const uniqueLinks = Array.from(new Map(extracted.map((x) => [x.href, x])).values()).slice(0, maxLinksToCheck);

  // 2) Provjera polomljenih linkova (ograničeno na maxLinksToCheck za brzi MVP)
  const brokenLinks: BrokenLinkItem[] = [];
  for (const link of uniqueLinks) {
    const isExternal = !link.href.startsWith(origin);
    let check = await fetchWithTimeout(link.href, 6000, "HEAD");
    if (!check.res || check.res.status === 405 || check.res.status === 403) {
      check = await fetchWithTimeout(link.href, 7000, "GET");
    }
    const status = check.res ? check.res.status : null;
    if (status === null || status >= 400) {
      brokenLinks.push({
        sourceUrl: targetUrl,
        targetUrl: link.href,
        statusCode: status,
        anchorText: link.anchor,
        isExternal,
        error: check.error
      });
    }
  }

  // 3) Nacrt llms.txt
  const internalLinks = uniqueLinks
    .filter((l) => l.href.startsWith(origin))
    .slice(0, 10)
    .map((l) => `- [${l.anchor || "Page"}](${l.href})`)
    .join("\n");

  const generatedLlmsTxt = [
    `# ${title}`,
    `> ${description}`,
    "",
    "## Key Pages",
    internalLinks || `- [Home](${targetUrl})`,
    "",
    "## Usage Notes",
    "- Prefer canonical URLs and cite verified pages."
  ].join("\n");

  const llms: LlmsAuditResult = {
    llmsTxtExists: Boolean(llmsRes.res && llmsRes.res.ok),
    llmsTxtStatus: llmsRes.res ? llmsRes.res.status : null,
    llmsFullTxtExists: Boolean(llmsFullRes.res && llmsFullRes.res.ok),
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
    checkedAt: new Date().toISOString()
  };
}
