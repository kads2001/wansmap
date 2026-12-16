import { google } from "googleapis";
import { decryptSecret, encryptSecret, generateId } from "./crypto";
import { getDb } from "./db";

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
}

export function createOAuth2Client(origin?: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ||
    `${origin || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/integrations/google/callback`;

  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

export async function getAuthorizedGoogleClient(websiteId: string) {
  if (!isGoogleOAuthConfigured()) {
    return null;
  }

  const db = getDb();
  const integration = await db.queryOne<{
    id: string;
    encrypted_tokens: string | null;
    account_email: string | null;
    status: string;
  }>(
    "SELECT id, encrypted_tokens, account_email, status FROM analytics_integrations WHERE website_id = $1 AND provider = 'google_oauth'",
    [websiteId]
  );

  if (!integration || !integration.encrypted_tokens || integration.status !== "connected") {
    return null;
  }

  const tokens = JSON.parse(decryptSecret(integration.encrypted_tokens));
  const oauth2 = createOAuth2Client();
  oauth2.setCredentials(tokens);

  oauth2.on("tokens", async (newTokens) => {
    const merged = { ...tokens, ...newTokens };
    await db.execute(
      "UPDATE analytics_integrations SET encrypted_tokens = $1, updated_at = $2 WHERE id = $3",
      [encryptSecret(JSON.stringify(merged)), new Date().toISOString(), integration.id]
    );
  });

  return { oauth2, accountEmail: integration.account_email };
}

export async function saveGoogleTokens(input: {
  websiteId: string;
  tokens: Record<string, unknown>;
  accountEmail?: string | null;
}) {
  const db = getDb();
  const encrypted = encryptSecret(JSON.stringify(input.tokens));
  const now = new Date().toISOString();

  const existing = await db.queryOne<{ id: string }>(
    "SELECT id FROM analytics_integrations WHERE website_id = $1 AND provider = 'google_oauth'",
    [input.websiteId]
  );

  if (existing) {
    await db.execute(
      `UPDATE analytics_integrations
       SET status = 'connected', account_email = $1, encrypted_tokens = $2, updated_at = $3
       WHERE id = $4`,
      [input.accountEmail || null, encrypted, now, existing.id]
    );
  } else {
    await db.execute(
      `INSERT INTO analytics_integrations (id, website_id, provider, status, account_email, encrypted_tokens, updated_at)
       VALUES ($1, $2, 'google_oauth', 'connected', $3, $4, $5)`,
      [generateId("int"), input.websiteId, input.accountEmail || null, encrypted, now]
    );
  }
}
