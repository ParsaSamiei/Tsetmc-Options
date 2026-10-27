import { NextResponse } from "next/server";
import type { z, ZodTypeAny } from "zod";

/** Data barely changes after a crawl, but the UI polls, so 60 s is enough (docs/07). */
export const READ_CACHE = "public, max-age=60";
export const NO_STORE = "no-store";

export type Parsed<T> = { ok: true; data: T } | { ok: false; issues: string[] };

export function parseQuery<S extends ZodTypeAny>(
  schema: S,
  searchParams: URLSearchParams,
): Parsed<z.output<S>> {
  const raw: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    if (value !== "") raw[key] = value;
  });
  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, data: result.data as z.output<S> };
  return {
    ok: false,
    issues: result.error.issues.map(
      (issue) => `${issue.path.join(".") || "query"}: ${issue.message}`,
    ),
  };
}

/**
 * Raw SQL returns `bigint` for the counts this project casts in Postgres. JSON has no bigint, and
 * a tick volume never approaches 2^53, so a safe integer becomes a number and anything else stays
 * a string rather than silently losing precision.
 */
export function asJson(value: unknown): unknown {
  if (typeof value === "bigint") {
    return Number.isSafeInteger(Number(value))
      ? Number(value)
      : value.toString();
  }
  if (Array.isArray(value)) return value.map(asJson);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, asJson(item)]),
    );
  }
  return value;
}

export function jsonResponse(
  data: unknown,
  init: { status?: number; cache?: string } = {},
): NextResponse {
  return NextResponse.json(asJson(data) ?? {}, {
    status: init.status ?? 200,
    headers: { "Cache-Control": init.cache ?? READ_CACHE },
  });
}

export function badRequest(issues: string[]): NextResponse {
  return jsonResponse(
    { error: "Invalid request", details: issues },
    { status: 400, cache: NO_STORE },
  );
}

export function notFound(what: string): NextResponse {
  return jsonResponse(
    { error: `${what} not found` },
    { status: 404, cache: NO_STORE },
  );
}

export function conflict(message: string): NextResponse {
  return jsonResponse({ error: message }, { status: 409, cache: NO_STORE });
}

export function forbidden(message: string): NextResponse {
  return jsonResponse({ error: message }, { status: 403, cache: NO_STORE });
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * There is no login (docs/07), so the only write endpoint at least refuses a request that came
 * from another origin. The real protection is that both dev and Docker bind to 127.0.0.1.
 * `localhost` and `127.0.0.1` are the same local server, so opening the app by either name must
 * still let the page write.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const wanted = new URL(request.url);
    const from = new URL(origin);
    if (from.port !== wanted.port) return false;
    return (
      from.host === wanted.host ||
      (LOOPBACK.has(from.hostname) && LOOPBACK.has(wanted.hostname))
    );
  } catch {
    return false;
  }
}

/** Handlers must never echo SQL or a driver message to the client (docs/07). */
export function serverError(route: string, cause: unknown): NextResponse {
  console.error(`[${route}]`, cause);
  return jsonResponse(
    { error: "Internal error while serving this request" },
    { status: 500, cache: NO_STORE },
  );
}
