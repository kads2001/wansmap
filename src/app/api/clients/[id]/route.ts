import { NextResponse } from "next/server";
import { z } from "zod";
import { canAccessClient, getCurrentUser, isAgencyRole } from "@/lib/auth";
import { getDb } from "@/lib/db";

const updateClientSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  company: z.string().min(2).max(160).optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().max(40).optional().or(z.literal("")),
  industry: z.string().max(80).optional().or(z.literal("")),
  notes: z.string().max(2000).optional().or(z.literal("")),
  status: z.enum(["active", "archived"]).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  if (!(await canAccessClient(user, id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const db = getDb();
  const client = await db.queryOne("SELECT * FROM clients WHERE id = $1", [id]);
  if (!client) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ client });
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
  const parsed = updateClientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  }

  const db = getDb();
  const existing = await db.queryOne<{
    name: string;
    company: string;
    email: string | null;
    phone: string | null;
    industry: string | null;
    notes: string | null;
    status: string;
  }>("SELECT name, company, email, phone, industry, notes, status FROM clients WHERE id = $1", [id]);
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await db.execute(
    `UPDATE clients
     SET name = $1, company = $2, email = $3, phone = $4, industry = $5, notes = $6, status = $7, updated_at = $8
     WHERE id = $9`,
    [
      parsed.data.name ?? existing.name,
      parsed.data.company ?? existing.company,
      parsed.data.email !== undefined ? parsed.data.email || null : existing.email,
      parsed.data.phone !== undefined ? parsed.data.phone || null : existing.phone,
      parsed.data.industry !== undefined ? parsed.data.industry || null : existing.industry,
      parsed.data.notes !== undefined ? parsed.data.notes || null : existing.notes,
      parsed.data.status ?? existing.status,
      new Date().toISOString(),
      id,
    ]
  );

  const client = await db.queryOne("SELECT * FROM clients WHERE id = $1", [id]);
  return NextResponse.json({ client });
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
  await db.execute("DELETE FROM clients WHERE id = $1", [id]);
  return NextResponse.json({ ok: true });
}
