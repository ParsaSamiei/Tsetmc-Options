import { prisma } from "@/lib/db";
import { getDays } from "@/lib/handlers";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return getDays(prisma, id);
}
