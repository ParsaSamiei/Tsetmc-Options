import { prisma } from "@/lib/db";
import { postCrawlEnqueue } from "@/lib/handlers";

export async function POST(request: Request) {
  return postCrawlEnqueue(prisma, request);
}
