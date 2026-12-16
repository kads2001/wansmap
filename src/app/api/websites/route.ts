import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isAgencyRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateId, generateTrackingId } from "@/lib/crypto";
import { assertSafePublicUrl } from "@/lib/security";

const createWebsiteSchema = z.object({
  client_id: z.string().min(1),
  name: z.string().min(2).max(120),
  url: z.string().url(),
  consent_mode: z.enum(["strict", "balanced"]).optional(),
  data_retention_days: z.number().int().min(30).max(3650).optional(),
  ga4_property_id: z.string().max(64).optional().or(z.literal("")),
  gsc_site_url: z.string().max(255).optional().or(z.literal("")),
});

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const clientId = url.searchParams.get("clientId");
  const db = getDb();

  let sql = `
    SELECT w.*, c.name AS client_name, c.company AS client_company,
      (SELECT COUNT(*) FROM visitor_sessions s WHERE s.website_id = w.id) AS total_sessions,
      (SELECT COUNT(*) FROM page_views p WHERE p.website_id = w.id) AS total_pageviews,
      (SELECT COUNT(*) FROM conversions cv WHERE cv.website_id = w.id AND cv.conversion_type IN ('form_submit', 'form_success', 'phone_click', 'whatsapp_click', 'email_click', 'appointment_click')) AS total_conversions,
      (SELECT sa.overall_score FROM seo_audits sa WHERE sa.website_id = w.id ORDER BY sa.created_at DESC LIMIT 1) AS latest_seo_score
    FROM websites w
    JOIN clients c ON c.id = w.client_id
  `;
  const params: string[] = [];

  if (!isAgencyRole(user)) {
    sql += " WHERE w.client_id = $1";
    params.push(user.client_id || "");
  } else if (clientId) {
    sql += " WHERE w.client_id = $1";
    params.push(clientId);
  }

  sql += " ORDER BY w.created_at DESC";
  const websites = await db.query(sql, params);
  return NextResponse.json({ websites });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = createWebsiteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid website data", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = getDb();
  const client = await db.queryOne("SELECT id FROM clients WHERE id = $1", [
    parsed.data.client_id,
  ]);
  if (!client) {
    return NextResponse.json({ error: "Client not found" }, { status: 404 });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = await assertSafePublicUrl(parsed.data.url);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid or restricted URL" },
      { status: 400 }
    );
  }
  const normalizedUrl = parsedUrl.origin + (parsedUrl.pathname === "/" ? "" : parsedUrl.pathname);
  const domain = parsedUrl.hostname.replace(/^www\./, "");
  const id = generateId("web");
  const trackingId = generateTrackingId();

  await db.execute(
    `INSERT INTO websites (id, client_id, name, url, domain, tracking_id, consent_mode, data_retention_days, ga4_property_id, gsc_site_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      id,
      parsed.data.client_id,
      parsed.data.name.trim(),
      normalizedUrl,
      domain,
      trackingId,
      parsed.data.consent_mode || "balanced",
      parsed.data.data_retention_days || 365,
      parsed.data.ga4_property_id || null,
      parsed.data.gsc_site_url || null,
    ]
  );

  const website = await db.queryOne("SELECT * FROM websites WHERE id = $1", [id]);
  return NextResponse.json({ website }, { status: 201 });
}
