import type { PrismaClient } from "@prisma/client";
import {
  badRequest,
  conflict,
  forbidden,
  isSameOrigin,
  jsonResponse,
  notFound,
  parseQuery,
  serverError,
  NO_STORE,
} from "@/lib/api";
import {
  candlesQuery,
  chainQuery,
  controlBody,
  coverageQuery,
  dailyQuery,
  enqueueBody,
  gapsQuery,
  idParam,
  instrumentsQuery,
  lastPriceQuery,
  streamQuery,
  ticksQuery,
  type CandlesInput,
  type ChainInput,
  type GapsInput,
  type InstrumentsInput,
  type RangeInput,
  type StreamInput,
  type TicksInput,
} from "@/lib/apiSchemas";
import {
  dailyBars,
  daysWithTicks,
  instrumentByInsCode,
  instrumentDetail,
  listInstruments,
  listUnderlyings,
  qualityForInstrument,
  qualityGaps,
} from "@/lib/queries/instruments";
import { encodeTickCursor, decodeTickCursor } from "@/lib/queries/cursor";
import {
  lastPriceBefore,
  optionChain,
  pageStream,
  pageTicks,
  tickDayBounds,
} from "@/lib/queries/ticks";
import { listCandles } from "@/lib/queries/candles";
import { collectQuality } from "@/lib/queries/quality";
import { applyControlAction, crawlStatus } from "@/lib/queries/crawlStatus";
import { ALL_JOB_KINDS } from "@/lib/control";
import {
  enqueueRange,
  pendingJobCount,
  recentTradingDays,
  type EnqueueKind,
} from "@/lib/queue";
import { crawlCoverage } from "@/lib/queries/coverage";
import { yyyymmddToIso } from "@/lib/dates";
import { isTehranMarketHours } from "@/lib/guards";
import { formatTehranTime } from "@/lib/time";

/** A `[id]` segment that is not an integer is a bad request, not a missing row. */
function parseId(raw: string) {
  const result = idParam.safeParse(raw);
  return result.success ? { id: result.data } : null;
}

function dayRange(from?: string, to?: string): { from: Date; to: Date } {
  const start = from
    ? new Date(`${from}T00:00:00.000Z`)
    : new Date(Date.UTC(2000, 0, 1));
  const end = to
    ? new Date(new Date(`${to}T00:00:00.000Z`).getTime() + 86_400_000)
    : new Date(Date.UTC(2100, 0, 1));
  return { from: start, to: end };
}

async function instrumentOr404(prisma: PrismaClient, id: number) {
  return instrumentDetail(prisma, id);
}

/**
 * The data endpoints only need to know the contract exists before reading its ticks/candles.
 * That is one primary-key lookup; computing the full detail (tick/day counts) here made every
 * page of ticks pay for aggregates it never shows.
 */
async function instrumentExists(prisma: PrismaClient, id: number) {
  const found = await prisma.instrument.findUnique({
    where: { id },
    select: { id: true },
  });
  return found !== null;
}

export async function getUnderlyings(prisma: PrismaClient): Promise<Response> {
  try {
    return jsonResponse({ rows: await listUnderlyings(prisma) });
  } catch (cause) {
    return serverError("/api/underlyings", cause);
  }
}

export async function getInstruments(
  prisma: PrismaClient,
  request: Request,
): Promise<Response> {
  try {
    const parsed = parseQuery(
      instrumentsQuery,
      new URL(request.url).searchParams,
    );
    if (!parsed.ok) return badRequest(parsed.issues);
    const input: InstrumentsInput = parsed.data;

    if (input.insCode) {
      const found = await instrumentByInsCode(prisma, input.insCode);
      return found
        ? jsonResponse({ rows: [found], total: 1, page: 1, pageSize: 1 })
        : notFound(`instrument ${input.insCode}`);
    }

    const page = await listInstruments(prisma, {
      ...input,
      page: input.page,
      pageSize: input.pageSize,
    });
    return jsonResponse({
      rows: page.rows,
      total: page.total,
      page: page.page,
      pageSize: page.pageSize,
      pages: Math.ceil(page.total / page.pageSize),
    });
  } catch (cause) {
    return serverError("/api/instruments", cause);
  }
}

