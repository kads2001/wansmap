import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { computeVisitorHash, generateId } from "@/lib/crypto";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const collectSchema = z.object({
  siteId: z.string().min(4).max(64),
  type: z.enum(["pageview", "engagement", "event", "conversion"]),
  sessionToken: z.string().min(4).max(128),
  visitorSeed: z.string().max(128).optional(),
  isReturning: z.boolean().optional(),
  path: z.string().max(512).default("/"),
  title: z.string().max(300).optional(),
  referrer: z.string().max(1024).optional(),
  utmSource: z.string().max(120).optional(),
  utmMedium: z.string().max(120).optional(),
  utmCampaign: z.string().max(120).optional(),
  pageViewId: z.string().max(64).optional(),
  activeTimeSeconds: z.number().min(0).max(86400).optional(),
  durationSeconds: z.number().min(0).max(86400).optional(),
  maxScrollDepth: z.number().min(0).max(100).optional(),
  isExit: z.boolean().optional(),
  eventName: z.string().max(120).optional(),
  eventCategory: z.string().max(80).optional(),
  sectionName: z.string().max(120).optional(),
  elementLabel: z.string().max(200).optional(),
  elementType: z.string().max(80).optional(),
  conversionType: z
    .enum([
      "form_start",
      "form_submit",
      "form_success",
      "form_abandon",
      "form_error",
      "phone_click",
      "whatsapp_click",
      "email_click",
      "appointment_click",
      "cta_click",
    ])
    .optional(),
  formId: z.string().max(120).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

function parseUserAgent(ua: string): {
  deviceType: "desktop" | "mobile" | "tablet";
  browser: string;
  os: string;
} {
  const lower = ua.toLowerCase();
  let deviceType: "desktop" | "mobile" | "tablet" = "desktop";
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(lower)) {
    deviceType = "tablet";
  } else if (/mobile|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(lower)) {
    deviceType = "mobile";
  }

  let browser = "Other";
  if (lower.includes("edg/")) browser = "Edge";
  else if (lower.includes("chrome/") && !lower.includes("chromium")) browser = "Chrome";
  else if (lower.includes("firefox/")) browser = "Firefox";
  else if (lower.includes("safari/") && !lower.includes("chrome/")) browser = "Safari";

  let os = "Other";
  if (lower.includes("windows")) os = "Windows";
  else if (lower.includes("mac os") || lower.includes("macos")) os = "macOS";
  else if (lower.includes("android")) os = "Android";
  else if (lower.includes("iphone") || lower.includes("ipad")) os = "iOS";
  else if (lower.includes("linux")) os = "Linux";

  return { deviceType, browser, os };
}

function classifyTrafficSource(
  referrer: string | undefined,
  utmMedium: string | undefined,
  utmSource: string | undefined,
  siteDomain: string
): string {
  const med = (utmMedium || "").toLowerCase();
  const src = (utmSource || "").toLowerCase();
  if (med.includes("cpc") || med.includes("ppc") || med.includes("paid")) return "paid";
  if (med.includes("email") || src.includes("newsletter")) return "email";
  if (med.includes("social")) return "social";

  if (!referrer) return "direct";
  try {
    const refHost = new URL(referrer).hostname.replace(/^www\./, "").toLowerCase();
    if (!refHost || refHost === siteDomain.toLowerCase()) return "direct";
    if (/google\.|bing\.|yahoo\.|duckduckgo\.|baidu\.|yandex\./i.test(refHost)) {
      return "organic";
    }
    if (/facebook\.|instagram\.|linkedin\.|twitter\.|x\.com|t\.co|youtube\.|pinterest\.|tiktok\./i.test(refHost)) {
      return "social";
    }
    return "referral";
  } catch {
    return "direct";
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`collect:${ip}`, 300, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      { status: 429, headers: CORS_HEADERS }
    );
  }

  try {
    const rawText = await req.text();
    if (!rawText || rawText.length > 16_384) {
      return NextResponse.json(
        { error: "Invalid payload size" },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const parsed = collectSchema.safeParse(JSON.parse(rawText));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid tracking payload" },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const data = parsed.data;
    const db = getDb();

    const website = await db.queryOne<{
      id: string;
      domain: string;
      status: string;
    }>("SELECT id, domain, status FROM websites WHERE tracking_id = $1", [
      data.siteId,
    ]);

    if (!website || website.status !== "active") {
      return NextResponse.json(
        { error: "Unknown or inactive siteId" },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    const ua = req.headers.get("user-agent") || "";
    const { deviceType, browser, os } = parseUserAgent(ua);
    const visitorHash = computeVisitorHash(
      website.id,
      ip,
      ua,
      data.visitorSeed
    );
    const country =
      req.headers.get("x-vercel-ip-country") ||
      req.headers.get("cf-ipcountry") ||
      req.headers.get("x-country") ||
      null;
    const city =
      req.headers.get("x-vercel-ip-city") ||
      req.headers.get("x-city") ||
      null;
    const nowIso = new Date().toISOString();

    let session = await db.queryOne<{
      id: string;
      active_engagement_seconds: number;
      duration_seconds: number;
    }>(
      "SELECT id, active_engagement_seconds, duration_seconds FROM visitor_sessions WHERE session_token = $1 AND website_id = $2",
      [data.sessionToken, website.id]
    );

    if (!session) {
      const sessionId = generateId("ses");
      const trafficSource = classifyTrafficSource(
        data.referrer,
        data.utmMedium,
        data.utmSource,
        website.domain
      );
      await db.execute(
        `INSERT INTO visitor_sessions (
          id, website_id, visitor_hash, session_token, is_returning,
          entry_page, exit_page, referrer, traffic_source,
          utm_source, utm_medium, utm_campaign,
          device_type, browser, os, country, city, started_at, last_seen_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
        [
          sessionId,
          website.id,
          visitorHash,
          data.sessionToken,
          data.isReturning ? 1 : 0,
          data.path,
          data.path,
          data.referrer || null,
          trafficSource,
          data.utmSource || null,
          data.utmMedium || null,
          data.utmCampaign || null,
          deviceType,
          browser,
          os,
          country,
          city,
          nowIso,
          nowIso,
        ]
      );
      session = { id: sessionId, active_engagement_seconds: 0, duration_seconds: 0 };
    } else {
      await db.execute(
        "UPDATE visitor_sessions SET last_seen_at = $1, exit_page = $2 WHERE id = $3",
        [nowIso, data.path, session.id]
      );
    }

    if (data.type === "pageview") {
      const pvId = data.pageViewId || generateId("pv");
      await db.execute(
        `INSERT INTO page_views (id, website_id, session_id, visitor_hash, path, title, referrer, viewed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          pvId,
          website.id,
          session.id,
          visitorHash,
          data.path,
          data.title || null,
          data.referrer || null,
          nowIso,
        ]
      );
      return NextResponse.json(
        { ok: true, pageViewId: pvId, sessionId: session.id },
        { headers: CORS_HEADERS }
      );
    }

    if (data.type === "engagement") {
      const activeAdd = Math.round(data.activeTimeSeconds || 0);
      const scroll = Math.round(data.maxScrollDepth || 0);
      const duration = Math.round(data.durationSeconds || 0);

      if (data.pageViewId) {
        await db.execute(
          `UPDATE page_views
           SET active_time_seconds = active_time_seconds + $1,
               max_scroll_depth = CASE WHEN $2 > max_scroll_depth THEN $2 ELSE max_scroll_depth END,
               is_exit = CASE WHEN $3 = 1 THEN 1 ELSE is_exit END
           WHERE id = $4 AND website_id = $5`,
          [activeAdd, scroll, data.isExit ? 1 : 0, data.pageViewId, website.id]
        );
      }

      await db.execute(
        `UPDATE visitor_sessions
         SET active_engagement_seconds = active_engagement_seconds + $1,
             duration_seconds = CASE WHEN $2 > duration_seconds THEN $2 ELSE duration_seconds END,
             last_seen_at = $3,
             exit_page = $4
         WHERE id = $5`,
        [activeAdd, duration, nowIso, data.path, session.id]
      );

      return NextResponse.json({ ok: true }, { headers: CORS_HEADERS });
    }

    if (data.type === "event") {
      const evId = generateId("evt");
      await db.execute(
        `INSERT INTO events (
          id, website_id, session_id, visitor_hash, path, event_name,
          event_category, section_name, element_label, element_type, metadata_json, occurred_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          evId,
          website.id,
          session.id,
          visitorHash,
          data.path,
          data.eventName || "custom_event",
          data.eventCategory || "interaction",
          data.sectionName || null,
          data.elementLabel || null,
          data.elementType || null,
          data.metadata ? JSON.stringify(data.metadata) : null,
          nowIso,
        ]
      );
      return NextResponse.json({ ok: true, eventId: evId }, { headers: CORS_HEADERS });
    }

    if (data.type === "conversion" && data.conversionType) {
      const cvId = generateId("cnv");
      await db.execute(
        `INSERT INTO conversions (
          id, website_id, session_id, visitor_hash, path, conversion_type,
          form_id, label, metadata_json, occurred_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          cvId,
          website.id,
          session.id,
          visitorHash,
          data.path,
          data.conversionType,
          data.formId || null,
          data.elementLabel || null,
          data.metadata ? JSON.stringify(data.metadata) : null,
          nowIso,
        ]
      );
      return NextResponse.json(
        { ok: true, conversionId: cvId },
        { headers: CORS_HEADERS }
      );
    }

    return NextResponse.json({ ok: true }, { headers: CORS_HEADERS });
  } catch {
    return NextResponse.json(
      { error: "Failed to process tracking event" },
      { status: 400, headers: CORS_HEADERS }
    );
  }
}
