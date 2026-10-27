import { statfsSync } from "node:fs";
import { tehranWallClock } from "@/lib/time";

export function isTehranMarketHours(now = new Date()): boolean {
  const { hour, minute } = tehranWallClock(now);
  const minutes = hour * 60 + minute;
  return minutes >= 9 * 60 && minutes < 12 * 60 + 30;
}

export function freeDiskGb(dir: string): number {
  const stats = statfsSync(dir);
  return (stats.bavail * stats.bsize) / 1024 ** 3;
}

export function assertDisk(dir: string, minFreeGb: number): void {
  const free = freeDiskGb(dir);
  if (free < minFreeGb) {
    throw new Error(`DISK_LOW: ${free.toFixed(1)} GB free, need ${minFreeGb}`);
  }
}

export type CircuitState = {
  consecutiveBlocked: number;
  blocked: boolean;
  reason?: string;
};

export function createCircuit(): CircuitState {
  return { consecutiveBlocked: 0, blocked: false };
}

export function noteOutcome(
  circuit: CircuitState,
  kind: "ok" | "retryable" | "blocked",
  reason?: string,
  threshold = 5,
): CircuitState {
  if (kind === "ok") {
    return { consecutiveBlocked: 0, blocked: false };
  }
  if (kind === "retryable") {
    return { ...circuit, consecutiveBlocked: 0 };
  }
  const consecutiveBlocked = circuit.consecutiveBlocked + 1;
  const blocked = consecutiveBlocked >= threshold || reason === "captcha";
  return {
    consecutiveBlocked,
    blocked,
    reason: blocked ? (reason ?? "blocked") : circuit.reason,
  };
}

export function classifyHttpBody(
  status: number,
  body: string,
): "ok" | "retryable" | "blocked" {
  if (status === 403 || status === 429) return "blocked";
  const trimmed = body.trim().slice(0, 200).toLowerCase();
  if (
    trimmed.includes("captcha") ||
    ((trimmed.startsWith("<!doctype") || trimmed.startsWith("<html")) &&
      status === 200)
  ) {
    return "blocked";
  }
  if (status >= 500 || status === 0) return "retryable";
  if (trimmed.startsWith("<!doctype") || trimmed.startsWith("<html")) {
    return "retryable";
  }
  if (status >= 200 && status < 300) return "ok";
  return "retryable";
}
