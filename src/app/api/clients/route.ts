import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isAgencyRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateId } from "@/lib/crypto";

const createClientSchema = z.object({
  name: z.string().min(2).max(120),
  company: z.string().min(2).max(160),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().max(40).optional().or(z.literal("")),
  industry: z.string().max(80).optional().or(z.literal("")),
  notes: z.string().max(2000).optional().or(z.literal("")),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const clients = isAgencyRole(user)
    ? await db.query(
        `SELECT c.*,
                (SELECT COUNT(*) FROM websites w WHERE w.client_id = c.id AND w.status = 'active') AS website_count
         FROM clients c
         ORDER BY c.created_at DESC`
      )
    : await db.query(
        `SELECT c.*,
                (SELECT COUNT(*) FROM websites w WHERE w.client_id = c.id AND w.status = 'active') AS website_count
         FROM clients c
         WHERE c.id = $1
         ORDER BY c.created_at DESC`,
        [user.client_id]
      );

  return NextResponse.json({ clients });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAgencyRole(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = createClientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid client data", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = getDb();
  const id = generateId("cli");
  await db.execute(
    `INSERT INTO clients (id, name, company, email, phone, industry, notes, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      id,
      parsed.data.name.trim(),
      parsed.data.company.trim(),
      parsed.data.email || null,
      parsed.data.phone || null,
      parsed.data.industry || null,
      parsed.data.notes || null,
      user.id,
    ]
  );

  const client = await db.queryOne("SELECT * FROM clients WHERE id = $1", [id]);
  return NextResponse.json({ client }, { status: 201 });
}
