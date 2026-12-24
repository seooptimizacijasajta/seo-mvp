import type { FastifyInstance } from 'fastify';
import Stripe from 'stripe';
import { z } from 'zod';
import { pool } from '../db';

let _stripe: any = null;
function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  if (!_stripe) _stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? '');
  return _stripe;
}

export async function registerBillingRoutes(app: FastifyInstance) {
  app.post('/billing/checkout', { preHandler: [app.authenticate] }, async (req, reply) => {
    const body = z.object({ planTier: z.enum(['starter', 'growth', 'scale']) }).safeParse(req.body);
    if (!body.success) return reply.status(400).send({ error: 'INVALID_BODY' });
    const priceMap = { starter: process.env.STRIPE_PRICE_STARTER, growth: process.env.STRIPE_PRICE_GROWTH, scale: process.env.STRIPE_PRICE_SCALE };
    const priceId = priceMap[body.data.planTier];
    if (!priceId || !process.env.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY.includes('OVDJE')) {
      return reply.status(501).send({ error: 'STRIPE_NOT_CONFIGURED' });
    }
    const u = await pool.query('SELECT id, email, stripe_customer_id FROM users WHERE id = $1', [req.user.sub]);
    if (!u.rowCount) return reply.status(404).send({ error: 'USER_NOT_FOUND' });
    let customerId = u.rows[0].stripe_customer_id;
    if (!customerId) {
      const c = await stripe.customers.create({ email: u.rows[0].email, metadata: { userId: u.rows[0].id } });
      customerId = c.id;
      await pool.query('UPDATE users SET stripe_customer_id = $2, updated_at = NOW() WHERE id = $1', [u.rows[0].id, customerId]);
    }
    const webUrl = process.env.WEB_APP_URL ?? 'http://localhost:3000';
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: webUrl + '/billing/success',
      cancel_url: webUrl + '/billing/cancel',
      metadata: { userId: u.rows[0].id, planTier: body.data.planTier },
    });
    return reply.send({ checkoutUrl: session.url, sessionId: session.id });
  });
}
