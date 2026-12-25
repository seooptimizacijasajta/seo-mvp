import type { FastifyInstance } from "fastify";
import { BOT_WALL_MESSAGE, isBotWall } from "../services/botWall.js";
import { parsePublicUrl } from "../services/auditChecks.js";

type RiskLevel = "green" | "yellow" | "red";

interface BacklinkItem {
  url: string;
  domain: string;
  anchorText: string;
  rel: string[];
  kind: "internal" | "external";
  status: number | null;
  risk: RiskLevel;
  reasons: string[];
}

const SUSPICIOUS_TLDS = [".tk", ".ml", ".ga", ".cf", ".gq", ".xyz", ".top", ".click", ".loan", ".work"];
const SPAM_KEYWORDS = ["casino", "bet", "porn", "xxx", "viagra", "loan", "crypto-giveaway", "free-spins"];

function scoreLink(targetUrl: string, baseHost: string, rel: string[], status: number | null): { risk: RiskLevel; reasons: string[] } {
  const reasons: string[] = [];
  let points = 0;

  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return { risk: "red", reasons: ["Invalid URL"] };
  }

  const host = parsed.hostname.toLowerCase();
  const isExternal = host !== baseHost && !host.endsWith(`.${baseHost}`);

  if (parsed.protocol !== "https:") {
    points += 2;
    reasons.push("Not HTTPS");
  }
  if (status === null) {
    points += 2;
    reasons.push("No HTTP response / timeout");
  } else if (status >= 400) {
    points += 3;
    reasons.push(`HTTP error ${status}`);
  } else if (status >= 300) {
    points += 1;
    reasons.push(`Redirect ${status}`);
  }

  if (SUSPICIOUS_TLDS.some((tld) => host.endsWith(tld))) {
    points += 3;
    reasons.push("Risky TLD");
  }
  const lowerFull = `${host}${parsed.pathname}${parsed.search}`.toLowerCase();
  if (SPAM_KEYWORDS.some((kw) => lowerFull.includes(kw))) {
    points += 3;
    reasons.push("Spam keyword");
  }
  if (isExternal && rel.includes("sponsored")) {
    points += 1;
    reasons.push("Sponsored link");
  }
  if (isExternal && rel.length === 0) {
    points += 1;
    reasons.push("External link without rel");
  }

  if (points >= 4) return { risk: "red", reasons };
  if (points >= 2) return { risk: "yellow", reasons };
  return { risk: "green", reasons: reasons.length ? reasons : ["Safe / clean link"] };
}

async function checkStatus(url: string): Promise<number | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(url, { method: "HEAD", redirect: "follow", signal: controller.signal });
    return res.status;
  } catch {
    try {
      const res = await fetch(url, { method: "GET", redirect: "follow", signal: controller.signal });
      return res.status;
    } catch {
      return null;
    }
  } finally {
    clearTimeout(timer);
  }
}

export async function registerBacklinksRoute(app: FastifyInstance) {
  app.post("/audit/backlinks", async (req, reply) => {
    const body = (req.body || {}) as { url?: string; maxLinks?: number; checkStatuses?: boolean };
    if (!body.url) {
      return reply.code(400).send({ error: "Missing url" });
    }

    const baseUrl = parsePublicUrl(body.url);

    const limit = Math.min(Math.max(Number(body.maxLinks) || 50, 1), 300);
    const shouldCheck = body.checkStatuses !== false;

    let httpStatus: number | null = null;
    let blockedReason: string | null = null;
    let html = "";

    try {
      const htmlRes = await fetch(baseUrl.toString(), {
        headers: { "User-Agent": "WebSEOSolutionsAudit/1.0 (+https://app.webseosolutions.net/)" },
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
      });
      httpStatus = htmlRes.status;
      if (httpStatus === 403) blockedReason = "Blocked by WAF / Firewall (HTTP 403)";
      else if (httpStatus === 429) blockedReason = "Rate limited by target server (HTTP 429)";
      else if (httpStatus >= 500) blockedReason = `Target server error (HTTP ${httpStatus})`;
      html = await htmlRes.text();
      if (!blockedReason && isBotWall(httpStatus, html)) blockedReason = BOT_WALL_MESSAGE;
      if (blockedReason) html = "";
    } catch (err: any) {
      blockedReason = err?.message || "Failed to fetch target HTML";
    }

    const baseHost = baseUrl.hostname.toLowerCase().replace(/^www\./, "");
    const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    const seen = new Set<string>();
    const rawLinks: Array<{ url: string; anchorText: string; rel: string[] }> = [];

    let match: RegExpExecArray | null;
    while ((match = anchorRegex.exec(html)) !== null && rawLinks.length < limit) {
      const attrs = match[1] || "";
      const hrefMatch = /href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(attrs);
      if (!hrefMatch) continue;
      const rawHref = (hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || "").trim();
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:") || rawHref.startsWith("javascript:")) {
        continue;
      }

      let resolved: string;
      try {
        resolved = new URL(rawHref, baseUrl.toString()).toString();
      } catch {
        continue;
      }

      if (seen.has(resolved)) continue;
      seen.add(resolved);

      const relMatch = /rel\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
      const relStr = relMatch ? (relMatch[1] || relMatch[2] || "") : "";
      const rel = relStr.toLowerCase().split(/\s+/).filter(Boolean);
      const anchorText = match[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);

      rawLinks.push({ url: resolved, anchorText, rel });
    }

    const items: BacklinkItem[] = [];
    const batchSize = 10;
    for (let i = 0; i < rawLinks.length; i += batchSize) {
      const batch = rawLinks.slice(i, i + batchSize);
      const results = await Promise.all(
        batch.map(async (entry) => {
          const parsed = new URL(entry.url);
          const host = parsed.hostname.toLowerCase();
          const cleanBase = baseUrl.hostname.toLowerCase();
          const kind: "internal" | "external" =
            host === cleanBase || host.endsWith(`.${cleanBase}`) ? "internal" : "external";
          const status = shouldCheck ? await checkStatus(entry.url) : null;
          const { risk, reasons } = scoreLink(entry.url, baseHost, entry.rel, status);
          return {
            url: entry.url,
            domain: host,
            anchorText: entry.anchorText,
            rel: entry.rel,
            kind,
            status,
            risk,
            reasons,
          };
        })
      );
      items.push(...results);
    }

    const summary = {
      total: items.length,
      green: items.filter((x) => x.risk === "green").length,
      yellow: items.filter((x) => x.risk === "yellow").length,
      red: items.filter((x) => x.risk === "red").length,
    };

    const escapeCsv = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csvLines = [
      ["URL", "Domain", "Type", "Risk", "Status", "Rel", "Anchor", "Reasons"].map(escapeCsv).join(","),
    ];

    if (items.length === 0) {
      csvLines.push(
        [
          baseUrl.toString(),
          baseHost,
          "status",
          blockedReason ? "BLOCKED" : "NONE",
          httpStatus ?? "",
          "",
          "",
          blockedReason || "No links found in returned HTML",
        ]
          .map(escapeCsv)
          .join(",")
      );
    } else {
      for (const it of items) {
        csvLines.push(
          [
            it.url,
            it.domain,
            it.kind,
            it.risk.toUpperCase(),
            it.status ?? "",
            it.rel.join(" "),
            it.anchorText,
            it.reasons.join(" | "),
          ]
            .map(escapeCsv)
            .join(",")
        );
      }
    }

    return {
      sourceUrl: baseUrl.toString(),
      httpStatus,
      blockedReason,
      summary,
      items,
      csv: csvLines.join("\n"),
    };
  });
}
