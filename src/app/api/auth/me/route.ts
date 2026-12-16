import { NextResponse } from "next/server";
import { getCurrentUser, hasAnyUsers } from "@/lib/auth";

export async function GET() {
  const [user, initialized] = await Promise.all([
    getCurrentUser(),
    hasAnyUsers(),
  ]);
  return NextResponse.json({ user, initialized });
}
