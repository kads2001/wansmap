import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { generateId } from "@/lib/crypto";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const forgotSchema = z.object({
  email: z.string().email(),
});

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`auth:forgot:${ip}`, 5, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many reset requests. Please try again in 15 minutes." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = forgotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid work email address." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const db = getDb();
    const user = await db.queryOne<{ id: string; email: string }>(
      "SELECT id, email FROM users WHERE email = $1",
      [email]
    );

    let devResetCode: string | undefined;

    if (user) {
      // Generate a 6-digit numeric reset code, valid for 15 minutes
      const code = String(crypto.randomInt(100000, 999999));
      const tokenHash = crypto
        .createHash("sha256")
        .update(`${user.id}:${code}`)
        .digest("hex");
      const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();

      // Invalidate any previous unused codes for this user
      await db.execute(
        "UPDATE password_resets SET used_at = $1 WHERE user_id = $2 AND used_at IS NULL",
        [new Date().toISOString(), user.id]
      );

      await db.execute(
        `INSERT INTO password_resets (id, user_id, token_hash, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [generateId("rst"), user.id, tokenHash, expiresAt]
      );

      console.info(`[KADS Auth] Password reset code for ${user.email}: ${code}`);
      if (process.env.NODE_ENV !== "production") {
        devResetCode = code;
      }
    }

    // Always return a generic success response to prevent email enumeration
    return NextResponse.json({
      ok: true,
      message:
        "If an account exists for that email, a 6-digit reset code has been generated (valid for 15 minutes).",
      ...(devResetCode ? { devResetCode } : {}),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not process password reset request." },
      { status: 500 }
    );
  }
}
