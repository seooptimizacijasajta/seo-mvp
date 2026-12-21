import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db';

export async function registerIssueRoutes(app: FastifyInstance) {
  app.patch('/issues/:id', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = z.object({ status: z.enum(['open', 'fixed', 'ignored']) }).safeParse(req.body);
    if (!body.success) return reply.status(400).send({ error: 'INVALID_BODY' });
    const res = await pool.query('UPDATE issues i SET status = $1::issue_status, updated_at = NOW() FROM crawl_runs cr JOIN domains d ON d.id = cr.domain_id WHERE i.id = $2 AND cr.id = i.crawl_run_id AND d.user_id = $3 RETURNING i.id, i.status', [body.data.status, id, req.user.sub]);
    if (!res.rowCount) return reply.status(404).send({ error: 'ISSUE_NOT_FOUND' });
    return reply.send(res.rows[0]);
  });
}
