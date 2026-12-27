import { db } from "../db";
import { ServiceError } from "./errors";
export async function listIssues() {
  return db.feedback.findMany({ where: { status: { not: "RESOLVED" } }, orderBy: { createdAt: "desc" }, take: 50, include: { toy: { select: { id: true, name: true } } } });
}
export async function resolveFeedback(id: number) {
  return updateFeedback(id, "RESOLVED");
}
export async function updateFeedback(id: number, status: "OPEN" | "IN_PROGRESS" | "RESOLVED") {
  const result = await db.feedback.updateMany({ where: { id }, data: { status } });
  if (!result.count) throw new ServiceError(404, "Issue not found");
  return db.feedback.findUniqueOrThrow({ where: { id } });
}
export async function submitFeedback(input: { toyId?: number | null; title: string; message: string }) {
  return db.$transaction(async tx => {
    if (input.toyId && !await tx.toy.findUnique({ where: { id: input.toyId }, select: { id: true } })) throw new ServiceError(404, "Toy not found");
    const feedback = await tx.feedback.create({ data: input });
    await tx.job.create({ data: { type: "ANALYZE_FEEDBACK", payload: JSON.stringify({ feedbackId: feedback.id }) } });
    return feedback;
  });
}
export async function retryFeedback(id: number) {
  return db.$transaction(async tx => {
    const feedback = await tx.feedback.findUnique({ where: { id } });
    if (!feedback) throw new ServiceError(404, "Issue not found");
    if (feedback.analysisStatus === "PENDING") throw new ServiceError(409, "Analysis is already pending");
    await tx.feedback.update({ where: { id }, data: { analysisStatus: "PENDING" } });
    await tx.job.create({ data: { type: "ANALYZE_FEEDBACK", payload: JSON.stringify({ feedbackId: id }) } });
    return { queued: true };
  });
}
