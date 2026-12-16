import { NextResponse } from "next/server";
import { google } from "googleapis";
import { z } from "zod";
import { canAccessWebsite, getCurrentUser, isAgencyRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getAuthorizedGoogleClient, isGoogleOAuthConfigured } from "@/lib/google";
import { resolveDateRange } from "@/lib/date-range";

const connectGa4Schema = z.object({
  websiteId: z.string().min(1),
  ga4PropertyId: z.string().min(1).max(64),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const parsed = connectGa4Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid GA4 property ID" }, { status: 400 });
  }

  const db = getDb();
  await db.execute(
    "UPDATE websites SET ga4_property_id = $1, updated_at = $2 WHERE id = $3",
    [parsed.data.ga4PropertyId.trim(), new Date().toISOString(), parsed.data.websiteId]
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
    ga4_property_id: string | null;
  }>("SELECT id, ga4_property_id FROM websites WHERE id = $1", [websiteId]);
  if (!website) return NextResponse.json({ error: "Website not found" }, { status: 404 });

  const oauthConfigured = isGoogleOAuthConfigured();
  const auth = await getAuthorizedGoogleClient(websiteId);

  if (!auth || !website.ga4_property_id) {
    return NextResponse.json({
      connected: false,
      oauthConfigured,
      hasPropertyId: Boolean(website.ga4_property_id),
      ga4PropertyId: website.ga4_property_id,
      message: "Connect your Google Analytics account to view this data.",
    });
  }

  const range = resolveDateRange(
    url.searchParams.get("range"),
    url.searchParams.get("from"),
    url.searchParams.get("to")
  );

  try {
    const analyticsData = google.analyticsdata({
      version: "v1beta",
      auth: auth.oauth2,
    });
    const property = `properties/${website.ga4_property_id.replace(/^properties\//, "")}`;

    const [summaryRes, acquisitionRes, landingRes, eventsRes] = await Promise.all([
      analyticsData.properties.runReport({
        property,
        requestBody: {
          dateRanges: [{ startDate: range.fromDate, endDate: range.toDate }],
          metrics: [
            { name: "activeUsers" },
            { name: "totalUsers" },
            { name: "sessions" },
            { name: "screenPageViews" },
            { name: "engagementRate" },
            { name: "userEngagementDuration" },
            { name: "conversions" },
          ],
        },
      }),
      analyticsData.properties.runReport({
        property,
        requestBody: {
          dateRanges: [{ startDate: range.fromDate, endDate: range.toDate }],
          dimensions: [{ name: "sessionDefaultChannelGroup" }],
          metrics: [{ name: "sessions" }, { name: "activeUsers" }, { name: "conversions" }],
          limit: "10",
        },
      }),
      analyticsData.properties.runReport({
        property,
        requestBody: {
          dateRanges: [{ startDate: range.fromDate, endDate: range.toDate }],
          dimensions: [{ name: "landingPagePlusQueryString" }],
          metrics: [
            { name: "sessions" },
            { name: "screenPageViews" },
            { name: "engagementRate" },
            { name: "conversions" },
          ],
          limit: "15",
        },
      }),
      analyticsData.properties.runReport({
        property,
        requestBody: {
          dateRanges: [{ startDate: range.fromDate, endDate: range.toDate }],
          dimensions: [{ name: "eventName" }],
          metrics: [{ name: "eventCount" }],
          limit: "15",
        },
      }),
    ]);

    const row = summaryRes.data.rows?.[0]?.metricValues || [];
    const activeUsers = Number(row[0]?.value || 0);
    const totalUsers = Number(row[1]?.value || 0);
    const sessions = Number(row[2]?.value || 0);
    const views = Number(row[3]?.value || 0);
    const engagementRate = Number((Number(row[4]?.value || 0) * 100).toFixed(1));
    const totalEngDur = Number(row[5]?.value || 0);
    const avgEngagementTime = sessions > 0 ? Math.round(totalEngDur / sessions) : 0;
    const conversions = Number(row[6]?.value || 0);

    return NextResponse.json({
      connected: true,
      oauthConfigured,
      accountEmail: auth.accountEmail,
      ga4PropertyId: website.ga4_property_id,
      range,
      summary: {
        activeUsers,
        totalUsers,
        sessions,
        views,
        engagementRate,
        avgEngagementTime,
        conversions,
      },
      acquisition: (acquisitionRes.data.rows || []).map((r) => ({
        channel: r.dimensionValues?.[0]?.value || "Other",
        sessions: Number(r.metricValues?.[0]?.value || 0),
        users: Number(r.metricValues?.[1]?.value || 0),
        conversions: Number(r.metricValues?.[2]?.value || 0),
      })),
      landingPages: (landingRes.data.rows || []).map((r) => ({
        page: r.dimensionValues?.[0]?.value || "/",
        sessions: Number(r.metricValues?.[0]?.value || 0),
        views: Number(r.metricValues?.[1]?.value || 0),
        engagementRate: Number((Number(r.metricValues?.[2]?.value || 0) * 100).toFixed(1)),
        conversions: Number(r.metricValues?.[3]?.value || 0),
      })),
      events: (eventsRes.data.rows || []).map((r) => ({
        eventName: r.dimensionValues?.[0]?.value || "",
        count: Number(r.metricValues?.[0]?.value || 0),
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to query Google Analytics 4 API";
    return NextResponse.json({
      connected: false,
      oauthConfigured,
      error: message,
      message: "Unable to fetch Google Analytics 4 data. Verify your Property ID and OAuth permissions.",
    });
  }
}
