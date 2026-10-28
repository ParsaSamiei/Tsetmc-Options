import { prisma } from "@/lib/db";
import { getCrawlCoverage } from "@/lib/handlers";

export async function GET(request: Request) {
  return getCrawlCoverage(prisma, request);
}