export async function getInstrument(
  prisma: PrismaClient,
  id: string,
): Promise<Response> {
  try {
    const parsedId = parseId(id);
    if (!parsedId) return badRequest(["id: expected a positive integer"]);
    const found = await instrumentOr404(prisma, parsedId.id);
    return found ? jsonResponse(found) : notFound(`instrument ${id}`);
  } catch (cause) {
    return serverError("/api/instruments/[id]", cause);
  }
}

export async function getDaily(
  prisma: PrismaClient,
  id: string,
  request: Request,
): Promise<Response> {
  try {
    const parsedId = parseId(id);
    if (!parsedId) return badRequest(["id: expected a positive integer"]);
    const parsed = parseQuery(dailyQuery, new URL(request.url).searchParams);
    if (!parsed.ok) return badRequest(parsed.issues);
    const input: RangeInput = parsed.data;
    if (!input.from && input.to) return badRequest(["from: required with to"]);
    if (input.from && input.to && input.from > input.to) {
      return badRequest(["from: must not be after to"]);
    }
    if (!(await instrumentExists(prisma, parsedId.id))) {
      return notFound(`instrument ${id}`);
    }
    const rows = await dailyBars(prisma, {
      instrumentId: parsedId.id,
      from: input.from,
      to: input.to,
    });
    return jsonResponse({ rows, total: rows.length });
  } catch (cause) {
    return serverError("/api/instruments/[id]/daily", cause);
  }
}

export async function getDays(
  prisma: PrismaClient,
  id: string,
): Promise<Response> {
  try {
    const parsedId = parseId(id);
    if (!parsedId) return badRequest(["id: expected a positive integer"]);
    if (!(await instrumentExists(prisma, parsedId.id))) {
      return notFound(`instrument ${id}`);
    }
    const rows = await daysWithTicks(prisma, parsedId.id);
    return jsonResponse({ rows, total: rows.length });
  } catch (cause) {
    return serverError("/api/instruments/[id]/days", cause);
  }
}

/** `date` is mandatory so nobody asks for a contract's whole tick history by accident. */
export async function getTicks(
  prisma: PrismaClient,
  id: string,
  request: Request,
): Promise<Response> {
  try {
    const parsedId = parseId(id);
    if (!parsedId) return badRequest(["id: expected a positive integer"]);
    const params = new URL(request.url).searchParams;
    if (!params.get("date")) {
      return badRequest(["date: required, YYYY-MM-DD"]);
    }
    const parsed = parseQuery(ticksQuery, params);
    if (!parsed.ok) return badRequest(parsed.issues);
    const input: TicksInput = parsed.data;

    let cursor = null;
    if (input.cursor) {
      try {
        cursor = decodeTickCursor(input.cursor);
      } catch {
        return badRequest(["cursor: not a valid tick cursor"]);
      }
    }
    if (!(await instrumentExists(prisma, parsedId.id))) {
      return notFound(`instrument ${id}`);
    }

    const bounds = tickDayBounds(new Date(`${input.date}T00:00:00.000Z`));
    const page = await pageTicks(prisma, {
      instrumentId: parsedId.id,
      from: bounds.from,
      to: bounds.to,
      limit: input.limit,
      cursor,
      order: input.order,
    });
    return jsonResponse({
      date: input.date,
      order: input.order,
      rows: page.rows,
      nextCursor: page.nextCursor ? encodeTickCursor(page.nextCursor) : null,
      returned: page.rows.length,
    });
  } catch (cause) {
    return serverError("/api/instruments/[id]/ticks", cause);
  }
}

