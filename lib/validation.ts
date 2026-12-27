import { z } from "zod";
export const idSchema = z.coerce.number().int().positive().max(2147483647);
export const durationSchema = z.union([z.literal(7), z.literal(15), z.literal(30)]);
export const bookingSchema = z.object({
  toyId: idSchema, durationDays: durationSchema,
  customerName: z.string().trim().min(2).max(100),
  customerEmail: z.string().trim().email().max(254)
});
export const feedbackSchema = z.object({
  toyId: idSchema.nullable().optional(),
  title: z.string().trim().min(3).max(120),
  message: z.string().trim().min(10).max(3000)
});
export const toyPatchSchema = z.object({
  isListed: z.boolean().optional(),
  prices: z.array(z.object({durationDays: durationSchema, price: z.number().int().positive().max(100000000)})).min(1).max(3).optional()
}).refine(v => v.isListed !== undefined || v.prices !== undefined, "No changes provided");
export const feedbackPatchSchema = z.object({status: z.enum(["OPEN","IN_PROGRESS","RESOLVED"])});
export const rentalPatchSchema = z.object({status: z.enum(["COMPLETED","CANCELLED"])});
