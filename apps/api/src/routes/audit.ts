import type { FastifyInstance } from "fastify";
import { BOT_WALL_MESSAGE } from "../services/botWall.js";
import { runSiteAudit, type SiteAuditReport } from "../services/auditChecks.js";
import { buildFixPackFiles, fixPackBlocker, pageIssues, readableReport } from "../services/fixPack.js";

/** Leaves out the llms.txt draft and robots.txt text, which belong to the paid pack. */
function publicReport({ llms, robotsTxt, internalLinks, ...rest }: SiteAuditReport) {
  const { generatedLlmsTxt, ...llmsStatus } = llms;
  return { ...rest, llms: llmsStatus };
}

export async function auditRoutes(app: FastifyInstance) {
  app.post("/audit/quick", async (request, reply) => {
    const body = request.body as { url?: string; maxLinks?: number } | undefined;
    if (!body?.url) {
      return reply.code(400).send({ error: "url is required" });
    }
    const maxLinks = Math.min(Math.max(body.maxLinks ?? 25, 1), 100);
    const report = await runSiteAudit(body.url, maxLinks);
    return reply.send(publicReport(report));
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
  if (report.blocked) return reply.code(502).send({ error: "SITE_UNAVAILABLE", message: `${BOT_WALL_MESSAGE}, so the links could not be checked. Try again in a few minutes.` });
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

  // Free preview: what the paid pack will contain, never the files themselves.
  app.post("/audit/fix-pack", async (request, reply) => {
    const body = request.body as { url?: string } | undefined;
    if (!body?.url) {
      return reply.code(400).send({ error: "url is required" });
    }
    const report = readableReport(await runSiteAudit(body.url, 50));
    const blocker = fixPackBlocker(report);
    return {
      targetUrl: report.targetUrl,
      ready: blocker === null,
      reason: blocker,
      files: blocker ? [] : Object.keys(buildFixPackFiles(report)),
      issueCount: pageIssues(report).length,
      report: publicReport(report),
    };
  });
}
