import type { PrismaClient } from "@prisma/client";
import { formatYyyymmdd, yyyymmddToUtcDate } from "@/lib/dates";
import { crawlEta, type PlannedTickJob } from "@/lib/plan";
import { enqueueTickJobs } from "@/lib/queue";

export async function loadTickJobsFromDb(
  prisma: PrismaClient,
  range?: { from?: string; to?: string; insCode?: string },
): Promise<PlannedTickJob[]> {
  const from = range?.from ? yyyymmddToUtcDate(range.from) : undefined;
  const to = range?.to ? yyyymmddToUtcDate(range.to) : undefined;
  const bars = await prisma.dailyBar.findMany({
    where: {
      tradeCount: { gt: 0 },
      ...(from || to
        ? {
            date: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
      ...(range?.insCode ? { instrument: { insCode: range.insCode } } : {}),
    },
    include: { instrument: { select: { insCode: true } } },
    orderBy: [{ instrumentId: "asc" }, { date: "asc" }],
  });
  return bars.map((bar) => ({
    insCode: bar.instrument.insCode,
    yyyymmdd: formatYyyymmdd(bar.date),
  }));
}

export async function planTickJobs(
  prisma: PrismaClient,
  opts: {
    from?: string;
    to?: string;
    insCode?: string;
    limit?: number;
    dryRun: boolean;
  },
): Promise<{
  planned: number;
  enqueued: number;
  eta: ReturnType<typeof crawlEta>;
  sample: PlannedTickJob[];
}> {
  let jobs = await loadTickJobsFromDb(prisma, {
    from: opts.from,
    to: opts.to,
    insCode: opts.insCode,
  });
  if (opts.limit) jobs = jobs.slice(0, opts.limit);
  const enqueued = opts.dryRun ? 0 : await enqueueTickJobs(prisma, jobs);
  return {
    planned: jobs.length,
    enqueued,
    eta: crawlEta(jobs.length),
    sample: jobs.slice(0, 8),
  };
}
