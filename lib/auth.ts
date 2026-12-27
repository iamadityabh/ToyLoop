import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "toyloop_admin";
const TTL = 8 * 60 * 60;
function equal(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
function sign(value: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must contain at least 32 characters");
  return createHmac("sha256", secret).update(value).digest("base64url");
}
export function validPassword(password: string) {
  const expected = process.env.ADMIN_PASSWORD;
  return Boolean(expected && equal(password, expected));
}
export async function isAdmin() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return false;
  const [expiry, signature, extra] = token.split(".");
  if (!expiry || !signature || extra || !/^\d+$/.test(expiry) || Number(expiry) <= Date.now()) return false;
  try { return equal(signature, sign(expiry)); } catch { return false; }
}
export async function startSession() {
  const expiry = String(Date.now() + TTL * 1000);
  (await cookies()).set(COOKIE, `${expiry}.${sign(expiry)}`, {
    httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production",
    path: "/", maxAge: TTL
  });
}
export async function endSession() { (await cookies()).delete(COOKIE); }

// Browser writes must originate from this application.
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") !== "cross-site";
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}
