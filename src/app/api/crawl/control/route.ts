import { prisma } from "@/lib/db";
import { postCrawlControl } from "@/lib/handlers";

export async function POST(request: Request) {
  return postCrawlControl(prisma, request);
}
