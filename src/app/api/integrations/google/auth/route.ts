import { NextResponse } from "next/server";
import { canAccessWebsite, getCurrentUser, isAgencyRole } from "@/lib/auth";
import { createOAuth2Client, isGoogleOAuthConfigured } from "@/lib/google";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const url = new URL(req.url);
  const websiteId = url.searchParams.get("websiteId");
  if (!websiteId) {
    return NextResponse.json({ error: "websiteId is required" }, { status: 400 });
  }
  if (!(await canAccessWebsite(user, websiteId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        error:
          "Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your environment variables.",
      },
      { status: 400 }
    );
  }

  const oauth2 = createOAuth2Client(url.origin);
  const authUrl = oauth2.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: [
      "https://www.googleapis.com/auth/userinfo.email",
      "https://www.googleapis.com/auth/analytics.readonly",
      "https://www.googleapis.com/auth/webmasters.readonly",
    ],
    state: websiteId,
  });

  return NextResponse.json({ configured: true, authUrl });
}
