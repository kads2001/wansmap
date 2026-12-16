import { NextResponse } from "next/server";
import { google } from "googleapis";
import { z } from "zod";
import { canAccessWebsite, getCurrentUser, isAgencyRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getAuthorizedGoogleClient, isGoogleOAuthConfigured } from "@/lib/google";
import { resolveDateRange } from "@/lib/date-range";
import { generateId } from "@/lib/crypto";

const connectGscSchema = z.object({
  websiteId: z.string().min(1),
  gscSiteUrl: z.string().min(3).max(255),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const parsed = connectGscSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid Search Console site URL" }, { status: 400 });
  }

  const db = getDb();
  await db.execute(
    "UPDATE websites SET gsc_site_url = $1, updated_at = $2 WHERE id = $3",
    [parsed.data.gscSiteUrl.trim(), new Date().toISOString(), parsed.data.websiteId]
  );
  return NextResponse.json({ ok: true });
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const websiteId = url.searchParams.get("websiteId");
  if (!websiteId) {
    return NextResponse.json({ error: "websiteId is required" }, { status: 400 });
  }
  if (!(await canAccessWebsite(user, websiteId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const website = await db.queryOne<{
    id: string;
    gsc_site_url: string | null;
  }>("SELECT id, gsc_site_url FROM websites WHERE id = $1", [websiteId]);
  if (!website) return NextResponse.json({ error: "Website not found" }, { status: 404 });

  const oauthConfigured = isGoogleOAuthConfigured();
  const auth = await getAuthorizedGoogleClient(websiteId);

  if (!auth || !website.gsc_site_url) {
    return NextResponse.json({
      connected: false,
      oauthConfigured,
      hasSiteUrl: Boolean(website.gsc_site_url),
      gscSiteUrl: website.gsc_site_url,
      message:
        "Google Search Console is not connected. Authorize Google OAuth and set your Search Console Property URL (e.g. https://example.com/ or sc-domain:example.com) to view actual search performance.",
    });
  }

  const range = resolveDateRange(
    url.searchParams.get("range"),
    url.searchParams.get("from"),
    url.searchParams.get("to")
  );

  // Previous comparison period of equal length
  const fromMs = new Date(range.fromDate).getTime();
  const toMs = new Date(range.toDate).getTime();
  const spanDays = Math.max(1, Math.round((toMs - fromMs) / 86_400_000) + 1);
  const prevEnd = new Date(fromMs - 86_400_000);
  const prevStart = new Date(prevEnd.getTime() - (spanDays - 1) * 86_400_000);
  const prevFromDate = prevStart.toISOString().slice(0, 10);
  const prevToDate = prevEnd.toISOString().slice(0, 10);

  try {
    const searchconsole = google.searchconsole({
      version: "v1",
      auth: auth.oauth2,
    });

    const [dateRes, queryRes, prevQueryRes, pageRes, countryRes, deviceRes] =
      await Promise.all([
        searchconsole.searchanalytics.query({
          siteUrl: website.gsc_site_url,
          requestBody: {
            startDate: range.fromDate,
            endDate: range.toDate,
            dimensions: ["date"],
            rowLimit: 90,
          },
        }),
        searchconsole.searchanalytics.query({
          siteUrl: website.gsc_site_url,
          requestBody: {
            startDate: range.fromDate,
            endDate: range.toDate,
            dimensions: ["query"],
            rowLimit: 50,
          },
        }),
        searchconsole.searchanalytics.query({
          siteUrl: website.gsc_site_url,
          requestBody: {
            startDate: prevFromDate,
            endDate: prevToDate,
            dimensions: ["query"],
            rowLimit: 50,
          },
        }),
        searchconsole.searchanalytics.query({
          siteUrl: website.gsc_site_url,
          requestBody: {
            startDate: range.fromDate,
            endDate: range.toDate,
            dimensions: ["page"],
            rowLimit: 30,
          },
        }),
        searchconsole.searchanalytics.query({
          siteUrl: website.gsc_site_url,
          requestBody: {
            startDate: range.fromDate,
            endDate: range.toDate,
            dimensions: ["country"],
            rowLimit: 15,
          },
        }),
        searchconsole.searchanalytics.query({
          siteUrl: website.gsc_site_url,
          requestBody: {
            startDate: range.fromDate,
            endDate: range.toDate,
            dimensions: ["device"],
            rowLimit: 5,
          },
        }),
      ]);

    const dateRows = (dateRes.data.rows || []).map((r) => ({
      date: r.keys?.[0] || "",
      clicks: Number(r.clicks || 0),
      impressions: Number(r.impressions || 0),
      ctr: Number(((r.ctr || 0) * 100).toFixed(2)),
      position: Number((r.position || 0).toFixed(1)),
    }));

    const totalClicks = dateRows.reduce((s, r) => s + r.clicks, 0);
    const totalImpressions = dateRows.reduce((s, r) => s + r.impressions, 0);
    const avgCtr =
      totalImpressions > 0
        ? Number(((totalClicks / totalImpressions) * 100).toFixed(2))
        : 0;
    const avgPosition =
      dateRows.length > 0
        ? Number(
            (
              dateRows.reduce((s, r) => s + r.position, 0) / dateRows.length
            ).toFixed(1)
          )
        : 0;

    const prevMap = new Map<string, number>();
    for (const r of prevQueryRes.data.rows || []) {
      if (r.keys?.[0]) prevMap.set(r.keys[0], Number(r.position || 0));
    }

    const queries = (queryRes.data.rows || []).map((r) => {
      const q = r.keys?.[0] || "";
      const pos = Number((r.position || 0).toFixed(1));
      const prevPos = prevMap.has(q) ? Number(prevMap.get(q)!.toFixed(1)) : null;
      const positionDelta =
        prevPos !== null ? Number((prevPos - pos).toFixed(1)) : null; // positive = gained positions
      return {
        query: q,
        clicks: Number(r.clicks || 0),
        impressions: Number(r.impressions || 0),
        ctr: Number(((r.ctr || 0) * 100).toFixed(2)),
        position: pos,
        previousPosition: prevPos,
        positionDelta,
      };
    });

    const gainingKeywords = queries
      .filter((q) => q.positionDelta !== null && q.positionDelta > 0.5)
      .sort((a, b) => (b.positionDelta || 0) - (a.positionDelta || 0))
      .slice(0, 10);

    const losingKeywords = queries
      .filter((q) => q.positionDelta !== null && q.positionDelta < -0.5)
      .sort((a, b) => (a.positionDelta || 0) - (b.positionDelta || 0))
      .slice(0, 10);

    const pages = (pageRes.data.rows || []).map((r) => ({
      page: r.keys?.[0] || "",
      clicks: Number(r.clicks || 0),
      impressions: Number(r.impressions || 0),
      ctr: Number(((r.ctr || 0) * 100).toFixed(2)),
      position: Number((r.position || 0).toFixed(1)),
    }));

    const lowCtrPages = pages
      .filter((p) => p.impressions >= 50 && p.ctr < 2.0)
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 10);

    // Sync top queries into search_console_metrics snapshot for reporting
    for (const d of dateRows.slice(-14)) {
      const existing = await db.queryOne<{ id: string }>(
        "SELECT id FROM search_console_metrics WHERE website_id = $1 AND metric_date = $2 AND query IS NULL",
        [websiteId, d.date]
      );
      if (!existing) {
        await db.execute(
          `INSERT INTO search_console_metrics (id, website_id, metric_date, clicks, impressions, ctr, position)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [generateId("gsc"), websiteId, d.date, d.clicks, d.impressions, d.ctr, d.position]
        );
      }
    }

    return NextResponse.json({
      connected: true,
      oauthConfigured,
      accountEmail: auth.accountEmail,
      gscSiteUrl: website.gsc_site_url,
      range,
      note: "Positions shown are Google Search Console average search positions for the selected date range, not fixed live rankings.",
      summary: {
        totalClicks,
        totalImpressions,
        avgCtr,
        avgPosition,
      },
      timeseries: dateRows,
      queries,
      gainingKeywords,
      losingKeywords,
      topPages: pages.slice(0, 15),
      lowCtrPages,
      countries: (countryRes.data.rows || []).map((r) => ({
        country: r.keys?.[0] || "unknown",
        clicks: Number(r.clicks || 0),
        impressions: Number(r.impressions || 0),
        ctr: Number(((r.ctr || 0) * 100).toFixed(2)),
        position: Number((r.position || 0).toFixed(1)),
      })),
      devices: (deviceRes.data.rows || []).map((r) => ({
        device: r.keys?.[0] || "unknown",
        clicks: Number(r.clicks || 0),
        impressions: Number(r.impressions || 0),
        ctr: Number(((r.ctr || 0) * 100).toFixed(2)),
        position: Number((r.position || 0).toFixed(1)),
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Search Console API error";
    return NextResponse.json({
      connected: false,
      oauthConfigured,
      error: message,
      message: "Unable to query Google Search Console. Verify property ownership and OAuth access.",
    });
  }
}
