import type { SiteAuditReport } from "./auditChecks.js";
import { BOT_WALL_MESSAGE } from "./botWall.js";
import { buildLocalBusiness, buildLocalPlan } from "./localSeo.js";

const csvCell = (v: unknown) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // anchor text comes from the audited site: no spreadsheet formulas
  return `"${s.replace(/"/g, '""')}"`;
};
const xml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** Reason why a useful pack cannot be made, or null when it can. Checked before checkout opens. */
export function fixPackBlocker(report: SiteAuditReport): string | null {
  const s = report.statusCode;
  if (s === null) return "The website did not respond, so a Fix Pack cannot be created for it.";
  if (report.blocked) return `${BOT_WALL_MESSAGE}, so a Fix Pack cannot be created for it right now. Try again in a few minutes.`;
  if (s === 401 || s === 403 || s === 429)
    return `The website blocks automated checks (HTTP ${s}), so a Fix Pack cannot be created for it.`;
  if (s >= 400) return `The page returned HTTP ${s}. Check the address and try again.`;
  const p = report.page;
  if (report.internalLinks.length === 0 && (!p.title || (!p.description && p.h1Count === 0 && p.imagesTotal === 0)))
    return "No readable HTML was found on this page, so a Fix Pack cannot be created for it.";
  return null;
}

export function pageIssues(report: SiteAuditReport): string[] {
  const p = report.page;
  const out: string[] = [];
  if (!p.title) out.push("Add a <title>. The page has none.");
  else if (p.title.length > 60) out.push(`Shorten the title: ${p.title.length} characters, aim for about 60 or fewer.`);
  else if (p.title.length < 20) out.push(`Make the title more descriptive: it is only ${p.title.length} characters.`);
  if (!p.description) out.push("Add a meta description. The page has none.");
  else if (p.description.length > 160)
    out.push(`Shorten the meta description: ${p.description.length} characters, aim for about 160 or fewer.`);
  if (p.h1Count === 0) out.push("Add one H1 heading. The page has none.");
  if (p.h1Count > 1) out.push(`Review the headings: the page has ${p.h1Count} H1 headings.`);
  if (!p.canonical) out.push("Add a canonical link.");
  if (!p.lang) out.push("Set the lang attribute on the <html> element.");
  if (!p.hasViewport) out.push("Add a viewport meta tag for mobile devices.");
  if (p.imagesMissingAlt > 0) out.push(`Add alt attributes to ${p.imagesMissingAlt} of ${p.imagesTotal} images.`);
  if (!p.hasJsonLd) out.push("Add structured data. A starting point is in schema-ld.json.");
  if (!report.robotsTxt) out.push("Publish robots.txt. A ready file is included.");
  if (!report.sitemapFound) out.push("Publish a sitemap. A draft is in sitemap.xml.");
  const blockedSearch = report.aiBots.filter((b) => b.use === "search" && !b.allowed);
  if (blockedSearch.length)
    out.push(`Review robots.txt: it blocks ${blockedSearch.map((b) => `${b.bot} (${b.product})`).join(", ")}. Allow them if you want to appear in those tools.`);
  if (!report.llms.llmsTxtExists) out.push("Optional: publish llms.txt. A draft is included.");
  if ((report.ttfbMs ?? 0) > 600) out.push(`Improve server response time: ${report.ttfbMs} ms in this check, aim for under 600 ms.`);
  if (report.brokenLinks.length) out.push(`Fix ${report.brokenLinks.length} broken link(s) listed in broken-links-report.csv.`);
  return out;
}

