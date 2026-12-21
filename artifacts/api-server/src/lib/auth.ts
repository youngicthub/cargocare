import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt } from "drizzle-orm";
import { db, adminSessionsTable, adminsTable } from "../../../../lib/db/src/index.js";

const scrypt = promisify(scryptCallback);
const SESSION_COOKIE = "cargocare_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const hashSessionToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derivedKey.toString("hex")}`;
}

export async function verifyPassword(password: string, storedHash: string) {
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;

  const derivedKey = (await scrypt(password, salt, 64)) as Buffer;
  const expectedKey = Buffer.from(expectedHex, "hex");
  return (
    expectedKey.length === derivedKey.length &&
    timingSafeEqual(expectedKey, derivedKey)
  );
}

export async function createAdminSession(adminId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(adminSessionsTable).values({
    adminId,
    tokenHash: hashSessionToken(token),
    expiresAt,
  });
  return { token, expiresAt };
}

export async function getAdminFromToken(token: string | undefined) {
  if (!token) return null;

  const tokenHash = hashSessionToken(token);
  const [session] = await db
    .select({
      admin: adminsTable,
      session: adminSessionsTable,
    })
    .from(adminSessionsTable)
    .innerJoin(adminsTable, eq(adminSessionsTable.adminId, adminsTable.id))
    .where(
      and(
        eq(adminSessionsTable.tokenHash, tokenHash),
        gt(adminSessionsTable.expiresAt, new Date()),
      ),
    )
    .limit(1);

  return session?.admin ?? null;
}

export async function getAdminFromRequest(req: {
  cookies?: Record<string, string | undefined>;
}) {
  return getAdminFromToken(req.cookies?.[SESSION_COOKIE]);
}

export async function revokeAdminSession(token: string | undefined) {
  if (!token) return;
  await db
    .delete(adminSessionsTable)
    .where(eq(adminSessionsTable.tokenHash, hashSessionToken(token)));
}

export function setSessionCookie(
  res: {
    cookie: (
      name: string,
      value: string,
      options: {
        httpOnly: boolean;
        sameSite: "lax" | "none";
        secure: boolean;
        maxAge: number;
        path: string;
      },
    ) => void;
  },
  token: string,
) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: process.env.FRONTEND_ORIGINS ? "none" : "lax",
    secure: process.env.NODE_ENV === "production" || Boolean(process.env.FRONTEND_ORIGINS),
    maxAge: SESSION_TTL_MS,
    path: "/",
  });
}

export function clearSessionCookie(res: { clearCookie: (name: string, options: { path: string }) => void }) {
  res.clearCookie(SESSION_COOKIE, { path: "/" });
}

export { SESSION_COOKIE };

export async function ensureDefaultAdmin() {
  const username = (process.env.DEFAULT_ADMIN_USERNAME ?? "admin").trim().toLowerCase();
  const password = process.env.DEFAULT_ADMIN_PASSWORD ?? "123456@admin";
  if (!username || !password) throw new Error("Default admin credentials are invalid.");

  const [existing] = await db
    .select({ id: adminsTable.id })
    .from(adminsTable)
    .where(eq(adminsTable.username, username))
    .limit(1);

  if (!existing) {
    await db.insert(adminsTable).values({
      username,
      passwordHash: await hashPassword(password),
    });
  }
}