import { prisma } from "@/lib/db";
import { collectQuality } from "@/lib/queries/quality";

/** Snapshot of crawl + quality health, for before/after comparison of the repair/backfill pass. */
async function main(): Promise<void> {
  const jobs = await prisma.$queryRaw<
    { kind: string; status: string; n: number }[]
  >`SELECT kind::text, status::text, count(*)::int AS n FROM "CrawlJob" GROUP BY 1,2 ORDER BY 1,2`;
  console.log("== CrawlJob ==");
  for (const r of jobs) console.log(`  ${r.kind} ${r.status} ${r.n}`);

  const status = await prisma.$queryRaw<{ status: string; n: number }[]>`
    SELECT status::text, count(*)::int AS n FROM "QualityReport" GROUP BY 1 ORDER BY 2 DESC`;
  console.log("== QualityReport status ==");
  for (const r of status) console.log(`  ${r.status} ${r.n}`);

  const m = await collectQuality(prisma, { gapLimit: 1 });
  console.log("== Quality summary ==");
  console.log(
    `  tradingDays=${m.tradingDays} withRaw=${m.tradingDaysWithRaw} dayCoverage=${m.dayCoverageRatio === null ? "n/a" : (m.dayCoverageRatio * 100).toFixed(2) + "%"}`,
  );
  console.log(
    `  ticksTotal=${m.ticksTotal} tickInstruments=${m.tickInstruments} daysWithTicks=${m.daysWithTicks}`,
  );
  console.log(
    `  comparedDays=${m.comparedDays} excellent=${m.excellentRatio === null ? "n/a" : (m.excellentRatio * 100).toFixed(2) + "%"}`,
  );
  console.log(
    `  rejectedRate=${m.rejectedRate === null ? "n/a" : (m.rejectedRate * 100).toFixed(3) + "%"}`,
  );
  console.log(`  underlyings=${m.underlyingsRepresented}/${m.underlyingTotal}`);
  console.log("  checks:", JSON.stringify(m.checks));
  console.log("  coverageByJalaliYear:");
  for (const y of m.coverageByJalaliYear) {
    const ratio =
      y.tradedContractDays === 0
        ? null
        : y.crawledContractDays / y.tradedContractDays;
    console.log(
      `    ${y.jalaliYear}: traded=${y.tradedContractDays} crawled=${y.crawledContractDays} ${ratio === null ? "n/a" : (ratio * 100).toFixed(2) + "%"}`,
    );
  }
}

void main().finally(() => prisma.$disconnect());
