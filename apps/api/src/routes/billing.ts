export async function registerBillingRoutes(fastify: any) {
  fastify.get("/config", async (_req: any, reply: any) => {
    const clientToken = process.env.PADDLE_CLIENT_TOKEN || "";
    const priceId = process.env.PADDLE_PRICE_FIX_PACK || "";
    const environment = process.env.PADDLE_ENV === "production" ? "production" : "sandbox";

    if (!clientToken || !priceId) {
      return reply.code(503).send({
        error: "PADDLE_NOT_CONFIGURED",
        message: "Dodaj PADDLE_CLIENT_TOKEN i PADDLE_PRICE_FIX_PACK u Vercel env varijable.",
      });
    }

    return { provider: "paddle", environment, clientToken, priceId };
  });

  fastify.post("/webhook", async (req: any, reply: any) => {
    const eventType = req.body?.event_type || "unknown";
    fastify.log.info({ eventType }, "Paddle webhook primljen");

    if (eventType === "transaction.completed") {
      // Ovde kasnije upisuješ status u Supabase/PostgreSQL
    }

    return reply.code(200).send({ received: true });
  });
}

export default registerBillingRoutes;
