import { PassThrough } from "node:stream";
import type { FastifyInstance } from "fastify";
import { buildFixPackFiles, fixPackBlocker } from "../services/fixPack.js";
import { buildWpPlugin } from "../services/wpPlugin.js";
import { buildReport } from "../services/siteChecks.js";
import { getSite, progressOf, RECHECK_MS } from "../services/siteStore.js";
import { limitPaid } from "../services/rateLimit.js";
import { isValidPaddleSignature, PaymentError, verifyFixPackPurchase } from "../services/paddle.js";

export async function registerBillingRoutes(fastify: FastifyInstance) {
  // The webhook signature covers the exact bytes received, so keep the raw body. Applies to /billing only.
  fastify.removeContentTypeParser("application/json");
  fastify.addContentTypeParser("application/json", { parseAs: "string" }, (req, body, done) => {
    (req as any).rawBody = body;
    try {
      done(null, body ? JSON.parse(body as string) : {});
    } catch {
      done(Object.assign(new Error("Invalid JSON"), { statusCode: 400 }), undefined);
    }
  });

  fastify.get("/config", async (_req, reply) => {
    const clientToken = process.env.PADDLE_CLIENT_TOKEN || "";
    const priceId = process.env.PADDLE_PRICE_FIX_PACK || "";
    const environment = process.env.PADDLE_ENV === "production" ? "production" : "sandbox";
    // Without the API key a paid pack could not be delivered, so do not sell one.
    if (!clientToken || !priceId || !process.env.PADDLE_API_KEY) {
      return reply.code(503).send({ error: "PADDLE_NOT_CONFIGURED", message: "Checkout is not configured yet." });
    }
    return { provider: "paddle", environment, clientToken, priceId };
  });

  fastify.post("/fix-pack", { onRequest: limitPaid }, async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    try {
      const { auditUrl } = await verifyFixPackPurchase((req.body as any)?.transactionId);
      const make = async () => {
        const site = await getSite(auditUrl, Date.now(), (req.body as any)?.recheck === true ? RECHECK_MS : undefined, true);
        const blocker = fixPackBlocker(site);
        if (blocker) return { error: "SITE_UNAVAILABLE", message: `${blocker} Your payment is safe: use the same transaction ID to try again.` };
        const report = buildReport(site);
        return { targetUrl: site.start, files: buildFixPackFiles(site, report), wpPlugin: buildWpPlugin(site, report), report };
      };
      if ((req.body as any)?.stream !== true) {
        const result = await make();
        return "error" in result ? reply.code(502).send(result) : result;
      }
      // One JSON object per line: how far the check is, then the result. Some browsers give up
      // on a request that stays silent for a minute, and a large site takes longer than that.
      const out = new PassThrough();
      const line = (x: unknown) => void (out.destroyed || out.write(`${JSON.stringify(x)}\n`));
      line({ read: 0, of: 0, step: "pages" });
      const timer = setInterval(() => line(progressOf(auditUrl)), 2000);
      make()
        .then(line, (err) => {
          fastify.log.error(err);
          line({ error: "PACK_FAILED", message: "The files could not be prepared. Your payment is safe: use the same transaction ID to try again." });
        })
        .finally(() => {
          clearInterval(timer);
          out.end();
        });
      return reply.header("Content-Type", "application/x-ndjson; charset=utf-8").header("X-Accel-Buffering", "no").send(out);
    } catch (err) {
      if (err instanceof PaymentError) return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      throw err;
    }
  });

  fastify.post("/webhook", async (req, reply) => {
    const secret = process.env.PADDLE_WEBHOOK_SECRET || "";
    if (!secret) return reply.code(503).send({ error: "WEBHOOK_NOT_CONFIGURED" });
    if (!isValidPaddleSignature(req.headers["paddle-signature"], (req as any).rawBody ?? "", secret))
      return reply.code(401).send({ error: "INVALID_SIGNATURE" });
    const body = req.body as any;
    fastify.log.info({ eventType: body?.event_type, transactionId: body?.data?.id }, "Paddle webhook");
    return { received: true };
  });
}

export default registerBillingRoutes;
