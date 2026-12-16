import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

type SqlParam = string | number | boolean | null | undefined;

interface DbAdapter {
  kind: "postgres" | "sqlite";
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | null>;
  execute(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
}

const SQLITE_BOOTSTRAP_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('agency_admin', 'agency_member', 'client_viewer')),
  client_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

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
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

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
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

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
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  active_engagement_seconds INTEGER NOT NULL DEFAULT 0
);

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
  viewed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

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
  occurred_at TEXT NOT NULL DEFAULT (datetime('now'))
);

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
  occurred_at TEXT NOT NULL DEFAULT (datetime('now'))
);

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
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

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
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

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
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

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
  last_updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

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
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS analytics_integrations (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'disconnected',
  account_email TEXT,
  property_id TEXT,
  encrypted_tokens TEXT,
  metadata_json TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (website_id, provider)
);

CREATE TABLE IF NOT EXISTS seo_tasks (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium',
  suggestion_text TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'ai_assistant',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);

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
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_resets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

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
`;

function convertPgPlaceholdersToSqlite(
  sql: string,
  params: SqlParam[]
): { sql: string; params: (string | number | null)[] } {
  const ordered: (string | number | null)[] = [];
  const converted = sql.replace(/\$(\d+)/g, (_, numStr) => {
    const idx = Number(numStr) - 1;
    const raw = params[idx];
    if (raw === undefined || raw === null) {
      ordered.push(null);
    } else if (typeof raw === "boolean") {
      ordered.push(raw ? 1 : 0);
    } else {
      ordered.push(raw);
    }
    return "?";
  });
  return { sql: converted, params: ordered };
}

let cachedAdapter: DbAdapter | null = null;

export function getDb(): DbAdapter {
  if (cachedAdapter) return cachedAdapter;

  const dbUrl = process.env.DATABASE_URL || "";
  if (dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://")) {
    const pool = new Pool({
      connectionString: dbUrl,
      ssl: dbUrl.includes("localhost") ? false : { rejectUnauthorized: false },
    });

    cachedAdapter = {
      kind: "postgres",
      async query<T>(sql: string, params: SqlParam[] = []) {
        const res = await pool.query(sql, params);
        return res.rows as T[];
      },
      async queryOne<T>(sql: string, params: SqlParam[] = []) {
        const res = await pool.query(sql, params);
        return (res.rows[0] as T) ?? null;
      },
      async execute(sql: string, params: SqlParam[] = []) {
        const res = await pool.query(sql, params);
        return { changes: res.rowCount ?? 0 };
      },
    };
    return cachedAdapter;
  }

  // Zero-config local SQLite via Node 24 built-in node:sqlite
  interface SqliteStatement {
    all(...params: (string | number | null)[]): unknown[];
    get(...params: (string | number | null)[]): unknown;
    run(...params: (string | number | null)[]): { changes?: number | bigint };
  }
  interface SqliteDatabase {
    exec(sql: string): void;
    prepare(sql: string): SqliteStatement;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqliteMod = (process as any).getBuiltinModule("node:sqlite") as {
    DatabaseSync: new (path: string) => SqliteDatabase;
  };
  const { DatabaseSync } = sqliteMod;
  const dataDir = process.env.VERCEL
    ? path.join("/tmp", "kads-data")
    : path.join(process.cwd(), ".data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath =
    dbUrl.startsWith("file:")
      ? dbUrl.replace(/^file:/, "")
      : path.join(dataDir, "kads.db");
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec(SQLITE_BOOTSTRAP_SQL);
  try {
    sqlite.exec(
      "ALTER TABLE pagespeed_reports ADD COLUMN page_path TEXT NOT NULL DEFAULT '/';"
    );
  } catch {
    // Column already exists on upgraded databases
  }

  cachedAdapter = {
    kind: "sqlite",
    async query<T>(sql: string, params: SqlParam[] = []) {
      const prepared = convertPgPlaceholdersToSqlite(sql, params);
      const stmt = sqlite.prepare(prepared.sql);
      return stmt.all(...prepared.params) as T[];
    },
    async queryOne<T>(sql: string, params: SqlParam[] = []) {
      const prepared = convertPgPlaceholdersToSqlite(sql, params);
      const stmt = sqlite.prepare(prepared.sql);
      return (stmt.get(...prepared.params) as T) ?? null;
    },
    async execute(sql: string, params: SqlParam[] = []) {
      const prepared = convertPgPlaceholdersToSqlite(sql, params);
      const stmt = sqlite.prepare(prepared.sql);
      const info = stmt.run(...prepared.params);
      return { changes: Number(info.changes ?? 0) };
    },
  };
  return cachedAdapter;
}