export async function getCandles(
  prisma: PrismaClient,
  id: string,
  request: Request,
): Promise<Response> {
  try {
    const parsedId = parseId(id);
    if (!parsedId) return badRequest(["id: expected a positive integer"]);
    const parsed = parseQuery(candlesQuery, new URL(request.url).searchParams);
    if (!parsed.ok) return badRequest(parsed.issues);
    const input: CandlesInput = parsed.data;
    const range = dayRange(input.from, input.to);
    if (!(await instrumentExists(prisma, parsedId.id))) {
      return notFound(`instrument ${id}`);
    }
    const rows = await listCandles(prisma, {
      instrumentId: parsedId.id,
      timeframe: input.tf,
      from: range.from,
      to: range.to,
      limit: input.limit,
    });
    return jsonResponse({
      timeframe: input.tf,
      rows,
      returned: rows.length,
      truncated: rows.length === input.limit,
    });
  } catch (cause) {
    return serverError("/api/instruments/[id]/candles", cause);
  }
}

export async function getLastPrice(
  prisma: PrismaClient,
  id: string,
  request: Request,
): Promise<Response> {
  try {
    const parsedId = parseId(id);
    if (!parsedId) return badRequest(["id: expected a positive integer"]);
    const parsed = parseQuery(
      lastPriceQuery,
      new URL(request.url).searchParams,
    );
    if (!parsed.ok) return badRequest(parsed.issues);
    if (!(await instrumentExists(prisma, parsedId.id))) {
      return notFound(`instrument ${id}`);
    }
    const at = new Date(parsed.data.at);
    const found = await lastPriceBefore(prisma, {
      instrumentId: parsedId.id,
      at,
    });
    return jsonResponse({
      instrumentId: parsedId.id,
      at: at.toISOString(),
      price: found?.price ?? null,
      ts: found?.ts.toISOString() ?? null,
      seq: found?.seq ?? null,
      note: "last traded premium, not a bid/ask",
    });
  } catch (cause) {
    return serverError("/api/instruments/[id]/last-price", cause);
  }
}

async function resolveUnderlying(prisma: PrismaClient, value: string) {
  const rows = await listUnderlyings(prisma);
  return (
    rows.find((row) => row.symbol === value) ??
    rows.find((row) => row.insCode === value) ??
    null
  );
}

export async function getChain(
  prisma: PrismaClient,
  request: Request,
): Promise<Response> {
  try {
    const parsed = parseQuery(chainQuery, new URL(request.url).searchParams);
    if (!parsed.ok) return badRequest(parsed.issues);
    const input: ChainInput = parsed.data;
    const underlying = await resolveUnderlying(prisma, input.underlying);
    if (!underlying) return notFound(`underlying ${input.underlying}`);

    const rows = await optionChain(prisma, {
      underlyingId: underlying.id,
      expiry: new Date(`${input.expiry}T00:00:00.000Z`),
      at: new Date(input.at),
    });
    const strikes = new Map<
      number | null,
      {
        strike: number | null;
        call: unknown | null;
        put: unknown | null;
      }
    >();
    for (const row of rows) {
      const key = row.strike ?? -1;
      const entry = strikes.get(key) ?? {
        strike: row.strike,
        call: null,
        put: null,
      };
      const leg = {
        instrumentId: row.instrumentId,
        symbol: row.symbol,
        insCode: row.insCode,
        price: row.price,
        ts: row.ts ? row.ts.toISOString() : null,
      };
      if (row.optionType === "CALL") entry.call = leg;
      else entry.put = leg;
      strikes.set(key, entry);
    }
    return jsonResponse({
      underlying: {
        id: underlying.id,
        symbol: underlying.symbol,
        insCode: underlying.insCode,
      },
      expiry: input.expiry,
      at: input.at,
      rows: [...strikes.values()],
      total: rows.length,
    });
  } catch (cause) {
    return serverError("/api/chain", cause);
  }
}

