import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, unlink, rmdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import Database from "better-sqlite3";

let directory: string;
let db: typeof import("../lib/db").db;
let rentals: typeof import("../lib/services/rental-service");
let toys: typeof import("../lib/services/toy-service");
let feedback: typeof import("../lib/services/feedback-service");
let monitoring: typeof import("../lib/monitoring/report");
let toyId: number;
const previousUrl = process.env.DATABASE_URL;

before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "toyloop-test-"));
  const filename = path.join(directory, "test.db");
  process.env.DATABASE_URL = "file:" + filename.replace(/\\/g, "/");
  // Apply the initial migration exclusively to the disposable database.
  const setup = new Database(filename);
  setup.exec(await readFile(path.join(process.cwd(), "prisma", "migrations", "20261227000000_init", "migration.sql"), "utf8"));
  setup.close();
  ({ db } = await import("../lib/db"));
  rentals = await import("../lib/services/rental-service");
  toys = await import("../lib/services/toy-service");
  feedback = await import("../lib/services/feedback-service");
  monitoring = await import("../lib/monitoring/report");
  const toy = await db.toy.create({ data: {
    slug: "test-toy", name: "Test toy", description: "Test description", category: "Robotics",
    imageUrl: "/test.svg", minAge: 3, maxAge: 8, originalPrice: 30000, deposit: 5000,
    prices: { create: [{ durationDays: 7, price: 4900 }, { durationDays: 15, price: 8900 }, { durationDays: 30, price: 14900 }] }
  } });
  toyId = toy.id;
});

after(async () => {
  if (db) await db.$disconnect();
  if (previousUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = previousUrl;
  if (directory) {
    for (const name of await readdir(directory)) await unlink(path.join(directory, name));
    await rmdir(directory);
  }
});

test("only one simultaneous booking succeeds and prices are snapshotted", async () => {
  const input = { toyId, durationDays: 15 as const, customerName: "Test Parent", customerEmail: "test@example.com" };
  const results = await Promise.allSettled([rentals.createRental(input), rentals.createRental(input)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  const rental = await db.rental.findFirstOrThrow({ where: { toyId } });
  assert.equal(rental.rentalAmount, 8900);
  assert.equal((await toys.getToy(toyId)).available, false);
  await toys.updateToy(toyId, { prices: [{ durationDays: 15, price: 9500 }] });
  assert.equal((await db.rental.findUniqueOrThrow({where:{id:rental.id}})).rentalAmount, 8900);
  await rentals.updateRental(rental.id, "COMPLETED");
  assert.equal((await toys.getToy(toyId)).available, true);
  await toys.updateToy(toyId, { isListed: false });
  await assert.rejects(() => rentals.createRental(input));
  await toys.updateToy(toyId, { isListed: true });
});

test("feedback and analysis job are committed together", async () => {
  const issue = await feedback.submitFeedback({ toyId, title: "Broken robot", message: "The robot arrived with a broken wheel." });
  const jobs = await db.job.findMany({ where: { type: "ANALYZE_FEEDBACK" } });
  assert.equal(jobs.length, 1);
  assert.equal(JSON.parse(jobs[0].payload).feedbackId, issue.id);
  assert.equal((await feedback.resolveFeedback(issue.id)).status, "RESOLVED");
  await assert.rejects(() => feedback.submitFeedback({ toyId: 999999, title: "Missing toy", message: "A missing toy report." }));
  assert.equal(await db.feedback.count(), 1);
});

test("repeated errors increment counts and queue one alert", async () => {
  const input = { message: "Simulated failure", route: "/demo", source: "frontend" };
  const first = await monitoring.reportError(input);
  const second = await monitoring.reportError(input);
  assert.equal(first.id, second.id);
  assert.equal(second.occurrenceCount, 2);
  assert.equal(await db.alert.count({ where: { kind: "ERROR" } }), 1);
  assert.equal(await db.job.count({ where: { type: "SEND_TELEGRAM_ALERT" } }), 1);
});
