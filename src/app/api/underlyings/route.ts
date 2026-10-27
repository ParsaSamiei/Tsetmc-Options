import { prisma } from "@/lib/db";
import { getUnderlyings } from "@/lib/handlers";

export async function GET() {
  return getUnderlyings(prisma);
}
