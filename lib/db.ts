import { PrismaClient } from "../generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import path from "node:path";
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
config({ quiet: true });

function createClient() {
  const url = process.env.DATABASE_URL ?? "file:./toyloop.db";
  if (!url.startsWith("file:")) throw new Error("ToyLoop requires a SQLite file URL");
  const filename = path.resolve(process.cwd(), url.slice(5));
  return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${filename}` }) });
}
const globalDb = globalThis as unknown as { toyloopDb?: ReturnType<typeof createClient> };
export const db = globalDb.toyloopDb ?? createClient();
if (process.env.NODE_ENV !== "production") globalDb.toyloopDb = db;
