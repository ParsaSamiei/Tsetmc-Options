import { describe, expect, it } from "vitest";
import { discoverJobKey, infoJobKey } from "@/lib/queue";
import { parseFlags } from "./flags";

describe("job keys", () => {
  it("are idempotent for the same day and insCode", () => {
    expect(discoverJobKey("20261017")).toBe("DISCOVER_DAY:20261017");
    expect(infoJobKey("637801642303120")).toBe(
      "INSTRUMENT_INFO:637801642303120",
    );
  });
});

describe("parseFlags", () => {
  it("reads discover flags", () => {
    const flags = parseFlags([
      "discover",
      "--from",
      "2026-10-17",
      "--to",
      "2026-10-17",
      "--offline",
      "--limit",
      "1",
    ]);
    expect(flags).toMatchObject({
      command: "discover",
      from: "2026-10-17",
      to: "2026-10-17",
      offline: true,
      limit: 1,
    });
  });
});
