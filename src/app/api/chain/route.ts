import { prisma } from "@/lib/db";
import { getChain } from "@/lib/handlers";

export async function GET(request: Request) {
  return getChain(prisma, request);
}
