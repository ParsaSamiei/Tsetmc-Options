import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { discoverRelative, writeGzipAtomic } from "./rawStore";

describe("writeGzipAtomic", () => {
  it("writes gzip that inflates to the original body", () => {
    const root = mkdtempSync(path.join(tmpdir(), "raw-"));
    const body = Buffer.from('{"tradeHistory":[]}');
    const stored = writeGzipAtomic(root, discoverRelative("20261017"), body);
    const onDisk = readFileSync(path.join(root, stored.relativePath));
    expect(gunzipSync(onDisk).equals(body)).toBe(true);
    expect(stored.sha256).toHaveLength(64);
  });
});
