import { z } from "zod";

/** A shape check alone accepts 2026-13-99, which would reach Postgres and throw. */
const DATE = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(value)), "not a calendar date");

const ISO_TIMESTAMP = z
  .string()
  .datetime({ message: "expected an ISO 8601 timestamp" });

/** Query strings arrive as text, so every number is coerced and then bounded. */
const PAGE = z.coerce.number().int().min(1).default(1);
const PAGE_SIZE = z.coerce.number().int().min(1).max(200).default(50);

/** Ticks and candles are capped so one request cannot pull millions of rows (docs/07). */
const TICK_LIMIT = z.coerce.number().int().min(1).max(5000).default(1000);
const CANDLE_LIMIT = z.coerce.number().int().min(1).max(5000).default(5000);

export const instrumentsQuery = z.object({
  underlying: z.string().min(1).optional(),
  type: z.enum(["CALL", "PUT"]).optional(),
  expiryFrom: DATE.optional(),
  expiryTo: DATE.optional(),
  strikeMin: z.coerce.number().int().optional(),
  strikeMax: z.coerce.number().int().optional(),
  q: z.string().min(1).optional(),
  hasTicks: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  /** Expiry relative to today in Tehran; absent means both expired and not-yet-expired. */
  expiryState: z.enum(["active", "expired"]).optional(),
  sort: z.enum(["symbol", "expiryAsc", "expiryDesc"]).default("symbol"),
  insCode: z.string().min(1).optional(),
  page: PAGE,
  pageSize: PAGE_SIZE,
});

export const dailyQuery = z.object({
  from: DATE.optional(),
  to: DATE.optional(),
});

export const ticksQuery = z.object({
  date: DATE,
  cursor: z.string().min(1).optional(),
  /** `desc` walks the day backwards from its last trade; the cursor means "older than this". */
  order: z.enum(["asc", "desc"]).default("asc"),
  limit: TICK_LIMIT,
});

export const candlesQuery = z.object({
  tf: z.enum(["M1", "M5", "M15", "H1"]),
  from: DATE.optional(),
  to: DATE.optional(),
  limit: CANDLE_LIMIT,
});

export const lastPriceQuery = z.object({ at: ISO_TIMESTAMP });

export const chainQuery = z.object({
  underlying: z.string().min(1),
  expiry: DATE,
  at: ISO_TIMESTAMP,
});

export const streamQuery = z.object({
  underlying: z.string().min(1),
  date: DATE,
  cursor: z.string().min(1).optional(),
  limit: TICK_LIMIT,
});

export const gapsQuery = z.object({
  status: z
    .enum(["OK", "MISMATCH", "MISSING_RAW", "NO_DAILY", "PARSE_ERROR"])
    .optional(),
  page: PAGE,
  pageSize: PAGE_SIZE,
});

/**
 * The coverage calendar asks for one Jalali month expressed as a Gregorian range; without a range
 * it falls back to the newest `days` traded days.
 */
export const coverageQuery = z
  .object({
    days: z.coerce.number().int().min(1).max(180).default(30),
    from: DATE.optional(),
    to: DATE.optional(),
  })
  .refine((value) => (value.from === undefined) === (value.to === undefined), {
    message: "from and to are given together",
  })
  .refine(
    (value) =>
      !value.from ||
      !value.to ||
      (Date.parse(value.from) <= Date.parse(value.to) &&
        Date.parse(value.to) - Date.parse(value.from) <= 400 * 86400000),
    { message: "a coverage range runs from <= to and at most 400 days" },
  );

export const controlBody = z.object({
  action: z.enum(["start", "pause", "clear-block"]),
  confirm: z.boolean().optional(),
});

/**
 * What the crawl page may put in the queue. `INSTRUMENT_INFO` is absent on purpose: processing a
 * discover day already enqueues the identity jobs for whatever it found (see `crawler/discover.ts`).
 *
 * The page prints `details[0]` verbatim and docs/12 forbids English in the UI, so this body — and
 * only this body — answers in Persian. Every other schema keeps the English developer messages.
 */
const DATE_FA = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "فرمت تاریخ باید YYYY-MM-DD باشد")
  .refine(
    (value) => !Number.isNaN(Date.parse(value)),
    "چنین تاریخی وجود ندارد",
  );

export const enqueueBody = z
  .object({
    kinds: z
      .enum(["DISCOVER_DAY", "DAILY_HISTORY", "TICKS"], {
        errorMap: () => ({ message: "چنین نوع کاری مجاز نیست" }),
      })
      .array()
      .min(1, "حداقل یک نوع کار را انتخاب کنید")
      .max(3, "بیش از سه نوع کار وجود ندارد"),
    from: DATE_FA.optional(),
    to: DATE_FA.optional(),
    /** the newest N days that actually traded; cheaper to ask for than a date range */
    days: z.coerce
      .number()
      .int()
      .min(1, "تعداد روز باید حداقل ۱ باشد")
      .max(60, "بیش از ۶۰ روز معاملاتی یک‌باره نمی‌شود خواست")
      .optional(),
    confirm: z.boolean().optional(),
  })
  .refine((body) => new Set(body.kinds).size === body.kinds.length, {
    message: "هر نوع کار را یک بار انتخاب کنید",
    path: ["kinds"],
  })
  .refine((body) => Boolean(body.from) || body.days !== undefined, {
    message: "از تاریخ، یا تعداد روز معاملاتی لازم است",
    path: ["from"],
  })
  .refine((body) => Boolean(body.from) || !body.to, {
    message: "تا تاریخ بدون از تاریخ معنا ندارد",
    path: ["to"],
  })
  .refine((body) => !body.to || !body.from || body.to >= body.from, {
    message: "تا تاریخ نباید پیش از از تاریخ باشد",
    path: ["to"],
  });

export const idParam = z.coerce.number().int().positive();

export type InstrumentsInput = z.infer<typeof instrumentsQuery>;
export type TicksInput = z.infer<typeof ticksQuery>;
export type CandlesInput = z.infer<typeof candlesQuery>;
export type ChainInput = z.infer<typeof chainQuery>;
export type StreamInput = z.infer<typeof streamQuery>;
export type GapsInput = z.infer<typeof gapsQuery>;
export type RangeInput = z.infer<typeof dailyQuery>;
export type ControlInput = z.infer<typeof controlBody>;
export type EnqueueInput = z.infer<typeof enqueueBody>;
