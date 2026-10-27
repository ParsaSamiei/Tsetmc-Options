import { prisma } from "@/lib/db";
import { getInstruments } from "@/lib/handlers";

export async function GET(request: Request) {
  return getInstruments(prisma, request);
}
