import type { FastifyInstance } from "fastify";
import { runSiteAudit } from "../services/auditChecks.js";

export async function auditRoutes(app: FastifyInstance) {
  app.post("/audit/quick", async (request, reply) => {
    const body = request.body as { url?: string; maxLinks?: number } | undefined;
    if (!body?.url) {
      return reply.code(400).send({ error: "url is required" });
    }
    const maxLinks = Math.min(Math.max(body.maxLinks ?? 25, 1), 100);
    const report = await runSiteAudit(body.url, maxLinks);
    return reply.send(report);
  });

  app.get("/audit/broken-links.csv", async (request, reply) => {
  const q = (request.query as { url?: string; maxLinks?: string }) || {};
  const targetUrl = String(q.url || "").trim();
  if (!targetUrl) {
    return reply.code(400).send({ error: "url is required" });
  }
  const parsedMax = Number(q.maxLinks);
  const maxLinks = Number.isFinite(parsedMax) ? Math.min(Math.max(parsedMax, 1), 100) : 25;
  const report = await runSiteAudit(targetUrl, maxLinks);
  const csvEscape = (v: unknown) => {
    const str = String(v ?? "");
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const rows = [
    "source_url,target_url,status_code,is_external,anchor_text,error",
    ...report.brokenLinks.map((b: any) =>
      [
        b.sourceUrl,
        b.targetUrl,
        b.statusCode ?? "",
        b.isExternal,
        b.anchorText ?? "",
        b.error ?? ""
      ].map(csvEscape).join(",")
    )
  ];
  return reply
    .header("Content-Type", "text/csv; charset=utf-8")
    .header("Content-Disposition", 'attachment; filename="broken-links-report.csv"')
    .send(rows.join("\n"));
});

app.post("/audit/broken-links.csv", async (request, reply) => {
    const body = request.body as { url?: string; maxLinks?: number } | undefined;
    if (!body?.url) {
      return reply.code(400).send({ error: "url is required" });
    }
    const report = await runSiteAudit(body.url, body.maxLinks ?? 25);
    const rows = [
      "source_url,target_url,status_code,is_external,anchor_text,error",
      ...report.brokenLinks.map((b) =>
        [
          b.sourceUrl,
          b.targetUrl,
          b.statusCode ?? "",
          b.isExternal,
          (b.anchorText || "").replace(/"/g, '""'),
          (b.error || "").replace(/"/g, '""')
        ]
          .map((v) => `"${String(v)}"`)
          .join(",")
      )
    ];
    reply
      .header("Content-Type", "text/csv; charset=utf-8")
      .header("Content-Disposition", 'attachment; filename="broken-links-report.csv"')
      .send(rows.join("\n"));
  });

    app.post("/audit/fix-pack", async (request, reply) => {
    const body = request.body as { url?: string; maxLinks?: number } | undefined;
    if (!body?.url) {
      return reply.code(400).send({ error: "url is required" });
    }

    const { runSiteAudit } = await import("../services/auditChecks.js");
    const report = await runSiteAudit(body.url, body.maxLinks ?? 25);
    const host = new URL(report.targetUrl).hostname;

    const csvRows = [
      "source_url,target_url,status_code,is_external,anchor_text,error",
      ...report.brokenLinks.map((b: any) =>
        [
          b.sourceUrl,
          b.targetUrl,
          b.statusCode ?? "",
          b.isExternal,
          (b.anchorText || "").replace(/,/g, " "),
          (b.error || "").replace(/,/g, " "),
        ]
          .map((v) => `"${String(v)}"`)
          .join(",")
      ),
    ].join("\n");

    const schemaLd = JSON.stringify(
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: host,
        url: report.targetUrl,
      },
      null,
      2
    );

    const llmsTxt =
      report.llms?.generatedLlmsTxt ||
      `# ${host}\n> Technical SEO & AI readiness summary for ${report.targetUrl}\n\n- Home: ${report.targetUrl}\n`;

    const aiTxt = [
      `# ai.txt (optional convention — robots.txt remains the primary standard)`,
      `User-Agent: *`,
      `Allow: /`,
      `Sitemap: ${report.targetUrl.replace(/\/+$/, "")}/sitemap.xml`,
      `LLMs-Txt: ${report.targetUrl.replace(/\/+$/, "")}/llms.txt`,
    ].join("\n");

    const multiLlmsHub = [
      `# Multi-llms.txt Hub for ${host}`,
      `> Use this structure for larger, multi-section, or multilingual sites.`,
      ``,
      `- Root index: /llms.txt`,
      `- Blog / Guides: /blog/llms.txt`,
      `- Services / Docs: /services/llms.txt`,
      `- Languages (example): /en/llms.txt, /sr/llms.txt`,
    ].join("\n");

    const actionPlan = [
      `# Fix Pack Plan for ${report.targetUrl}`,
      `- TTFB: ${report.ttfbMs} ms (HTTP ${report.statusCode})`,
      `- Broken links: ${report.brokenLinks.length}`,
      `- llms.txt exists: ${report.llms.llmsTxtExists}`,
      ...report.upsells.map(
        (u: any) => `- [${u.severity}] ${u.title}: ${u.offer}`
      ),
    ].join("\n");

    return reply.send({
      targetUrl: report.targetUrl,
      files: {
        "llms.txt": llmsTxt,
        "ai.txt": aiTxt,
        "multi-llms-hub.txt": multiLlmsHub,
        "schema-ld.json": schemaLd,
        "broken-links-report.csv": csvRows,
        "action-plan.md": actionPlan,
      },
    });
  });
}


