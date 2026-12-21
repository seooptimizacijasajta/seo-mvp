import type { FastifyInstance } from 'fastify';

type CrawlItem = {
  id: number;
  url: string;
  status: string;
  createdAt: string;
};

const crawls: CrawlItem[] = [];
let nextId = 1;

export async function registerCrawlRoutes(app: FastifyInstance) {
  app.get('/crawls', async () => {
    return crawls;
  });

  app.post('/crawls', async (req, reply) => {
    const body = req.body as { url?: string } | undefined;
    const url = body?.url?.trim();

    if (!url) {
      return reply.code(400).send({ error: 'URL je obavezan' });
    }

    const item: CrawlItem = {
      id: nextId++,
      url,
      status: 'queued',
      createdAt: new Date().toISOString(),
    };
    crawls.unshift(item);
    return reply.code(201).send(item);
  });
}
