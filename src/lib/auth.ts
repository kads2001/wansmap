import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { getDb } from "./db";
import { generateId } from "./crypto";

export type UserRole = "agency_admin" | "agency_member" | "client_viewer";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  client_id: string | null;
}

const SESSION_COOKIE = "kads_session";

const DUMMY_BCRYPT_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKcEeO9M4nQ6C5u4cQ8bH7G4yK6cM5zV6c7xW";

function getJwtKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET environment variable must be set in production");
    }
    return new TextEncoder().encode("kads-digital-dev-jwt-secret-please-set-in-env");
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    client_id: user.client_id,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtKey());
    if (!payload.sub || !payload.email || !payload.role) return null;
    return {
      id: String(payload.sub),
      email: String(payload.email),
      name: String(payload.name || ""),
      role: payload.role as UserRole,
      client_id: payload.client_id ? String(payload.client_id) : null,
    };
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function setSessionCookie(user: SessionUser): Promise<void> {
  const token = await createSessionToken(user);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export async function hasAnyUsers(): Promise<boolean> {
  const db = getDb();
  const row = await db.queryOne<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM users"
  );
  return Number(row?.cnt ?? 0) > 0;
}

export async function registerUser(input: {
  email: string;
  name: string;
  password: string;
  role?: UserRole;
  client_id?: string | null;
}): Promise<SessionUser> {
  const db = getDb();
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await db.queryOne<{ id: string }>(
    "SELECT id FROM users WHERE email = $1",
    [normalizedEmail]
  );
  if (existing) {
    throw new Error("An account with this email already exists.");
  }

  const anyUsers = await hasAnyUsers();
  const role: UserRole = anyUsers ? input.role || "agency_member" : "agency_admin";
  const id = generateId("usr");
  const passwordHash = await hashPassword(input.password);

  await db.execute(
    `INSERT INTO users (id, email, name, password_hash, role, client_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, normalizedEmail, input.name.trim(), passwordHash, role, input.client_id ?? null]
  );

  return {
    id,
    email: normalizedEmail,
    name: input.name.trim(),
    role,
    client_id: input.client_id ?? null,
  };
}

export async function authenticateUser(
  email: string,
  password: string
): Promise<SessionUser | null> {
  const db = getDb();
  const row = await db.queryOne<{
    id: string;
    email: string;
    name: string;
    password_hash: string;
    role: UserRole;
    client_id: string | null;
  }>("SELECT id, email, name, password_hash, role, client_id FROM users WHERE email = $1", [
    email.trim().toLowerCase(),
  ]);
  if (!row) {
    await verifyPassword(password, DUMMY_BCRYPT_HASH);
    return null;
  }
  const ok = await verifyPassword(password, row.password_hash);
  if (!ok) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    client_id: row.client_id,
  };
}

export function isAgencyRole(user: SessionUser): boolean {
  return user.role === "agency_admin" || user.role === "agency_member";
}

export async function canAccessClient(
  user: SessionUser,
  clientId: string
): Promise<boolean> {
  if (isAgencyRole(user)) return true;
  return user.client_id === clientId;
}

export async function canAccessWebsite(
  user: SessionUser,
  websiteId: string
): Promise<boolean> {
  if (isAgencyRole(user)) return true;
  const db = getDb();
  const site = await db.queryOne<{ client_id: string }>(
    "SELECT client_id FROM websites WHERE id = $1",
    [websiteId]
  );
  if (!site) return false;
  return user.client_id === site.client_id;
}