export function buildFixPackFiles(report: SiteAuditReport): Record<string, string> {
  const origin = new URL(report.targetUrl).origin;
  const p = report.page;
  const pages = Array.from(new Set([`${origin}/`, ...report.internalLinks]));

  const robots = report.robotsTxt
    ? /^\s*sitemap\s*:/im.test(report.robotsTxt)
      ? report.robotsTxt
      : `${report.robotsTxt.trimEnd()}\n\nSitemap: ${origin}/sitemap.xml\n`
    : `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        url: `${origin}/`,
        name: p.siteName || p.title || new URL(origin).hostname,
        ...(p.lang ? { inLanguage: p.lang } : {}),
      },
      {
        "@type": "WebPage",
        "@id": `${report.targetUrl}#webpage`,
        url: report.targetUrl,
        ...(p.title ? { name: p.title } : {}),
        ...(p.description ? { description: p.description } : {}),
        isPartOf: { "@id": `${origin}/#website` },
      },
    ],
  };

  const issues = pageIssues(report);
  const plan = [
    `# SEO action plan for ${report.targetUrl}`,
    "",
    `Checked: ${report.checkedAt}`,
    `Scope: this one page and ${report.linksChecked} link(s) found on it.`,
    "",
    "## Findings",
    `- HTTP status: ${report.statusCode}`,
    `- Response time: ${report.ttfbMs} ms`,
    `- Title: ${p.title || "missing"}`,
    `- Meta description: ${p.description || "missing"}`,
    `- H1 headings: ${p.h1Count}`,
    `- Broken links: ${report.brokenLinks.length}`,
    "",
    "## Access for AI tools",
    report.robotsTxt ? "What robots.txt says for this page:" : "The site has no readable robots.txt, so nothing is blocked there:",
    ...report.aiBots.map((b) => `- ${b.bot}, ${b.product}: ${b.allowed ? "allowed" : "blocked"}`),
    "",
    "Blocking the training bots is your choice. Google-Extended does not affect Google Search. A firewall can block a bot even when robots.txt allows it, and being allowed does not mean that a tool will mention you.",
    "",
    "## What to do",
    ...(issues.length ? issues.map((x, i) => `${i + 1}. ${x}`) : ["No problems were found in the checks above."]),
    "",
  ].join("\n");

  const readme = [
    `SEO Fix Pack for ${origin}`,
    "",
    "Start with action-plan.md.",
    "",
    "robots.txt: " + (report.robotsTxt ? "your current file, with a sitemap line added if it was missing." : "a new file. Your site had none."),
    report.sitemapFound
      ? "sitemap.xml: your site already has a sitemap. Keep it. This draft only lists pages linked from the checked page."
      : "sitemap.xml: a draft with pages linked from the checked page. Add the missing pages before you publish it.",
    "llms.txt and ai.txt: optional files for AI tools. Support differs between tools, and Google does not require them." +
      (report.llms.llmsTxtExists ? " Your site already has an llms.txt. Compare before you replace it." : ""),
    "schema-ld.json: paste into a <script type=\"application/ld+json\"> tag after you check the values." +
      (p.hasJsonLd ? " Your page already has structured data, so add only what is missing." : ""),
    "local-seo.md and local-business.json: for businesses with an address or a service area. Replace the values marked REPLACE THIS before you publish the JSON file.",
    "broken-links-report.csv: links that returned an error.",
    "",
    "Back up your site before you replace any file.",
    "",
  ].join("\n");

  return {
    "README.txt": readme,
    "action-plan.md": plan,
    "robots.txt": robots,
    "sitemap.xml": [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...pages.map((u) => `  <url><loc>${xml(u)}</loc></url>`),
      "</urlset>",
      "",
    ].join("\n"),
    "llms.txt": report.llms.generatedLlmsTxt + "\n",
    "ai.txt": `User-Agent: *\nAllow: /\nSitemap: ${report.sitemapUrl}\nLLMs-Txt: ${origin}/llms.txt\n`,
    "schema-ld.json": JSON.stringify(schema, null, 2).replace(/</g, "\\u003c") + "\n",
    "local-seo.md": buildLocalPlan(report.targetUrl, p.title, report.local),
    "local-business.json": JSON.stringify(buildLocalBusiness(origin, p.siteName || p.title || new URL(origin).hostname, report.local), null, 2).replace(/</g, "\\u003c") + "\n",
    "broken-links-report.csv": [
      "source_url,target_url,status_code,is_external,anchor_text,error",
      ...report.brokenLinks.map((b) =>
        [b.sourceUrl, b.targetUrl, b.statusCode ?? "", b.isExternal, b.anchorText, b.error ?? ""].map(csvCell).join(",")
      ),
      "",
    ].join("\n"),
  };
}

const lastGood = new Map<string, { report: SiteAuditReport; at: number }>();
const KEEP_MS = 24 * 60 * 60 * 1000;

/**
 * Remembers readable results, and returns the last one when the site shows a protection page.
 * Lives in memory only, so it helps right after checkout but is not guaranteed later.
 */
export function readableReport(report: SiteAuditReport, now = Date.now()): SiteAuditReport {
  if (fixPackBlocker(report) === null) {
    lastGood.delete(report.targetUrl);
    lastGood.set(report.targetUrl, { report, at: now });
    if (lastGood.size > 200) lastGood.delete(lastGood.keys().next().value!);
    return report;
  }
  const saved = lastGood.get(report.targetUrl);
  return saved && now - saved.at < KEEP_MS ? saved.report : report;
}
