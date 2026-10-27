import { prisma } from "@/lib/db";
import { getStream } from "@/lib/handlers";

export async function GET(request: Request) {
  return getStream(prisma, request);
}
