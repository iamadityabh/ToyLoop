import { db } from "../db";
import { ServiceError } from "./errors";
type ToyPatch = { isListed?: boolean; prices?: {durationDays: 7 | 15 | 30; price: number}[] };
export async function listToys() {
  const toys = await db.toy.findMany({
    include: { prices: { orderBy: { durationDays: "asc" } }, rentals: { where: { status: "ACTIVE" }, select: { id: true } } },
    orderBy: { id: "asc" }
  });
  return toys.map(({ rentals, ...toy }) => ({ ...toy, available: toy.isListed && rentals.length === 0 }));
}
export async function getToy(id: number) {
  const toy = await db.toy.findUnique({
    where: { id }, include: { prices: { orderBy: { durationDays: "asc" } }, rentals: { where: { status: "ACTIVE" }, select: { id: true } } }
  });
  if (!toy) throw new ServiceError(404, "Toy not found");
  const { rentals, ...data } = toy;
  return { ...data, available: toy.isListed && rentals.length === 0 };
}
export async function updateToy(id: number, patch: ToyPatch) {
  if (patch.prices && (new Set(patch.prices.map(p => p.durationDays)).size !== patch.prices.length ||
    patch.prices.some(p => ![7,15,30].includes(p.durationDays) || !Number.isSafeInteger(p.price) || p.price <= 0 || p.price > 100000000))) {
    throw new ServiceError(400, "Invalid or duplicate prices");
  }
  await db.$transaction(async tx => {
    const toy = await tx.toy.findUnique({ where: { id } });
    if (!toy) throw new ServiceError(404, "Toy not found");
    if (patch.isListed !== undefined) await tx.toy.update({ where: { id }, data: { isListed: patch.isListed } });
    for (const p of patch.prices ?? []) {
      await tx.rentalPrice.upsert({
        where: { toyId_durationDays: { toyId: id, durationDays: p.durationDays } },
        create: { toyId: id, ...p }, update: { price: p.price }
      });
    }
  });
  return getToy(id);
}
