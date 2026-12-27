import { db } from "../db";
import { ServiceError } from "./errors";
import type { z } from "zod";
import type { bookingSchema } from "../validation";
export async function createRental(input: z.infer<typeof bookingSchema>) {
  return db.$transaction(async tx => {
    // A conditional write acquires SQLite's writer lock before checking availability.
    const claimed = await tx.toy.updateMany({
      where: { id: input.toyId, isListed: true, rentals: { none: { status: "ACTIVE" } } },
      data: { isListed: true }
    });
    if (!claimed.count) {
      const exists = await tx.toy.findUnique({ where: { id: input.toyId }, select: { id: true } });
      throw new ServiceError(exists ? 409 : 404, exists ? "This toy is no longer available" : "Toy not found");
    }
    const [toy, price] = await Promise.all([
      tx.toy.findUniqueOrThrow({ where: { id: input.toyId } }),
      tx.rentalPrice.findUnique({ where: { toyId_durationDays: { toyId: input.toyId, durationDays: input.durationDays } } })
    ]);
    if (!price) throw new ServiceError(400, "This rental duration is unavailable");
    const startAt = new Date();
    return tx.rental.create({ data: {
      ...input, rentalAmount: price.price, depositAmount: toy.deposit, startAt,
      dueAt: new Date(startAt.getTime() + input.durationDays * 86400000), status: "ACTIVE"
    }});
  });
}
export async function updateRental(id: number, status: "COMPLETED" | "CANCELLED") {
  const result = await db.rental.updateMany({ where: { id, status: "ACTIVE" }, data: { status } });
  if (!result.count) throw new ServiceError(409, "Rental is missing or already closed");
  return db.rental.findUniqueOrThrow({ where: { id } });
}
