import type { FastifyReply, FastifyRequest } from "fastify";

const WINDOW_MS = 60 * 60 * 1000;

/**
 * Limits checks per visitor and hour. Counts live in memory, so each server instance has its own.
 * That stops casual overuse. It is not protection against a distributed attack.
 */
function limiter(max: number) {
  const visitors = new Map<string, { count: number; resetAt: number }>();
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (req.method === "OPTIONS") return;
    const now = Date.now();
    if (visitors.size > 5000) for (const [key, v] of visitors) if (v.resetAt <= now) visitors.delete(key);
    // Vercel sets x-real-ip itself. A visitor cannot forge it.
    const ip = String(req.headers["x-real-ip"] || req.ip);
    let v = visitors.get(ip);
    if (!v || v.resetAt <= now) visitors.set(ip, (v = { count: 0, resetAt: now + WINDOW_MS }));
    if (++v.count > max) {
      const minutes = Math.max(1, Math.ceil((v.resetAt - now) / 60000));
      return reply
        .code(429)
        .header("Retry-After", String(minutes * 60))
        .send({ error: "TOO_MANY_CHECKS", message: `Too many checks from your address. Try again in ${minutes} min.` });
    }
  };
}

export const limitChecks = limiter(15);
/** Counted apart, so that free checks never stand between a buyer and the pack. */
export const limitPaid = limiter(30);
