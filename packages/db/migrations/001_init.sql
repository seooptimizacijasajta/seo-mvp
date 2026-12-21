CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE TYPE crawl_status AS ENUM ('queued', 'running', 'done', 'failed');
CREATE TYPE issue_severity AS ENUM ('critical', 'warning', 'info');
CREATE TYPE issue_status AS ENUM ('open', 'fixed', 'ignored');
CREATE TYPE issue_code AS ENUM (
  'BROKEN_PAGE_STATUS', 'BROKEN_INTERNAL_LINK', 'REDIRECT_CHAIN',
  'INDEXING_CONFLICT', 'CANONICAL_ISSUE', 'TITLE_ISSUE',
  'META_DESCRIPTION_ISSUE', 'H1_ISSUE', 'MISSING_IMAGE_ALT',
  'ORPHAN_PAGE', 'ROBOTS_SITEMAP_ISSUE'
);
CREATE TABLE domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  root_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT domains_root_url_not_empty CHECK (length(trim(root_url)) > 0),
  CONSTRAINT domains_user_root_unique UNIQUE (user_id, root_url)
);
CREATE INDEX idx_domains_user_id ON domains (user_id);
CREATE TABLE crawl_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_id UUID NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
  status crawl_status NOT NULL DEFAULT 'queued',
  pages_scanned INTEGER NOT NULL DEFAULT 0,
  max_pages INTEGER NOT NULL DEFAULT 500,
  robots_txt_present BOOLEAN,
  robots_txt_valid BOOLEAN,
  sitemap_present BOOLEAN,
  sitemap_valid BOOLEAN,
  sitemap_url_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_crawl_runs_domain_created ON crawl_runs (domain_id, created_at DESC);
CREATE TABLE pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crawl_run_id UUID NOT NULL REFERENCES crawl_runs(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  redirect_chain_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  canonical TEXT,
  robots_meta TEXT,
  blocked_by_robots_txt BOOLEAN NOT NULL DEFAULT FALSE,
  in_sitemap BOOLEAN NOT NULL DEFAULT FALSE,
  title TEXT,
  meta_description TEXT,
  h1_count INTEGER NOT NULL DEFAULT 0,
  missing_alt_count INTEGER NOT NULL DEFAULT 0,
  in_links_count INTEGER NOT NULL DEFAULT 0,
  outgoing_links_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  crawled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT pages_run_url_unique UNIQUE (crawl_run_id, url)
);
CREATE INDEX idx_pages_crawl_run_id ON pages (crawl_run_id);
CREATE TABLE issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crawl_run_id UUID NOT NULL REFERENCES crawl_runs(id) ON DELETE CASCADE,
  page_id UUID REFERENCES pages(id) ON DELETE CASCADE,
  code issue_code NOT NULL,
  severity issue_severity NOT NULL,
  url TEXT NOT NULL,
  evidence_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  fix_suggestion TEXT NOT NULL,
  status issue_status NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_issues_run_severity_status ON issues (crawl_run_id, severity, status);
