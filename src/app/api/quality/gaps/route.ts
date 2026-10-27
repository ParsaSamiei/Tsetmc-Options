import { prisma } from "@/lib/db";
import { getQualityGaps } from "@/lib/handlers";

export async function GET(request: Request) {
  return getQualityGaps(prisma, request);
}