export async function getStream(
  prisma: PrismaClient,
  request: Request,
): Promise<Response> {
  try {
    const parsed = parseQuery(streamQuery, new URL(request.url).searchParams);
    if (!parsed.ok) return badRequest(parsed.issues);
    const input: StreamInput = parsed.data;
    let cursor = null;
    if (input.cursor) {
      try {
        cursor = decodeTickCursor(input.cursor);
      } catch {
        return badRequest(["cursor: not a valid tick cursor"]);
      }
    }
    const underlying = await resolveUnderlying(prisma, input.underlying);
    if (!underlying) return notFound(`underlying ${input.underlying}`);

    const bounds = tickDayBounds(new Date(`${input.date}T00:00:00.000Z`));
    const page = await pageStream(prisma, {
      underlyingId: underlying.id,
      from: bounds.from,
      to: bounds.to,
      limit: input.limit,
      cursor,
    });
    return jsonResponse({
      underlying: input.underlying,
      date: input.date,
      rows: page.rows,
      nextCursor: page.nextCursor ? encodeTickCursor(page.nextCursor) : null,
      returned: page.rows.length,
    });
  } catch (cause) {
    return serverError("/api/stream", cause);
  }
}

export async function getQualitySummary(
  prisma: PrismaClient,
): Promise<Response> {
  try {
    return jsonResponse(await collectQuality(prisma));
  } catch (cause) {
    return serverError("/api/quality/summary", cause);
  }
}

export async function getQualityInstrument(
  prisma: PrismaClient,
  id: string,
  request: Request,
): Promise<Response> {
  try {
    const parsedId = parseId(id);
    if (!parsedId) return badRequest(["id: expected a positive integer"]);
    const parsed = parseQuery(dailyQuery, new URL(request.url).searchParams);
    if (!parsed.ok) return badRequest(parsed.issues);
    if (!(await instrumentExists(prisma, parsedId.id))) {
      return notFound(`instrument ${id}`);
    }
    const rows = await qualityForInstrument(prisma, {
      instrumentId: parsedId.id,
      from: parsed.data.from,
      to: parsed.data.to,
    });
    return jsonResponse({ rows, total: rows.length });
  } catch (cause) {
    return serverError("/api/quality/instruments/[id]", cause);
  }
}

export async function getQualityGaps(
  prisma: PrismaClient,
  request: Request,
): Promise<Response> {
  try {
    const parsed = parseQuery(gapsQuery, new URL(request.url).searchParams);
    if (!parsed.ok) return badRequest(parsed.issues);
    const input: GapsInput = parsed.data;
    const page = await qualityGaps(prisma, {
      status: input.status,
      page: input.page,
      pageSize: input.pageSize,
    });
    return jsonResponse({
      rows: page.rows,
      total: page.total,
      page: input.page,
      pageSize: input.pageSize,
      pages: Math.ceil(page.total / input.pageSize),
    });
  } catch (cause) {
    return serverError("/api/quality/gaps", cause);
  }
}

export async function getCrawlStatus(
  prisma: PrismaClient,
  now = new Date(),
): Promise<Response> {
  try {
    const status = await crawlStatus(prisma, now);
    return jsonResponse(
      {
        ...status,
        guard: {
          tehranMarketHours: isTehranMarketHours(now),
          tehranNow: formatTehranTime(now),
        },
      },
      { cache: NO_STORE },
    );
  } catch (cause) {
    return serverError("/api/crawl/status", cause);
  }
}

/** Crawled versus not-crawled per day. Heavier than the status poll, so it is its own endpoint. */
export async function getCrawlCoverage(
  prisma: PrismaClient,
  request: Request,
): Promise<Response> {
  try {
    const parsed = parseQuery(coverageQuery, new URL(request.url).searchParams);
    if (!parsed.ok) return badRequest(parsed.issues);
    return jsonResponse(
      await crawlCoverage(prisma, {
        limit: parsed.data.days,
        from: parsed.data.from,
        to: parsed.data.to,
      }),
      { cache: NO_STORE },
    );
  } catch (cause) {
    return serverError("/api/crawl/coverage", cause);
  }
}

