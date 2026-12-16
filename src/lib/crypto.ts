import crypto from "node:crypto";

function getRawSecret(): string {
  const secret = process.env.ENCRYPTION_SECRET || process.env.AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("ENCRYPTION_SECRET or AUTH_SECRET must be set in production");
    }
    return "kads-digital-dev-encryption-key-change-in-prod";
  }
  return secret;
}

function getAesKey(): Buffer {
  return crypto.createHash("sha256").update(getRawSecret()).digest();
}

/**
 * Encrypts sensitive payloads (such as Google OAuth refresh/access tokens)
 * using AES-256-GCM before storing them in the database.
 */
export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const key = getAesKey();
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(ciphertext: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted token format");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const data = Buffer.from(dataB64, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", getAesKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

/**
 * Privacy-conscious visitor hash: combines site ID, IP, User-Agent, and a
 * rotating monthly salt so raw IPs are never stored in analytics tables.
 */
export function computeVisitorHash(
  websiteId: string,
  ip: string,
  userAgent: string,
  visitorSeed?: string
): string {
  const monthBucket = new Date().toISOString().slice(0, 7);
  const input = `${websiteId}|${ip}|${userAgent}|${visitorSeed || ""}|${monthBucket}`;
  return crypto
    .createHmac("sha256", getRawSecret())
    .update(input)
    .digest("hex")
    .slice(0, 24);
}

export function generateId(prefix = ""): string {
  const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  return prefix ? `${prefix}_${rand}` : rand;
}

export function generateTrackingId(): string {
  return `kads_${crypto.randomBytes(6).toString("hex")}`;
}
