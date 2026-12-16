-- KADS Digital Analytics & SEO Management Platform
-- PostgreSQL / Supabase Production Schema with Indexes & Row Level Security (RLS)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users (Agency Admins, Members, and Client Viewers)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('agency_admin', 'agency_member', 'client_viewer')),
  client_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Clients
CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  company TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  industry TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Websites
CREATE TABLE IF NOT EXISTS websites (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  domain TEXT NOT NULL,
  tracking_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  consent_mode TEXT NOT NULL DEFAULT 'balanced' CHECK (consent_mode IN ('strict', 'balanced')),
  data_retention_days INTEGER NOT NULL DEFAULT 365,
  ga4_property_id TEXT,
  gsc_site_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Visitor Sessions
CREATE TABLE IF NOT EXISTS visitor_sessions (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  visitor_hash TEXT NOT NULL,
  session_token TEXT NOT NULL UNIQUE,
  is_returning INTEGER NOT NULL DEFAULT 0,
  entry_page TEXT NOT NULL,
  exit_page TEXT,
  referrer TEXT,
  traffic_source TEXT NOT NULL DEFAULT 'direct',
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  device_type TEXT NOT NULL DEFAULT 'desktop',
  browser TEXT,
  os TEXT,
  country TEXT,
  city TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  active_engagement_seconds INTEGER NOT NULL DEFAULT 0
);

-- 5. Page Views
CREATE TABLE IF NOT EXISTS page_views (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES visitor_sessions(id) ON DELETE CASCADE,
  visitor_hash TEXT NOT NULL,
  path TEXT NOT NULL,
  title TEXT,
  referrer TEXT,
  active_time_seconds INTEGER NOT NULL DEFAULT 0,
  max_scroll_depth INTEGER NOT NULL DEFAULT 0,
  is_exit INTEGER NOT NULL DEFAULT 0,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Custom & Section Events
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES visitor_sessions(id) ON DELETE CASCADE,
  visitor_hash TEXT NOT NULL,
  path TEXT NOT NULL,
  event_name TEXT NOT NULL,
  event_category TEXT NOT NULL DEFAULT 'interaction',
  section_name TEXT,
  element_label TEXT,
  element_type TEXT,
  metadata_json TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Conversions & Lead Tracking
CREATE TABLE IF NOT EXISTS conversions (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES visitor_sessions(id) ON DELETE CASCADE,
  visitor_hash TEXT NOT NULL,
  path TEXT NOT NULL,
  conversion_type TEXT NOT NULL,
  form_id TEXT,
  label TEXT,
  metadata_json TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. SEO Audits
CREATE TABLE IF NOT EXISTS seo_audits (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  overall_score INTEGER NOT NULL,
  technical_score INTEGER NOT NULL,
  onpage_score INTEGER NOT NULL,
  performance_score INTEGER NOT NULL,
  mobile_score INTEGER NOT NULL,
  content_score INTEGER NOT NULL,
  structured_data_score INTEGER NOT NULL,
  summary_json TEXT NOT NULL,
  raw_metrics_json TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. SEO Issues
CREATE TABLE IF NOT EXISTS seo_issues (
  id TEXT PRIMARY KEY,
  audit_id TEXT NOT NULL REFERENCES seo_audits(id) ON DELETE CASCADE,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'passed')),
  title TEXT NOT NULL,
  what_is_wrong TEXT NOT NULL,
  why_it_matters TEXT NOT NULL,
  how_to_fix TEXT NOT NULL,
  expected_benefit TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed', 'ignored')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. PageSpeed Reports
CREATE TABLE IF NOT EXISTS pagespeed_reports (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  page_path TEXT NOT NULL DEFAULT '/',
  strategy TEXT NOT NULL CHECK (strategy IN ('mobile', 'desktop')),
  performance_score INTEGER,
  seo_score INTEGER,
  accessibility_score INTEGER,
  best_practices_score INTEGER,
  lcp_ms REAL,
  inp_ms REAL,
  cls REAL,
  fcp_ms REAL,
  tbt_ms REAL,
  speed_index_ms REAL,
  diagnostics_json TEXT,
  source TEXT NOT NULL DEFAULT 'pagespeed_api',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Keywords
CREATE TABLE IF NOT EXISTS keywords (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  keyword TEXT NOT NULL,
  target_url TEXT,
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  ctr REAL NOT NULL DEFAULT 0,
  avg_position REAL,
  previous_position REAL,
  provider TEXT NOT NULL DEFAULT 'manual',
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Search Console Metrics
CREATE TABLE IF NOT EXISTS search_console_metrics (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  metric_date TEXT NOT NULL,
  query TEXT,
  page TEXT,
  country TEXT,
  device TEXT,
  clicks INTEGER NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  ctr REAL NOT NULL DEFAULT 0,
  position REAL NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Analytics Integrations (Encrypted OAuth Tokens)
CREATE TABLE IF NOT EXISTS analytics_integrations (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'disconnected',
  account_email TEXT,
  property_id TEXT,
  encrypted_tokens TEXT,
  metadata_json TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (website_id, provider)
);

-- 14. SEO Tasks (AI Assistant & Checklist)
CREATE TABLE IF NOT EXISTS seo_tasks (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium',
  suggestion_text TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'ai_assistant',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- 15. Reports
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  report_type TEXT NOT NULL CHECK (report_type IN ('weekly', 'monthly', 'custom')),
  date_from TEXT NOT NULL,
  date_to TEXT NOT NULL,
  summary_json TEXT NOT NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Password Resets
CREATE TABLE IF NOT EXISTS password_resets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for scalable multi-client analytics queries
CREATE INDEX IF NOT EXISTS idx_websites_client ON websites(client_id);
CREATE INDEX IF NOT EXISTS idx_websites_tracking ON websites(tracking_id);
CREATE INDEX IF NOT EXISTS idx_sessions_website_started ON visitor_sessions(website_id, started_at);
CREATE INDEX IF NOT EXISTS idx_sessions_visitor ON visitor_sessions(website_id, visitor_hash);
CREATE INDEX IF NOT EXISTS idx_pageviews_website_viewed ON page_views(website_id, viewed_at);
CREATE INDEX IF NOT EXISTS idx_pageviews_session ON page_views(session_id);
CREATE INDEX IF NOT EXISTS idx_events_website_occurred ON events(website_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_conversions_website_occurred ON conversions(website_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_audits_website_created ON seo_audits(website_id, created_at);
CREATE INDEX IF NOT EXISTS idx_issues_audit ON seo_issues(audit_id);
CREATE INDEX IF NOT EXISTS idx_pagespeed_website_created ON pagespeed_reports(website_id, created_at);
CREATE INDEX IF NOT EXISTS idx_keywords_website ON keywords(website_id);
CREATE INDEX IF NOT EXISTS idx_gsc_website_date ON search_console_metrics(website_id, metric_date);

-- Row Level Security (RLS) for Supabase multi-tenant isolation
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE websites ENABLE ROW LEVEL SECURITY;
ALTER TABLE visitor_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE page_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversions ENABLE ROW LEVEL SECURITY;
ALTER TABLE seo_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE seo_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE pagespeed_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE keywords ENABLE ROW LEVEL SECURITY;
ALTER TABLE search_console_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE seo_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

-- Agency admins/members have full access; client_viewer can only read their own client_id
CREATE POLICY "agency_full_clients" ON clients
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users u
      WHERE u.id = auth.uid()::text
        AND (u.role IN ('agency_admin', 'agency_member') OR u.client_id = clients.id)
    )
  );

CREATE POLICY "tenant_websites" ON websites
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users u
      WHERE u.id = auth.uid()::text
        AND (u.role IN ('agency_admin', 'agency_member') OR u.client_id = websites.client_id)
    )
  );
