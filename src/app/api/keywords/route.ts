import { NextResponse } from "next/server";
import { z } from "zod";
import { canAccessWebsite, getCurrentUser, isAgencyRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateId } from "@/lib/crypto";

const addKeywordSchema = z.object({
  websiteId: z.string().min(1),
  keyword: z.string().min(1).max(200),
  targetUrl: z.string().max(500).optional().or(z.literal("")),
});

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
  const keywords = await db.query(
    "SELECT * FROM keywords WHERE website_id = $1 ORDER BY created_at DESC",
    [websiteId]
  );

  const gscIntegration = await db.queryOne<{ status: string }>(
    "SELECT status FROM analytics_integrations WHERE website_id = $1 AND provider = 'google_oauth'",
    [websiteId]
  );

  return NextResponse.json({
    keywords,
    externalRankProvider: {
      connected: Boolean(process.env.RANK_TRACKER_API_KEY),
      providerName: process.env.RANK_TRACKER_PROVIDER || "Not configured",
      gscConnected: gscIntegration?.status === "connected",
    },
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const parsed = addKeywordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid keyword data" }, { status: 400 });
  }

  const db = getDb();
  const id = generateId("kw");
  await db.execute(
    `INSERT INTO keywords (id, website_id, keyword, target_url, provider)
     VALUES ($1, $2, $3, $4, 'manual')`,
    [
      id,
      parsed.data.websiteId,
      parsed.data.keyword.trim(),
      parsed.data.targetUrl || null,
    ]
  );

  const keyword = await db.queryOne("SELECT * FROM keywords WHERE id = $1", [id]);
  return NextResponse.json({ keyword }, { status: 201 });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const db = getDb();
  await db.execute("DELETE FROM keywords WHERE id = $1", [id]);
  return NextResponse.json({ ok: true });
}
