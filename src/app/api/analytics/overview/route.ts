import { NextResponse } from "next/server";
import { canAccessWebsite, getCurrentUser, isAgencyRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { resolveDateRange } from "@/lib/date-range";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const websiteId = url.searchParams.get("websiteId");
  const range = resolveDateRange(
    url.searchParams.get("range"),
    url.searchParams.get("from"),
    url.searchParams.get("to")
  );

  if (websiteId && !(await canAccessWebsite(user, websiteId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();

  // Determine allowed website IDs
  let websites: Array<{
    id: string;
    name: string;
    url: string;
    domain: string;
    client_id: string;
    client_name: string;
    tracking_id: string;
  }> = [];

  if (websiteId) {
    websites = await db.query(
      `SELECT w.id, w.name, w.url, w.domain, w.client_id, c.name AS client_name, w.tracking_id
       FROM websites w JOIN clients c ON c.id = w.client_id
       WHERE w.id = $1 AND w.status = 'active'`,
      [websiteId]
    );
  } else if (isAgencyRole(user)) {
    websites = await db.query(
      `SELECT w.id, w.name, w.url, w.domain, w.client_id, c.name AS client_name, w.tracking_id
       FROM websites w JOIN clients c ON c.id = w.client_id
       WHERE w.status = 'active'`
    );
  } else {
    websites = await db.query(
      `SELECT w.id, w.name, w.url, w.domain, w.client_id, c.name AS client_name, w.tracking_id
       FROM websites w JOIN clients c ON c.id = w.client_id
       WHERE w.status = 'active' AND w.client_id = $1`,
      [user.client_id || ""]
    );
  }

  if (websites.length === 0) {
    return NextResponse.json({
      range,
      hasWebsites: false,
      kpis: {
        totalWebsites: 0,
        totalVisitors: 0,
        uniqueVisitors: 0,
        totalPageviews: 0,
        totalEnquiries: 0,
        organicTraffic: 0,
        avgEngagementSeconds: 0,
        conversionRate: 0,
        avgSeoScore: null,
        criticalSeoWebsites: 0,
        realtimeVisitors: 0,
      },
      timeseries: [],
      trafficSources: [],
      devices: [],
      browsers: [],
      countries: [],
      topPages: [],
      sections: [],
      topEvents: [],
      funnel: [],
      leadBreakdown: [],
      websiteComparison: [],
    });
  }

  const ids = websites.map((w) => w.id);
  const placeholders = ids.map((_, idx) => `$${idx + 1}`).join(", ");
  const pFrom = `$${ids.length + 1}`;
  const pTo = `$${ids.length + 2}`;
  const baseParams = [...ids, range.fromIso, range.toIso];

  const sessionStats = await db.queryOne<{
    total_visitors: number;
    unique_visitors: number;
    organic_traffic: number;
    avg_engagement: number;
    returning_visitors: number;
  }>(
    `SELECT
       COUNT(*) AS total_visitors,
       COUNT(DISTINCT visitor_hash) AS unique_visitors,
       SUM(CASE WHEN traffic_source = 'organic' THEN 1 ELSE 0 END) AS organic_traffic,
       COALESCE(AVG(active_engagement_seconds), 0) AS avg_engagement,
       SUM(CASE WHEN is_returning = 1 THEN 1 ELSE 0 END) AS returning_visitors
     FROM visitor_sessions
     WHERE website_id IN (${placeholders}) AND started_at >= ${pFrom} AND started_at <= ${pTo}`,
    baseParams
  );

  const pvStats = await db.queryOne<{ total_pageviews: number }>(
    `SELECT COUNT(*) AS total_pageviews
     FROM page_views
     WHERE website_id IN (${placeholders}) AND viewed_at >= ${pFrom} AND viewed_at <= ${pTo}`,
    baseParams
  );

  const convStats = await db.queryOne<{
    total_enquiries: number;
    converting_sessions: number;
  }>(
    `SELECT COUNT(*) AS total_enquiries,
            COUNT(DISTINCT session_id) AS converting_sessions
     FROM conversions
     WHERE website_id IN (${placeholders})
       AND occurred_at >= ${pFrom} AND occurred_at <= ${pTo}
       AND conversion_type IN ('form_submit', 'form_success', 'phone_click', 'whatsapp_click', 'email_click', 'appointment_click')`,
    baseParams
  );

  const fiveMinAgo = new Date(Date.now() - 5 * 60_000).toISOString();
  const realtimeRow = await db.queryOne<{ cnt: number }>(
    `SELECT COUNT(DISTINCT session_token) AS cnt
     FROM visitor_sessions
     WHERE website_id IN (${placeholders}) AND last_seen_at >= $${ids.length + 1}`,
    [...ids, fiveMinAgo]
  );

  // SEO scores & critical issues per website
  const seoRows = await db.query<{
    website_id: string;
    overall_score: number;
    critical_count: number;
  }>(
    `SELECT sa.website_id, sa.overall_score,
            (SELECT COUNT(*) FROM seo_issues si WHERE si.audit_id = sa.id AND si.severity = 'critical' AND si.status = 'open') AS critical_count
     FROM seo_audits sa
     WHERE sa.website_id IN (${placeholders})
       AND sa.created_at = (
         SELECT MAX(sa2.created_at) FROM seo_audits sa2 WHERE sa2.website_id = sa.website_id
       )`,
    ids
  );

  const avgSeoScore =
    seoRows.length > 0
      ? Math.round(
          seoRows.reduce((acc, r) => acc + Number(r.overall_score || 0), 0) /
            seoRows.length
        )
      : null;
  const criticalSeoWebsites = seoRows.filter(
    (r) => Number(r.critical_count || 0) > 0
  ).length;

  const totalVisitors = Number(sessionStats?.total_visitors ?? 0);
  const uniqueVisitors = Number(sessionStats?.unique_visitors ?? 0);
  const totalPageviews = Number(pvStats?.total_pageviews ?? 0);
  const totalEnquiries = Number(convStats?.total_enquiries ?? 0);
  const organicTraffic = Number(sessionStats?.organic_traffic ?? 0);
  const avgEngagementSeconds = Math.round(
    Number(sessionStats?.avg_engagement ?? 0)
  );
  const conversionRate =
    totalVisitors > 0
      ? Math.min(
          100,
          Number(
            (
              (Number(convStats?.converting_sessions ?? 0) / totalVisitors) *
              100
            ).toFixed(2)
          )
        )
      : 0;

  // Daily timeseries
  const dailySessions = await db.query<{ day: string; visitors: number }>(
    `SELECT SUBSTR(started_at, 1, 10) AS day, COUNT(*) AS visitors
     FROM visitor_sessions
     WHERE website_id IN (${placeholders}) AND started_at >= ${pFrom} AND started_at <= ${pTo}
     GROUP BY SUBSTR(started_at, 1, 10)
     ORDER BY day ASC`,
    baseParams
  );

  const dailyPageviews = await db.query<{ day: string; pageviews: number }>(
    `SELECT SUBSTR(viewed_at, 1, 10) AS day, COUNT(*) AS pageviews
     FROM page_views
     WHERE website_id IN (${placeholders}) AND viewed_at >= ${pFrom} AND viewed_at <= ${pTo}
     GROUP BY SUBSTR(viewed_at, 1, 10)
     ORDER BY day ASC`,
    baseParams
  );

  const dailyEnquiries = await db.query<{ day: string; enquiries: number }>(
    `SELECT SUBSTR(occurred_at, 1, 10) AS day, COUNT(*) AS enquiries
     FROM conversions
     WHERE website_id IN (${placeholders}) AND occurred_at >= ${pFrom} AND occurred_at <= ${pTo}
       AND conversion_type IN ('form_submit', 'form_success', 'phone_click', 'whatsapp_click', 'email_click', 'appointment_click')
     GROUP BY SUBSTR(occurred_at, 1, 10)
     ORDER BY day ASC`,
    baseParams
  );

  const dayMap = new Map<
    string,
    { date: string; visitors: number; pageviews: number; enquiries: number }
  >();
  for (const r of dailySessions) {
    dayMap.set(r.day, {
      date: r.day,
      visitors: Number(r.visitors),
      pageviews: 0,
      enquiries: 0,
    });
  }
  for (const r of dailyPageviews) {
    const cur = dayMap.get(r.day) || {
      date: r.day,
      visitors: 0,
      pageviews: 0,
      enquiries: 0,
    };
    cur.pageviews = Number(r.pageviews);
    dayMap.set(r.day, cur);
  }
  for (const r of dailyEnquiries) {
    const cur = dayMap.get(r.day) || {
      date: r.day,
      visitors: 0,
      pageviews: 0,
      enquiries: 0,
    };
    cur.enquiries = Number(r.enquiries);
    dayMap.set(r.day, cur);
  }
  const timeseries = Array.from(dayMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const trafficSources = await db.query<{ name: string; value: number }>(
    `SELECT traffic_source AS name, COUNT(*) AS value
     FROM visitor_sessions
     WHERE website_id IN (${placeholders}) AND started_at >= ${pFrom} AND started_at <= ${pTo}
     GROUP BY traffic_source
     ORDER BY value DESC`,
    baseParams
  );

  const devices = await db.query<{ name: string; value: number }>(
    `SELECT device_type AS name, COUNT(*) AS value
     FROM visitor_sessions
     WHERE website_id IN (${placeholders}) AND started_at >= ${pFrom} AND started_at <= ${pTo}
     GROUP BY device_type
     ORDER BY value DESC`,
    baseParams
  );

  const browsers = await db.query<{ name: string; value: number }>(
    `SELECT COALESCE(browser, 'Unknown') AS name, COUNT(*) AS value
     FROM visitor_sessions
     WHERE website_id IN (${placeholders}) AND started_at >= ${pFrom} AND started_at <= ${pTo}
     GROUP BY COALESCE(browser, 'Unknown')
     ORDER BY value DESC`,
    baseParams
  );

  const countries = await db.query<{ country: string; city: string; visitors: number }>(
    `SELECT COALESCE(country, 'Unknown') AS country, COALESCE(city, 'Unknown') AS city, COUNT(*) AS visitors
     FROM visitor_sessions
     WHERE website_id IN (${placeholders}) AND started_at >= ${pFrom} AND started_at <= ${pTo}
     GROUP BY COALESCE(country, 'Unknown'), COALESCE(city, 'Unknown')
     ORDER BY visitors DESC
     LIMIT 15`,
    baseParams
  );

  const topPages = await db.query<{
    path: string;
    views: number;
    avg_time: number;
    avg_scroll: number;
    exits: number;
  }>(
    `SELECT path,
            COUNT(*) AS views,
            ROUND(AVG(active_time_seconds), 1) AS avg_time,
            ROUND(AVG(max_scroll_depth), 0) AS avg_scroll,
            SUM(is_exit) AS exits
     FROM page_views
     WHERE website_id IN (${placeholders}) AND viewed_at >= ${pFrom} AND viewed_at <= ${pTo}
     GROUP BY path
     ORDER BY views DESC
     LIMIT 20`,
    baseParams
  );

  const sections = await db.query<{
    section_name: string;
    views: number;
    clicks: number;
  }>(
    `SELECT section_name,
            SUM(CASE WHEN event_name = 'section_view' THEN 1 ELSE 0 END) AS views,
            SUM(CASE WHEN event_name != 'section_view' THEN 1 ELSE 0 END) AS clicks
     FROM events
     WHERE website_id IN (${placeholders})
       AND occurred_at >= ${pFrom} AND occurred_at <= ${pTo}
       AND section_name IS NOT NULL
     GROUP BY section_name
     ORDER BY (views + clicks) DESC
     LIMIT 20`,
    baseParams
  );

  const topEvents = await db.query<{
    event_name: string;
    event_category: string;
    element_label: string;
    count: number;
  }>(
    `SELECT event_name, event_category, COALESCE(element_label, '-') AS element_label, COUNT(*) AS count
     FROM events
     WHERE website_id IN (${placeholders}) AND occurred_at >= ${pFrom} AND occurred_at <= ${pTo}
     GROUP BY event_name, event_category, COALESCE(element_label, '-')
     ORDER BY count DESC
     LIMIT 20`,
    baseParams
  );

  const leadBreakdown = await db.query<{ conversion_type: string; count: number }>(
    `SELECT conversion_type, COUNT(*) AS count
     FROM conversions
     WHERE website_id IN (${placeholders}) AND occurred_at >= ${pFrom} AND occurred_at <= ${pTo}
     GROUP BY conversion_type
     ORDER BY count DESC`,
    baseParams
  );

  const convMap = new Map(
    leadBreakdown.map((r) => [r.conversion_type, Number(r.count)])
  );
  const ctaClicks = convMap.get("cta_click") || 0;
  const formStarted = convMap.get("form_start") || 0;
  const formSubmitted = convMap.get("form_submit") || 0;
  const formSuccess =
    (convMap.get("form_success") || 0) +
    (convMap.get("phone_click") || 0) +
    (convMap.get("whatsapp_click") || 0) +
    (convMap.get("email_click") || 0) +
    (convMap.get("appointment_click") || 0);

  const funnelBase = Math.max(totalVisitors, 1);
  const funnel = [
    {
      stage: "Visitor",
      count: totalVisitors,
      percentage: totalVisitors > 0 ? 100 : 0,
    },
    {
      stage: "Page View",
      count: totalPageviews,
      percentage:
        totalVisitors > 0
          ? Math.min(100, Number(((totalPageviews / funnelBase) * 100).toFixed(1)))
          : 0,
    },
    {
      stage: "CTA Click",
      count: ctaClicks,
      percentage: Number(((ctaClicks / funnelBase) * 100).toFixed(1)),
    },
    {
      stage: "Form Started",
      count: formStarted,
      percentage: Number(((formStarted / funnelBase) * 100).toFixed(1)),
    },
    {
      stage: "Form Submitted",
      count: formSubmitted,
      percentage: Number(((formSubmitted / funnelBase) * 100).toFixed(1)),
    },
    {
      stage: "Successful Enquiry",
      count: formSuccess,
      percentage: Number(((formSuccess / funnelBase) * 100).toFixed(1)),
    },
  ];

  // Website comparison
  const websiteComparison = await Promise.all(
    websites.map(async (w) => {
      const s = await db.queryOne<{ visitors: number; unique_v: number; organic: number }>(
        `SELECT COUNT(*) AS visitors, COUNT(DISTINCT visitor_hash) AS unique_v,
                SUM(CASE WHEN traffic_source = 'organic' THEN 1 ELSE 0 END) AS organic
         FROM visitor_sessions
         WHERE website_id = $1 AND started_at >= $2 AND started_at <= $3`,
        [w.id, range.fromIso, range.toIso]
      );
      const pv = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM page_views WHERE website_id = $1 AND viewed_at >= $2 AND viewed_at <= $3`,
        [w.id, range.fromIso, range.toIso]
      );
      const cv = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM conversions
         WHERE website_id = $1 AND occurred_at >= $2 AND occurred_at <= $3
           AND conversion_type IN ('form_submit', 'form_success', 'phone_click', 'whatsapp_click', 'email_click', 'appointment_click')`,
        [w.id, range.fromIso, range.toIso]
      );
      const seo = seoRows.find((r) => r.website_id === w.id);
      return {
        id: w.id,
        name: w.name,
        domain: w.domain,
        client_name: w.client_name,
        visitors: Number(s?.visitors ?? 0),
        uniqueVisitors: Number(s?.unique_v ?? 0),
        organicVisitors: Number(s?.organic ?? 0),
        pageviews: Number(pv?.cnt ?? 0),
        enquiries: Number(cv?.cnt ?? 0),
        seoScore: seo ? Number(seo.overall_score) : null,
        criticalIssues: seo ? Number(seo.critical_count) : 0,
      };
    })
  );

  return NextResponse.json({
    range,
    hasWebsites: true,
    kpis: {
      totalWebsites: websites.length,
      totalVisitors,
      uniqueVisitors,
      returningVisitors: Number(sessionStats?.returning_visitors ?? 0),
      newVisitors: Math.max(0, totalVisitors - Number(sessionStats?.returning_visitors ?? 0)),
      totalPageviews,
      totalEnquiries,
      organicTraffic,
      avgEngagementSeconds,
      conversionRate,
      avgSeoScore,
      criticalSeoWebsites,
      realtimeVisitors: Number(realtimeRow?.cnt ?? 0),
    },
    timeseries,
    trafficSources: trafficSources.map((r) => ({ name: r.name, value: Number(r.value) })),
    devices: devices.map((r) => ({ name: r.name, value: Number(r.value) })),
    browsers: browsers.map((r) => ({ name: r.name, value: Number(r.value) })),
    countries: countries.map((r) => ({
      country: r.country,
      city: r.city,
      visitors: Number(r.visitors),
    })),
    topPages: topPages.map((r) => ({
      path: r.path,
      views: Number(r.views),
      avgTime: Number(r.avg_time || 0),
      avgScroll: Number(r.avg_scroll || 0),
      exitRate:
        Number(r.views) > 0
          ? Number(((Number(r.exits || 0) / Number(r.views)) * 100).toFixed(1))
          : 0,
    })),
    sections: sections.map((r) => ({
      sectionName: r.section_name,
      views: Number(r.views || 0),
      clicks: Number(r.clicks || 0),
    })),
    topEvents: topEvents.map((r) => ({
      eventName: r.event_name,
      category: r.event_category,
      label: r.element_label,
      count: Number(r.count),
    })),
    funnel,
    leadBreakdown: leadBreakdown.map((r) => ({
      type: r.conversion_type,
      count: Number(r.count),
    })),
    websiteComparison,
  });
}
