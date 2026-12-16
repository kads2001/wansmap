import { NextResponse } from "next/server";
import { z } from "zod";
import { canAccessWebsite, getCurrentUser, isAgencyRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateId } from "@/lib/crypto";

const createTaskSchema = z.object({
  websiteId: z.string().min(1),
  title: z.string().min(2).max(200),
  category: z.string().min(1).max(60),
  priority: z.enum(["critical", "high", "medium", "low"]).default("medium"),
  suggestionText: z.string().min(2).max(2000),
  source: z.enum(["ai_assistant", "audit", "manual"]).default("ai_assistant"),
});

const patchTaskSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["pending", "completed"]),
});

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const websiteId = url.searchParams.get("websiteId");
  if (!websiteId) return NextResponse.json({ error: "websiteId required" }, { status: 400 });
  if (!(await canAccessWebsite(user, websiteId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const tasks = await db.query(
    "SELECT * FROM seo_tasks WHERE website_id = $1 ORDER BY created_at DESC",
    [websiteId]
  );
  return NextResponse.json({ tasks });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid task" }, { status: 400 });

  const db = getDb();
  const id = generateId("tsk");
  await db.execute(
    `INSERT INTO seo_tasks (id, website_id, title, category, priority, suggestion_text, source, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')`,
    [
      id,
      parsed.data.websiteId,
      parsed.data.title,
      parsed.data.category,
      parsed.data.priority,
      parsed.data.suggestionText,
      parsed.data.source,
    ]
  );
  const task = await db.queryOne("SELECT * FROM seo_tasks WHERE id = $1", [id]);
  return NextResponse.json({ task }, { status: 201 });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const parsed = patchTaskSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid update" }, { status: 400 });

  const db = getDb();
  await db.execute(
    "UPDATE seo_tasks SET status = $1, completed_at = $2 WHERE id = $3",
    [
      parsed.data.status,
      parsed.data.status === "completed" ? new Date().toISOString() : null,
      parsed.data.id,
    ]
  );
  return NextResponse.json({ ok: true });
}
