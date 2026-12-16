import { NextResponse } from "next/server";
import { z } from "zod";
import { canAccessWebsite, getCurrentUser, isAgencyRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateTrackingId } from "@/lib/crypto";

const updateWebsiteSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  url: z.string().url().optional(),
  status: z.enum(["active", "archived"]).optional(),
  consent_mode: z.enum(["strict", "balanced"]).optional(),
  data_retention_days: z.number().int().min(30).max(3650).optional(),
  ga4_property_id: z.string().max(64).optional().or(z.literal("")),
  gsc_site_url: z.string().max(255).optional().or(z.literal("")),
  regenerate_tracking_id: z.boolean().optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  if (!(await canAccessWebsite(user, id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const website = await db.queryOne(
    `SELECT w.*, c.name AS client_name, c.company AS client_company
     FROM websites w
     JOIN clients c ON c.id = w.client_id
     WHERE w.id = $1`,
    [id]
  );
  if (!website) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ website });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await context.params;
  const body = await req.json();
  const parsed = updateWebsiteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid website update" }, { status: 400 });
  }

  const db = getDb();
  const existing = await db.queryOne<{
    name: string;
    url: string;
    domain: string;
    tracking_id: string;
    status: string;
    consent_mode: string;
    data_retention_days: number;
    ga4_property_id: string | null;
    gsc_site_url: string | null;
  }>(
    "SELECT name, url, domain, tracking_id, status, consent_mode, data_retention_days, ga4_property_id, gsc_site_url FROM websites WHERE id = $1",
    [id]
  );
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let nextUrl = String(existing.url);
  let nextDomain = String(existing.domain);
  if (parsed.data.url) {
    const u = new URL(parsed.data.url);
    nextUrl = u.origin + (u.pathname === "/" ? "" : u.pathname);
    nextDomain = u.hostname.replace(/^www\./, "");
  }

  const nextTrackingId = parsed.data.regenerate_tracking_id
    ? generateTrackingId()
    : String(existing.tracking_id);

  await db.execute(
    `UPDATE websites
     SET name = $1, url = $2, domain = $3, tracking_id = $4, status = $5,
         consent_mode = $6, data_retention_days = $7, ga4_property_id = $8,
         gsc_site_url = $9, updated_at = $10
     WHERE id = $11`,
    [
      parsed.data.name ?? existing.name,
      nextUrl,
      nextDomain,
      nextTrackingId,
      parsed.data.status ?? existing.status,
      parsed.data.consent_mode ?? existing.consent_mode,
      parsed.data.data_retention_days ?? existing.data_retention_days,
      parsed.data.ga4_property_id !== undefined
        ? parsed.data.ga4_property_id || null
        : existing.ga4_property_id,
      parsed.data.gsc_site_url !== undefined
        ? parsed.data.gsc_site_url || null
        : existing.gsc_site_url,
      new Date().toISOString(),
      id,
    ]
  );

  const website = await db.queryOne("SELECT * FROM websites WHERE id = $1", [id]);
  return NextResponse.json({ website });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "agency_admin") {
    return NextResponse.json({ error: "Admin role required" }, { status: 403 });
  }
  const { id } = await context.params;
  const db = getDb();
  await db.execute("DELETE FROM websites WHERE id = $1", [id]);
  return NextResponse.json({ ok: true });
}
