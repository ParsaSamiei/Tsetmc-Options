import { createHash } from "node:crypto";
import {
  mkdirSync,
  openSync,
  closeSync,
  fsyncSync,
  renameSync,
  writeFileSync,
  readFileSync,
  existsSync,
} from "node:fs";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";

export type StoredRaw = {
  relativePath: string;
  bytes: number;
  sha256: string;
};

export function gzipPath(
  root: string,
  parts: string[],
): { absolute: string; relative: string } {
  const relative = path.join(...parts);
  return { absolute: path.join(root, relative), relative };
}

export function writeGzipAtomic(
  root: string,
  parts: string[],
  uncompressed: Buffer,
): StoredRaw {
  const { absolute, relative } = gzipPath(root, parts);
  mkdirSync(path.dirname(absolute), { recursive: true });
  const tmp = `${absolute}.${process.pid}.${Date.now()}.tmp`;
  const gz = gzipSync(uncompressed);
  writeFileSync(tmp, gz);
  const fd = openSync(tmp, "r");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(tmp, absolute);
  return {
    relativePath: relative.split(path.sep).join("/"),
    bytes: uncompressed.length,
    sha256: createHash("sha256").update(uncompressed).digest("hex"),
  };
}

export function readGzip(root: string, relativePath: string): Buffer {
  const absolute = path.join(root, relativePath);
  return gunzipSync(readFileSync(absolute));
}

export function rawExists(root: string, parts: string[]): boolean {
  return existsSync(gzipPath(root, parts).absolute);
}

export function discoverRelative(yyyymmdd: string): string[] {
  return ["discover", `${yyyymmdd}.json.gz`];
}

export function infoRelative(insCode: string): string[] {
  return ["info", `${insCode}.json.gz`];
}

export function watchRelative(): string[] {
  return ["watch", "option-market-watch-1.json.gz"];
}

export function dailyRelative(insCode: string): string[] {
  return ["daily", `${insCode}.json.gz`];
}

export function ticksRelative(insCode: string, yyyymmdd: string): string[] {
  return ["ticks", insCode, `${yyyymmdd}.json.gz`];
}
