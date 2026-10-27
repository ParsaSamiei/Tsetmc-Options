import { prisma } from "@/lib/db";
import { getLastPrice } from "@/lib/handlers";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return getLastPrice(prisma, id, request);
}
