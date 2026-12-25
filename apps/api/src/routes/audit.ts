import type { FastifyInstance } from "fastify";
import { buildFixPackFiles, fixPackBlocker } from "../services/fixPack.js";
import { buildReport, publicReport } from "../services/siteChecks.js";
import { getSite } from "../services/siteStore.js";

export async function auditRoutes(app: FastifyInstance) {
  // The free report. It names every result and explains the main problems, but never includes the files.
  app.post("/audit/site", async (request, reply) => {
    const url = (request.body as { url?: unknown } | undefined)?.url;
    if (typeof url !== "string" || !url.trim()) return reply.code(400).send({ error: "MISSING_URL", message: "Enter a website address." });
    const site = await getSite(url);
    const blocker = fixPackBlocker(site);
    if (blocker) return reply.code(422).send({ error: "SITE_NOT_READABLE", message: blocker });
    const report = buildReport(site);
    return { report: publicReport(report), files: ["seo-report.pdf", ...Object.keys(buildFixPackFiles(site, report))] };
  });
}
