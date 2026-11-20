import { prisma } from "@/lib/db";

/**
 * Reset the FAILED DAILY_HISTORY and TICKS jobs to PENDING so a subsequent `crawl` drain retries
 * them. The repair pass (scripts/repairQuality.ts) already made one polite attempt per day; the
 * days it could not heal were server errors (502/500/timeout) or empty upstream answers, which may
 * be transient. Requeuing gives them another attempt during the backfill window. attempts is reset
 * to 0 so the normal retry budget applies; nextRunAt is now so they are claimable immediately.
 */
async function main(): Promise<void> {
  const result = await prisma.crawlJob.updateMany({
    where: { status: "FAILED", kind: { in: ["DAILY_HISTORY", "TICKS"] } },
    data: {
      status: "PENDING",
      attempts: 0,
      nextRunAt: new Date(),
      lastError: null,
    },
  });
  console.log(`requeued ${result.count} failed jobs to PENDING`);
}

void main().finally(() => prisma.$disconnect());
