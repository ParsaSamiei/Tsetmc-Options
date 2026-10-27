import { prisma } from "@/lib/db";
import { getQualitySummary } from "@/lib/handlers";

export async function GET() {
  return getQualitySummary(prisma);
}
