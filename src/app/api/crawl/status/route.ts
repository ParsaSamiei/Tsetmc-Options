import { prisma } from "@/lib/db";
import { getCrawlStatus } from "@/lib/handlers";

export async function GET() {
  return getCrawlStatus(prisma);
}
