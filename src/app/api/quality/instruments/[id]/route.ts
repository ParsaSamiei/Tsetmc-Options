import { prisma } from "@/lib/db";
import { getQualityInstrument } from "@/lib/handlers";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return getQualityInstrument(prisma, id, request);
}
