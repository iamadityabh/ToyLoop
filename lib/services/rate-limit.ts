import { ServiceError } from "./errors";
type Bucket = { count: number; expires: number };
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 2048;
export function enforceRateLimit(request: Request, scope: string, limit: number, windowMs = 60000) {
  const now = Date.now();
  // Only trust proxy headers when deployment explicitly configures a trusted proxy.
  const client = process.env.TRUST_PROXY_HEADERS === "true"
    ? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 100) || "unknown"
    : "local";
  const key = scope + ":" + client;
  let bucket = buckets.get(key);
  if (!bucket || bucket.expires <= now) {
    if (buckets.size >= MAX_BUCKETS) {
      for (const [id, value] of buckets) if (value.expires <= now) buckets.delete(id);
      if (buckets.size >= MAX_BUCKETS && !buckets.has(key)) throw new ServiceError(429, "Too many requests. Try again later.");
    }
    bucket = { count: 0, expires: now + windowMs };
    buckets.set(key, bucket);
  }
  if (bucket.count >= limit) throw new ServiceError(429, "Too many requests. Try again later.");
  bucket.count++;
}
