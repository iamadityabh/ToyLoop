import { z } from "zod";
import { isAdmin, sameOrigin } from "../auth";
import { ServiceError } from "./errors";
import { enforceRateLimit } from "./rate-limit";
import { reportError } from "../monitoring/report";
export type RouteContext = { params: Promise<{ id: string }> };
export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  if (Number(request.headers.get("content-length") ?? 0) > 16000) throw new ServiceError(413, "Request too large");
  const body = await request.text();
  if (body.length > 16000) throw new ServiceError(413, "Request too large");
  let json: unknown;
  try { json = JSON.parse(body); } catch { throw new ServiceError(400, "Invalid JSON"); }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new ServiceError(400, parsed.error.issues[0]?.message ?? "Invalid input");
  return parsed.data;
}
export async function handle(request: Request, fn: () => Promise<unknown>, options: {admin?: boolean; write?: boolean; rate?: {scope:string; limit:number}} = {}) {
  try {
    if (options.write && !sameOrigin(request)) throw new ServiceError(403, "Invalid origin");
    if (options.admin && !await isAdmin()) throw new ServiceError(401, "Admin login required");
    if (options.rate) enforceRateLimit(request, options.rate.scope, options.rate.limit);
    return Response.json(await fn(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ServiceError) return Response.json({ error: error.message }, { status: error.status, headers: error.status === 429 ? {"Retry-After":"60"} : undefined });
    const message = error instanceof Error ? error.message : "Unexpected API error";
    console.error("ToyLoop API error", error instanceof Error ? error.name : "UnknownError");
    // Logging must never prevent an error response when the database is down.
    try {
      await reportError({ message, route: new URL(request.url).pathname, source:"api", severity:"HIGH" });
    } catch { /* The monitoring store may also be unavailable. */ }
    return Response.json({ error: "An unexpected server error occurred" }, { status: 500 });
  }
}
export async function routeId(ctx: RouteContext) {
  const value = Number((await ctx.params).id);
  if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647) throw new ServiceError(400, "Invalid ID");
  return value;
}
