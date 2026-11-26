import { prisma } from "@/lib/db";

async function main() {
  const [
    underlying,
    instrument,
    dailyBar,
    rawFile,
    tick,
    quality,
    candle,
    crawlJob,
  ] = await Promise.all([
    prisma.underlying.count(),
    prisma.instrument.count(),
    prisma.dailyBar.count(),
    prisma.rawFile.count(),
    prisma.tick.count(),
    prisma.qualityReport.count(),
    prisma.candle.count(),
    prisma.crawlJob.count(),
  ]);
  const rawByKind = await prisma.rawFile.groupBy({
    by: ["kind"],
    _count: { _all: true },
  });
  const jobByStatus = await prisma.crawlJob.groupBy({
    by: ["status"],
    _count: { _all: true },
  });
  console.log(
    JSON.stringify(
      {
        underlying,
        instrument,
        dailyBar,
        rawFile,
        tick,
        quality,
        candle,
        crawlJob,
        rawByKind: rawByKind.map((r) => ({
          kind: r.kind,
          n: r._count._all,
        })),
        jobByStatus: jobByStatus.map((r) => ({
          status: r.status,
          n: r._count._all,
        })),
      },
      null,
      2,
    ),
  );
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
