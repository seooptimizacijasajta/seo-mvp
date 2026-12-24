import { registerBacklinksRoute } from "./routes/backlinks.js";
import { registerOnpageLocalRoute } from "./routes/onpageLocal.js";
import { auditRoutes } from "./routes/audit.js";
import Fastify from 'fastify';
import cors from '@fastify/cors';
import authPlugin from './plugins/auth';
import { pool } from './db';
import { registerCrawlRoutes } from './routes/crawls';
import { registerIssueRoutes } from './routes/issues';
import { registerBillingRoutes } from './routes/billing';

async function bootstrap() {
  const app = Fastify({ logger: true });
  await app.register(cors, { origin: process.env.WEB_APP_URL ?? 'http://localhost:3000', credentials: true });
  await app.register(authPlugin);
  app.get('/health', async () => ({ status: 'ok', db: (await pool.query('SELECT 1 AS ok')).rows[0].ok === 1 }));
  await app.register(registerBillingRoutes);
  await app.register(registerCrawlRoutes);
  await app.register(registerIssueRoutes);
  await app.register(auditRoutes);
  const port = Number(process.env.PORT ?? 3001);
  const host = process.env.HOST ?? '0.0.0.0';
  await registerBacklinksRoute(app);
  await registerOnpageLocalRoute(app);
  await app.listen({ port, host });
  app.log.info('API listening on http://' + host + ':' + port);
}
bootstrap().catch((err) => { console.error(err); process.exit(1); });






