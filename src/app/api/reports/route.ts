import { NextResponse } from "next/server";
import { z } from "zod";
import { canAccessWebsite, getCurrentUser, isAgencyRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateId } from "@/lib/crypto";
import { resolveDateRange } from "@/lib/date-range";

const createReportSchema = z.object({
  websiteId: z.string().min(1),
  reportType: z.enum(["weekly", "monthly", "custom"]).default("monthly"),
  from: z.string().optional(),
  to: z.string().optional(),
});

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const websiteId = url.searchParams.get("websiteId");
  const db = getDb();

  let reports;
  if (websiteId) {
    if (!(await canAccessWebsite(user, websiteId))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    reports = await db.query(
      `SELECT r.*, w.name AS website_name, w.domain, c.name AS client_name, c.company
       FROM reports r
       JOIN websites w ON w.id = r.website_id
       JOIN clients c ON c.id = r.client_id
       WHERE r.website_id = $1
       ORDER BY r.created_at DESC`,
      [websiteId]
    );
  } else if (isAgencyRole(user)) {
    reports = await db.query(
      `SELECT r.*, w.name AS website_name, w.domain, c.name AS client_name, c.company
       FROM reports r
       JOIN websites w ON w.id = r.website_id
       JOIN clients c ON c.id = r.client_id
       ORDER BY r.created_at DESC LIMIT 50`
    );
  } else {
    reports = await db.query(
      `SELECT r.*, w.name AS website_name, w.domain, c.name AS client_name, c.company
       FROM reports r
       JOIN websites w ON w.id = r.website_id
       JOIN clients c ON c.id = r.client_id
       WHERE r.client_id = $1
       ORDER BY r.created_at DESC LIMIT 50`,
      [user.client_id || ""]
    );
  }

  return NextResponse.json({
    reports: reports.map((r: Record<string, unknown>) => ({
      ...r,
      summary: r.summary_json ? JSON.parse(String(r.summary_json)) : {},
    })),
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const parsed = createReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid report parameters" }, { status: 400 });
  }

  const db = getDb();
  const website = await db.queryOne<{
    id: string;
    client_id: string;
    name: string;
    url: string;
    domain: string;
  }>("SELECT id, client_id, name, url, domain FROM websites WHERE id = $1", [
    parsed.data.websiteId,
  ]);
  if (!website) return NextResponse.json({ error: "Website not found" }, { status: 404 });

  const preset =
    parsed.data.reportType === "weekly"
      ? "7d"
      : parsed.data.reportType === "monthly"
      ? "30d"
      : "custom";
  const range = resolveDateRange(preset, parsed.data.from, parsed.data.to);

  const sessionStats = await db.queryOne<{
    visitors: number;
    unique_v: number;
    organic: number;
  }>(
    `SELECT COUNT(*) AS visitors, COUNT(DISTINCT visitor_hash) AS unique_v,
            SUM(CASE WHEN traffic_source = 'organic' THEN 1 ELSE 0 END) AS organic
     FROM visitor_sessions WHERE website_id = $1 AND started_at >= $2 AND started_at <= $3`,
    [website.id, range.fromIso, range.toIso]
  );

  const pvStats = await db.queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM page_views WHERE website_id = $1 AND viewed_at >= $2 AND viewed_at <= $3`,
    [website.id, range.fromIso, range.toIso]
  );

  const leadStats = await db.queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM conversions
     WHERE website_id = $1 AND occurred_at >= $2 AND occurred_at <= $3
       AND conversion_type IN ('form_submit', 'form_success', 'phone_click', 'whatsapp_click', 'email_click', 'appointment_click')`,
    [website.id, range.fromIso, range.toIso]
  );

  const topPages = await db.query<{ path: string; views: number }>(
    `SELECT path, COUNT(*) AS views FROM page_views
     WHERE website_id = $1 AND viewed_at >= $2 AND viewed_at <= $3
     GROUP BY path ORDER BY views DESC LIMIT 10`,
    [website.id, range.fromIso, range.toIso]
  );

  const trafficSources = await db.query<{ source: string; count: number }>(
    `SELECT traffic_source AS source, COUNT(*) AS count FROM visitor_sessions
     WHERE website_id = $1 AND started_at >= $2 AND started_at <= $3
     GROUP BY traffic_source ORDER BY count DESC`,
    [website.id, range.fromIso, range.toIso]
  );

  const gscSummary = await db.queryOne<{
    clicks: number;
    impressions: number;
    avg_pos: number;
  }>(
    `SELECT COALESCE(SUM(clicks), 0) AS clicks, COALESCE(SUM(impressions), 0) AS impressions, COALESCE(AVG(position), 0) AS avg_pos
     FROM search_console_metrics WHERE website_id = $1 AND metric_date >= $2 AND metric_date <= $3`,
    [website.id, range.fromDate, range.toDate]
  );

  const latestAudit = await db.queryOne<{ id: string; overall_score: number }>(
    "SELECT id, overall_score FROM seo_audits WHERE website_id = $1 ORDER BY created_at DESC LIMIT 1",
    [website.id]
  );

  const latestPsiMobile = await db.queryOne<{ performance_score: number | null; lcp_ms: number | null; cls: number | null }>(
    "SELECT performance_score, lcp_ms, cls FROM pagespeed_reports WHERE website_id = $1 AND strategy = 'mobile' ORDER BY created_at DESC LIMIT 1",
    [website.id]
  );

  const completedTasks = await db.query<{ title: string }>(
    "SELECT title FROM seo_tasks WHERE website_id = $1 AND status = 'completed' ORDER BY completed_at DESC LIMIT 10",
    [website.id]
  );
  const pendingTasks = await db.query<{ title: string; priority: string }>(
    "SELECT title, priority FROM seo_tasks WHERE website_id = $1 AND status = 'pending' ORDER BY created_at DESC LIMIT 10",
    [website.id]
  );
  const openIssues = latestAudit
    ? await db.query<{ title: string; severity: string; how_to_fix: string }>(
        "SELECT title, severity, how_to_fix FROM seo_issues WHERE audit_id = $1 AND severity != 'passed' AND status = 'open' LIMIT 10",
        [latestAudit.id]
      )
    : [];

  const keywords = await db.query<{ keyword: string; target_url: string | null }>(
    "SELECT keyword, target_url FROM keywords WHERE website_id = $1 LIMIT 15",
    [website.id]
  );

  const visitors = Number(sessionStats?.visitors ?? 0);
  const leads = Number(leadStats?.cnt ?? 0);
  const conversionRate =
    visitors > 0 ? Number(((leads / visitors) * 100).toFixed(2)) : 0;

  const summary = {
    websiteName: website.name,
    websiteUrl: website.url,
    domain: website.domain,
    visitors,
    uniqueVisitors: Number(sessionStats?.unique_v ?? 0),
    organicVisitors: Number(sessionStats?.organic ?? 0),
    pageviews: Number(pvStats?.cnt ?? 0),
    leads,
    conversionRate,
    topPages: topPages.map((p) => ({ path: p.path, views: Number(p.views) })),
    trafficSources: trafficSources.map((t) => ({
      source: t.source,
      count: Number(t.count),
    })),
    searchConsole: {
      clicks: Number(gscSummary?.clicks ?? 0),
      impressions: Number(gscSummary?.impressions ?? 0),
      avgPosition: Number(Number(gscSummary?.avg_pos ?? 0).toFixed(1)),
    },
    seoScore: latestAudit ? Number(latestAudit.overall_score) : null,
    pagespeedMobile: latestPsiMobile
      ? {
          score: latestPsiMobile.performance_score,
          lcpMs: latestPsiMobile.lcp_ms,
          cls: latestPsiMobile.cls,
        }
      : null,
    keywords,
    completedTasks: completedTasks.map((t) => t.title),
    pendingImprovements: [
      ...pendingTasks.map((t) => `[${t.priority}] ${t.title}`),
      ...openIssues.map((i) => `[${i.severity}] ${i.title}`),
    ],
    nextMonthRecommendations:
      openIssues.length > 0
        ? openIssues.slice(0, 5).map((i) => `${i.title}: ${i.how_to_fix}`)
        : [
            "Continue monitoring Core Web Vitals and publishing high-intent service content.",
          ],
  };

  const id = generateId("rep");
  const title = `${website.name} — ${parsed.data.reportType.toUpperCase()} Report (${range.fromDate} to ${range.toDate})`;

  await db.execute(
    `INSERT INTO reports (id, website_id, client_id, title, report_type, date_from, date_to, summary_json, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      id,
      website.id,
      website.client_id,
      title,
      parsed.data.reportType,
      range.fromDate,
      range.toDate,
      JSON.stringify(summary),
      user.id,
    ]
  );

  const report = await db.queryOne("SELECT * FROM reports WHERE id = $1", [id]);
  return NextResponse.json({ report: { ...report, summary } }, { status: 201 });
}
