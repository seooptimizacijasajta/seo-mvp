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
import { limitChecks } from './services/rateLimit';

// WEB_APP_URL (optional): extra allowed origins, comma-separated.
const extraOrigins = (process.env.WEB_APP_URL ?? '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const allowedOrigins: (string | RegExp)[] = [
  'http://localhost:3000',
  'https://webseosolutions.net',
  'https://www.webseosolutions.net',
  'https://app.webseosolutions.net',
  // Only this account's "web" project deployments, not every *.vercel.app site.
  /^https:\/\/web-(?:[a-z0-9-]+-)?branislavs-projects-d9481cea\.vercel\.app$/,
  ...extraOrigins,
];

async function bootstrap() {
  const app = Fastify({ logger: true });
  await app.register(cors, { origin: allowedOrigins, credentials: true });
  await app.register(authPlugin);
  app.get('/health', async () => ({ status: 'ok', db: (await pool.query('SELECT 1 AS ok')).rows[0].ok === 1 }));
  await app.register(registerBillingRoutes, { prefix: '/billing' });
  await app.register(registerCrawlRoutes);
  await app.register(registerIssueRoutes);
  const port = Number(process.env.PORT ?? 3001);
  const host = process.env.HOST ?? '0.0.0.0';
  await app.register(async (audits) => {
    audits.addHook('onRequest', limitChecks);
    await audits.register(auditRoutes);
    await registerBacklinksRoute(audits);
    await registerOnpageLocalRoute(audits);
  });
  await app.listen({ port, host });
  app.log.info('API listening on http://' + host + ':' + port);
}
bootstrap().catch((err) => { console.error(err); process.exit(1); });






