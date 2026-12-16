import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { hashPassword, setSessionCookie, type UserRole } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const resetSchema = z.object({
  email: z.string().email(),
  code: z.string().trim().min(6).max(16),
  newPassword: z.string().min(8).max(128),
});

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`auth:reset:${ip}`, 10, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many reset attempts. Please try again later." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide a valid email, 6-digit code, and password (8+ chars)." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const db = getDb();
    const user = await db.queryOne<{
      id: string;
      email: string;
      name: string;
      role: UserRole;
      client_id: string | null;
    }>("SELECT id, email, name, role, client_id FROM users WHERE email = $1", [
      email,
    ]);

    if (!user) {
      return NextResponse.json(
        { error: "Invalid or expired reset code." },
        { status: 400 }
      );
    }

    const tokenHash = crypto
      .createHash("sha256")
      .update(`${user.id}:${parsed.data.code}`)
      .digest("hex");

    const resetRow = await db.queryOne<{ id: string; expires_at: string }>(
      `SELECT id, expires_at FROM password_resets
       WHERE user_id = $1 AND token_hash = $2 AND used_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [user.id, tokenHash]
    );

    if (!resetRow || new Date(resetRow.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { error: "Invalid or expired reset code." },
        { status: 400 }
      );
    }

    const newHash = await hashPassword(parsed.data.newPassword);
    await db.execute("UPDATE users SET password_hash = $1 WHERE id = $2", [
      newHash,
      user.id,
    ]);
    await db.execute("UPDATE password_resets SET used_at = $1 WHERE id = $2", [
      new Date().toISOString(),
      resetRow.id,
    ]);

    await setSessionCookie(user);
    return NextResponse.json({ ok: true, user });
  } catch {
    return NextResponse.json(
      { error: "Could not reset password." },
      { status: 500 }
    );
  }
}
