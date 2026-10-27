import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  asJson,
  badRequest,
  isSameOrigin,
  jsonResponse,
  NO_STORE,
  parseQuery,
} from "@/lib/api";

describe("json helpers", () => {
  it("serializes bigint counts as numbers while they stay safe", () => {
    expect(asJson({ total: 42n, volume: [7n, 9007199254740992n] })).toEqual({
      total: 42,
      volume: [7, "9007199254740992"],
    });
  });

  it("leaves dates and scalars untouched", () => {
    const date = new Date("2026-10-17T06:30:00.000Z");
    expect(asJson({ date, n: 3, s: "x", nil: null })).toEqual({
      date,
      n: 3,
      s: "x",
      nil: null,
    });
  });

  it("caches reads and never caches errors", async () => {
    const ok = jsonResponse({ rows: [] });
    expect(ok.headers.get("cache-control")).toBe("public, max-age=60");
    const err = badRequest(["page: expected a number"]);
    expect(err.status).toBe(400);
    expect(err.headers.get("cache-control")).toBe(NO_STORE);
    expect(await err.json()).toEqual({
      error: "Invalid request",
      details: ["page: expected a number"],
    });
  });
});

describe("query validation", () => {
  const schema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    tf: z.enum(["M1", "H1"]).optional(),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  });

  it("applies defaults and coerces numbers", () => {
    const parsed = parseQuery(
      schema,
      new URLSearchParams({ page: "3", tf: "M1" }),
    );
    expect(parsed).toEqual({ ok: true, data: { page: 3, tf: "M1" } });
  });

  it("names every field that failed", () => {
    const parsed = parseQuery(
      schema,
      new URLSearchParams({ page: "0", tf: "M7", date: "17/10/2026" }),
    );
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.issues.join("\n")).toContain("page:");
      expect(parsed.issues.join("\n")).toContain("tf:");
      expect(parsed.issues.join("\n")).toContain("date:");
    }
  });

  it("treats an empty parameter as absent, so links with blank inputs still work", () => {
    const parsed = parseQuery(schema, new URLSearchParams({ page: "" }));
    expect(parsed).toEqual({ ok: true, data: { page: 1 } });
  });
});

describe("same-origin guard", () => {
  const request = (origin?: string) =>
    new Request("http://127.0.0.1:3000/api/crawl/control", {
      headers: origin ? { origin } : {},
    });

  it("accepts same-origin and headerless requests", () => {
    expect(isSameOrigin(request("http://127.0.0.1:3000"))).toBe(true);
    expect(isSameOrigin(request())).toBe(true);
  });

  it("refuses another origin or a malformed one", () => {
    expect(isSameOrigin(request("http://evil.example"))).toBe(false);
    expect(isSameOrigin(request("not a url"))).toBe(false);
  });

  it("treats localhost and 127.0.0.1 as the same local server", () => {
    // Next reports the dev request URL as `localhost` while a page opened by IP sends that origin.
    const byName = new Request("http://localhost:3000/api/crawl/enqueue", {
      headers: { origin: "http://127.0.0.1:3000" },
    });
    expect(isSameOrigin(byName)).toBe(true);
    const otherPort = new Request("http://localhost:3000/api/crawl/enqueue", {
      headers: { origin: "http://127.0.0.1:4000" },
    });
    expect(isSameOrigin(otherPort)).toBe(false);
  });
});