export async function postCrawlControl(
  prisma: PrismaClient,
  request: Request,
): Promise<Response> {
  try {
    if (!isSameOrigin(request)) {
      return forbidden("cross-origin request refused");
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return badRequest(["body: expected JSON"]);
    }
    const parsed = controlBody.safeParse(body);
    if (!parsed.success) {
      return badRequest(
        parsed.error.issues.map(
          (issue) => `${issue.path.join(".")}: ${issue.message}`,
        ),
      );
    }
    if (parsed.data.action === "clear-block" && parsed.data.confirm !== true) {
      return badRequest(["confirm: clearing a block requires confirm=true"]);
    }
    const result = await applyControlAction(prisma, parsed.data.action);
    if (result.status === "conflict") return conflict(result.message);
    const state = result.state;
    return jsonResponse(
      {
        desiredState: state.desiredState,
        blocked: state.blocked,
        blockedReason: state.blockedReason,
        workerState: state.workerState,
        kinds: state.kinds,
        note: "this only writes the control row; the worker process picks it up",
      },
      { cache: NO_STORE },
    );
  } catch (cause) {
    return serverError("/api/crawl/control", cause);
  }
}

/** A typo in a year should not quietly queue more work than the whole crawl is worth. */
const MAX_ENQUEUE_JOBS = 300_000;

/** The queue speaks `YYYYMMDD`, the page speaks `YYYY-MM-DD`. */
function isoDay(value: string): string {
  return /^\d{8}$/.test(value) ? yyyymmddToIso(value) : value;
}

/**
 * Queue jobs for a date range, or price one. Without `confirm` nothing is written and the response is
 * the count the page must show before it offers the write, so the number clicked is the number queued.
 * This endpoint only inserts queue rows; every request to TSETMC is still the worker's doing.
 */
export async function postCrawlEnqueue(
  prisma: PrismaClient,
  request: Request,
): Promise<Response> {
  try {
    if (!isSameOrigin(request)) {
      return forbidden("cross-origin request refused");
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return badRequest(["بدنه باید JSON باشد"]);
    }
    const parsed = enqueueBody.safeParse(body);
    if (!parsed.success) {
      // The page shows these verbatim, so they carry no `to:`-style field prefix: the Persian
      // messages already name the field in words.
      return badRequest(parsed.error.issues.map((issue) => issue.message));
    }
    const { kinds, from, to, days, confirm } = parsed.data;
    let range: { kinds: EnqueueKind[]; from: string; to: string };

    if (days) {
      // The cheap ask — "the last ten trading days" — wins over the inputs, so a stale date field
      // cannot silently decide what a preset button queued.
      const recent = await recentTradingDays(prisma, days);
      if (!recent) {
        return badRequest(["هنوز هیچ روز معامله‌شده‌ای در پایگاه داده نیست"]);
      }
      range = { kinds, ...recent };
    } else if (from) {
      range = { kinds, from, to: to ?? from };
    } else {
      return badRequest(["از تاریخ، یا تعداد روز معاملاتی لازم است"]);
    }

    const shownRange = { from: isoDay(range.from), to: isoDay(range.to) };

    if (confirm !== true) {
      const preview = await enqueueRange(prisma, { ...range, dryRun: true });
      return jsonResponse(
        {
          preview: true,
          // echoed so the page can show which days a `days` preset actually meant
          range: shownRange,
          ...preview,
          pending: await pendingJobCount(prisma, ALL_JOB_KINDS),
        },
        { cache: NO_STORE },
      );
    }

    const planned = await enqueueRange(prisma, { ...range, dryRun: true });
    if (planned.total > MAX_ENQUEUE_JOBS) {
      return badRequest([
        "این بازه از سقف مجاز بزرگ‌تر است؛ آن را به بازه‌های کوچک‌تر تقسیم کنید",
      ]);
    }
    const written = await enqueueRange(prisma, { ...range, dryRun: false });
    return jsonResponse(
      {
        preview: false,
        range: shownRange,
        ...written,
        pending: await pendingJobCount(prisma, ALL_JOB_KINDS),
        note: "queue rows only; nothing is fetched until a worker runs and the control row says RUNNING",
      },
      { cache: NO_STORE },
    );
  } catch (cause) {
    return serverError("/api/crawl/enqueue", cause);
  }
}
