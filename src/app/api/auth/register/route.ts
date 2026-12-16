import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getCurrentUser,
  hasAnyUsers,
  registerUser,
  setSessionCookie,
} from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  role: z.enum(["agency_admin", "agency_member", "client_viewer"]).optional(),
  client_id: z.string().nullable().optional(),
});

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`auth:register:${ip}`, 5, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again shortly." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid registration data", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const anyUsers = await hasAnyUsers();
    const currentUser = await getCurrentUser();

    // After the first admin is created, only an agency_admin can create additional users
    // unless ALLOW_OPEN_REGISTRATION=true is explicitly set.
    if (
      anyUsers &&
      process.env.ALLOW_OPEN_REGISTRATION !== "true" &&
      currentUser?.role !== "agency_admin"
    ) {
      return NextResponse.json(
        { error: "Registration is restricted to agency administrators." },
        { status: 403 }
      );
    }

    const user = await registerUser({
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
      role: currentUser?.role === "agency_admin" ? parsed.data.role : undefined,
      client_id:
        currentUser?.role === "agency_admin" ? parsed.data.client_id : null,
    });

    if (!currentUser) {
      await setSessionCookie(user);
    }

    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Registration failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
