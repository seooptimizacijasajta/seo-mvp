import { Pool } from 'pg';

export const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ??
    'postgresql://seo_user:seo_password@localhost:5432/seo_mvp',
});
