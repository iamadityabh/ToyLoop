import { z } from "zod";
import { db } from "../db";
import { validPassword, startSession, endSession } from "../auth";
import { bookingSchema, feedbackSchema, toyPatchSchema, feedbackPatchSchema, rentalPatchSchema } from "../validation";
import { handle, readBody, routeId, type RouteContext } from "./http";
import { ServiceError } from "./errors";
import { listToys, getToy, updateToy } from "./toy-service";
import { createRental, updateRental } from "./rental-service";
import { submitFeedback, updateFeedback, retryFeedback } from "./feedback-service";
import { reportError } from "../monitoring/report";

const adminRead = { admin: true };
const adminWrite = { admin: true, write: true };
export const toysGet = (r: Request) => handle(r, async () => ({ toys: await listToys() }));
export const toyGet = (r: Request, c: RouteContext) => handle(r, async () => ({ toy: await getToy(await routeId(c)) }));
export const rentalsPost = (r: Request) => handle(r, async () => ({ rental: await createRental(await readBody(r, bookingSchema)) }), {write:true,rate:{scope:"booking",limit:20}});
export const feedbackGet = (r: Request) => handle(r, async () => ({ feedback: await db.feedback.findMany({
  orderBy: { createdAt: "desc" }, take: 100,
  select: { id:true, toyId:true, title:true, message:true, category:true, priority:true, status:true, analysisStatus:true, createdAt:true, toy: {select:{id:true,name:true}} }
}) }));
export const feedbackPost = (r: Request) => handle(r, async () => ({ feedback: await submitFeedback(await readBody(r, feedbackSchema)) }), {write:true,rate:{scope:"feedback",limit:20}});

export const loginPost = (r: Request) => handle(r, async () => {
  const { password } = await readBody(r, z.object({password:z.string().min(1).max(256)}));
  if (!validPassword(password)) throw new ServiceError(401, "Invalid password");
  await startSession(); return { ok:true };
}, {write:true,rate:{scope:"login",limit:10}});
export const logoutPost = (r: Request) => handle(r, async () => { await endSession(); return {ok:true}; }, {write:true});
export const dashboardGet = (r: Request) => handle(r, async () => {
  const [toys, rentals, feedback, errors, activeRentals, pendingIssues, highPriorityIssues] = await Promise.all([
    listToys(),
    db.rental.findMany({orderBy:{createdAt:"desc"},take:100,include:{toy:{select:{id:true,name:true}}}}),
    db.feedback.findMany({orderBy:{createdAt:"desc"},take:100,include:{toy:{select:{id:true,name:true}}}}),
    db.errorEvent.findMany({orderBy:{lastSeenAt:"desc"},take:50}),
    db.rental.count({where:{status:"ACTIVE"}}),
    db.feedback.count({where:{status:{not:"RESOLVED"}}}),
    db.feedback.count({where:{status:{not:"RESOLVED"},priority:{in:["HIGH","CRITICAL"]}}})
  ]);
  return {metrics:{totalToys:toys.length,activeRentals,pendingIssues,highPriorityIssues,availableToys:toys.filter(t=>t.available).length},toys,rentals,feedback,errors};
}, adminRead);
export const adminRentalsGet = (r: Request) => handle(r, async () => ({rentals:await db.rental.findMany({orderBy:{createdAt:"desc"},take:100,include:{toy:true}})}), adminRead);
export const adminRentalPatch = (r: Request,c: RouteContext) => handle(r, async () => {
  const id = await routeId(c), {status} = await readBody(r,rentalPatchSchema);
  return {rental:await updateRental(id,status)};
}, adminWrite);
export const adminToyPatch = (r: Request,c: RouteContext) => handle(r, async () => {
  const id = await routeId(c), patch = await readBody(r,toyPatchSchema);
  return {toy:await updateToy(id,patch)};
}, adminWrite);
export const adminFeedbackGet = (r: Request) => handle(r, async () => ({feedback:await db.feedback.findMany({orderBy:{createdAt:"desc"},take:100,include:{toy:true}})}), adminRead);
export const adminFeedbackPatch = (r: Request,c: RouteContext) => handle(r, async () => {
  const id = await routeId(c), {status} = await readBody(r,feedbackPatchSchema);
  return {feedback:await updateFeedback(id,status)};
}, adminWrite);
export const retryPost = (r: Request,c: RouteContext) => handle(r, async () => retryFeedback(await routeId(c)), adminWrite);
export const adminErrorsGet = (r: Request) => handle(r, async () => ({errors:await db.errorEvent.findMany({orderBy:{lastSeenAt:"desc"},take:100})}), adminRead);
export const simulatePost = (r: Request) => handle(r, async () => ({
  error:await reportError({message:"Simulated ToyLoop runtime failure",route:"/demo",source:"frontend",severity:"HIGH"})
}), adminWrite);
export const errorsPost = (r: Request) => handle(r, async () => {
  const input = await readBody(r, z.object({
    message:z.string().min(1).max(1000),route:z.string().min(1).max(300),
    source:z.enum(["frontend","api"]).optional(),severity:z.enum(["LOW","MEDIUM","HIGH","CRITICAL"]).optional()
  }));
  return {error:await reportError({...input,source:input.source ?? "frontend"})};
}, {write:true,rate:{scope:"errors",limit:60}});
export const healthGet = (r: Request) => handle(r, async () => {
  await db.$queryRaw`SELECT 1`;
  const heartbeat = await db.workerState.findUnique({where:{id:"heartbeat"}});
  return {status:"healthy",database:"connected",worker:heartbeat && Date.now()-heartbeat.updatedAt.getTime()<60000 ? "online" : "offline",timestamp:new Date().toISOString()};
});
