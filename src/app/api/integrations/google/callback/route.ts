import { NextResponse } from "next/server";
import { google } from "googleapis";
import { createOAuth2Client, saveGoogleTokens } from "@/lib/google";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const websiteId = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  if (error) {
    return NextResponse.redirect(
      new URL(`/dashboard/websites/${websiteId || ""}?google_error=${encodeURIComponent(error)}`, url.origin)
    );
  }

  if (!code || !websiteId) {
    return NextResponse.redirect(
      new URL("/dashboard?google_error=missing_code", url.origin)
    );
  }

  try {
    const oauth2 = createOAuth2Client(url.origin);
    const { tokens } = await oauth2.getToken(code);
    oauth2.setCredentials(tokens);

    let accountEmail: string | null = null;
    try {
      const oauth2Api = google.oauth2({ version: "v2", auth: oauth2 });
      const info = await oauth2Api.userinfo.get();
      accountEmail = info.data.email || null;
    } catch {
      // email is optional
    }

    await saveGoogleTokens({
      websiteId,
      tokens: tokens as Record<string, unknown>,
      accountEmail,
    });

    return NextResponse.redirect(
      new URL(`/dashboard/websites/${websiteId}?google_connected=1`, url.origin)
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "oauth_failed";
    return NextResponse.redirect(
      new URL(`/dashboard/websites/${websiteId}?google_error=${encodeURIComponent(msg)}`, url.origin)
    );
  }
}
