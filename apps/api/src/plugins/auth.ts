import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import fastifyJwt from '@fastify/jwt';
import { z } from 'zod';
import { pool } from '../db';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; email: string };
    user: { sub: string; email: string };
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

const devLoginSchema = z.object({
  email: z.string().email(),
});

async function authPlugin(app: FastifyInstance) {
  await app.register(fastifyJwt, {
    secret: process.env.JWT_SECRET ?? 'dev-secret-promijeni-u-produkciji',
  });

  app.decorate(
    'authenticate',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        await request.jwtVerify();
      } catch {
        return reply.status(401).send({ error: 'UNAUTHORIZED' });
      }
    }
  );

  app.post('/auth/dev-login', async (request, reply) => {
    const parsed = devLoginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'INVALID_EMAIL' });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const userRes = await pool.query<{
      id: string;
      email: string;
      plan_tier: string;
    }>(
      'INSERT INTO users (email) VALUES () ON CONFLICT (email) DO UPDATE SET updated_at = NOW() RETURNING id, email, plan_tier',
      [email]
    );
    const user = userRes.rows[0];
    const token = app.jwt.sign(
      { sub: user.id, email: user.email },
      { expiresIn: '7d' }
    );

    return reply.send({
      token,
      user: { id: user.id, email: user.email, planTier: user.plan_tier },
    });
  });
}

export default fp(authPlugin, { name: 'auth-plugin' });
