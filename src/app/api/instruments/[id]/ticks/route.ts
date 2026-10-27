import { prisma } from "@/lib/db";
import { getTicks } from "@/lib/handlers";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return getTicks(prisma, id, request);
}
