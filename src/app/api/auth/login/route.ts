import { NextResponse } from "next/server";
import { hashPassword, setSessionCookie, type SessionUser, type UserRole } from "@/lib/auth";
import { generateId } from "@/lib/crypto";
import { getDb } from "@/lib/db";

export async function POST() {
  try {
    const db = getDb();
    let user = await db.queryOne<{
      id: string;
      email: string;
      name: string;
      role: UserRole;
      client_id: string | null;
    }>(
      "SELECT id, email, name, role, client_id FROM users ORDER BY created_at ASC LIMIT 1"
    );

    if (!user) {
      const id = generateId("usr");
      const email = "adeshyadavkads@gmail.com";
      const name = "Adesh";
      const passwordHash = await hashPassword("kads-quick-access");
      await db.execute(
        `INSERT INTO users (id, email, name, password_hash, role, client_id)
         VALUES ($1, $2, $3, $4, 'agency_admin', NULL)`,
        [id, email, name, passwordHash]
      );
      user = {
        id,
        email,
        name,
        role: "agency_admin",
        client_id: null,
      };
    }

    const sessionUser: SessionUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      client_id: user.client_id,
    };

    await setSessionCookie(sessionUser);
    return NextResponse.json({ user: sessionUser });
  } catch (err) {
    console.error("[KADS /api/auth/login Error]", err);
    return NextResponse.json(
      { error: "Could not enter workspace. Check database configuration." },
      { status: 500 }
    );
  }
}
