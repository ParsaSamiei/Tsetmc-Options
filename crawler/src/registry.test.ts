import { afterAll, beforeAll, expect, it, type TestContext } from "vitest";
import {
  createTestDatabase,
  databaseAvailable,
  type TestDatabase,
} from "@/lib/testDb";
import { linkInstruments } from "./registry";

let db: TestDatabase | null = null;

beforeAll(async () => {
  if (await databaseAvailable()) db = await createTestDatabase();
});

afterAll(async () => {
  await db?.close();
});

it("links only the contracts a discover day left without an underlying", async ({
  skip,
}: TestContext) => {
  if (!db) return skip();
  await db.reset();
  const ahrom = await db.prisma.underlying.create({
    data: { insCode: "17914401175772326", symbol: "اهرم", name: "اهرم" },
  });
  const other = await db.prisma.underlying.create({
    data: { insCode: "1111111111111111", symbol: "ضفزر", name: "ضفزر" },
  });
  // the shape a discover day leaves behind: an option whose name names its underlying
  const listed = await db.prisma.instrument.create({
    data: {
      insCode: "42511156565416187",
      symbol: "ضهرم1034",
      name: "اختيارخ اهرم-50000-1405/10/30",
      optionType: "CALL",
    },
  });
  const alreadyLinked = await db.prisma.instrument.create({
    data: {
      insCode: "2222222222222222",
      symbol: "ضفزر7054",
      name: "اختيارخ ضفزر-28000-1405/07/30",
      optionType: "CALL",
      underlyingId: other.id,
    },
  });

  const result = await linkInstruments(db.prisma, [], { onlyUnlinked: true });
  expect(result).toEqual({ linked: 1, unlinked: 0 });

  const [a, b] = await Promise.all([
    db.prisma.instrument.findUniqueOrThrow({ where: { id: listed.id } }),
    db.prisma.instrument.findUniqueOrThrow({ where: { id: alreadyLinked.id } }),
  ]);
  expect(a.underlyingId).toBe(ahrom.id);
  expect(b.underlyingId).toBe(other.id);
});
