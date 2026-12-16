import { NextResponse } from "next/server";
import { getCurrentUser, hasAnyUsers } from "@/lib/auth";

export async function GET() {
  try {
    const [user, initialized] = await Promise.all([
      getCurrentUser(),
      hasAnyUsers(),
    ]);
    return NextResponse.json({ user, initialized });
  } catch (err) {
    console.error("[KADS /api/auth/me Error]", err);
    return NextResponse.json(
      { user: null, initialized: false, dbError: "Database connection failed" },
      { status: 500 }
    );
  }
}
