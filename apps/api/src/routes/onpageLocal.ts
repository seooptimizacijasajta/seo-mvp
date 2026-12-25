import type { FastifyInstance } from "fastify";
import { BOT_WALL_MESSAGE, isBotWall } from "../services/botWall.js";
import { parsePublicUrl } from "../services/auditChecks.js";

async function checkUrlOk(target: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(target, {
      method: "GET",
      redirect: "follow",
      headers: { "User-Agent": "WebSEOSolutionsAudit/1.0 (+https://app.webseosolutions.net/)" },
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function registerOnpageLocalRoute(app: FastifyInstance) {
  app.post("/audit/onpage-local", async (req, reply) => {
    const body = (req.body || {}) as { url?: string };
    if (!body.url) return reply.code(400).send({ error: "Missing url" });

    const baseUrl = parsePublicUrl(body.url);

    const started = Date.now();
    let status: number | null = null;
    let html = "";
    let blockedReason: string | null = null;

    try {
      const res = await fetch(baseUrl.toString(), {
        headers: { "User-Agent": "WebSEOSolutionsAudit/1.0 (+https://app.webseosolutions.net/)" },
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
      });
      status = res.status;
      if (status === 403) blockedReason = "Blocked by WAF / Firewall (HTTP 403)";
      else if (status === 429) blockedReason = "Rate limited by target server (HTTP 429)";
      else if (status >= 500) blockedReason = `Target server error (HTTP ${status})`;
      html = await res.text();
      if (!blockedReason && isBotWall(status, html)) blockedReason = BOT_WALL_MESSAGE;
      if (blockedReason) html = "";
    } catch (err: any) {
      blockedReason = err?.message || "Failed to fetch target HTML";
    }

    const ttfbMs = Date.now() - started;

    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    const title = titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim() : null;

    const descMatch =
      /<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i.exec(html) ||
      /<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i.exec(html);
    const metaDescription = descMatch ? descMatch[1].trim() : null;

    const h1Matches = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)];
    const h1Texts = h1Matches
      .map((m) => m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
      .filter(Boolean);

    const canonMatch = /<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']*)["'][^>]*>/i.exec(html);
    const canonical = canonMatch ? canonMatch[1].trim() : null;

    const imgMatches = [...html.matchAll(/<img\b([^>]*)>/gi)];
    const totalImages = imgMatches.length;
    let missingAltImages = 0;
    for (const m of imgMatches) {
      const attrs = m[1] || "";
      const altMatch = /alt=["']([^"']*)["']/i.exec(attrs);
      if (!altMatch || !altMatch[1].trim()) missingAltImages++;
    }

    const ldMatches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    const schemaTypes = new Set<string>();
    for (const m of ldMatches) {
      try {
        const parsed = JSON.parse(m[1].trim());
        const collectTypes = (node: any) => {
          if (!node) return;
          if (Array.isArray(node)) return node.forEach(collectTypes);
          if (typeof node === "object") {
            if (node["@type"]) {
              const t = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
              t.forEach((x: any) => schemaTypes.add(String(x)));
            }
            if (node["@graph"]) collectTypes(node["@graph"]);
          }
        };
        collectTypes(parsed);
      } catch {
        // ignore invalid JSON-LD snippet
      }
    }

    const telMatches = [...html.matchAll(/href=["']tel:([^"']+)["']/gi)].map((m) => m[1].trim());
    const mailtoMatches = [...html.matchAll(/href=["']mailto:([^"']+)["']/gi)].map((m) => m[1].trim());
    const hasGoogleMapsEmbed = /(google\.com\/maps|maps\.google\.com|goo\.gl\/maps)/i.test(html);

    const origin = baseUrl.origin;
    const [robotsTxtOk, sitemapXmlOk] = await Promise.all([
      checkUrlOk(`${origin}/robots.txt`),
      checkUrlOk(`${origin}/sitemap.xml`),
    ]);

    return {
      url: baseUrl.toString(),
      status,
      ttfbMs,
      blockedReason,
      onPage: {
        title,
        titleLength: title ? title.length : 0,
        metaDescription,
        metaDescriptionLength: metaDescription ? metaDescription.length : 0,
        h1Count: h1Texts.length,
        h1Preview: h1Texts.slice(0, 3),
        canonical,
        totalImages,
        missingAltImages,
      },
      localSeo: {
        hasJsonLd: ldMatches.length > 0,
        schemaTypes: [...schemaTypes],
        telLinks: [...new Set(telMatches)].slice(0, 5),
        mailtoLinks: [...new Set(mailtoMatches)].slice(0, 5),
        hasGoogleMapsEmbed,
        robotsTxtOk,
        sitemapXmlOk,
      },
    };
  });
}
