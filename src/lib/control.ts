import type { JobKind, PrismaClient } from "@prisma/client";

/** The web UI and the worker share this single row (docs/04). */
export const CONTROL_ID = 1;

export const ALL_JOB_KINDS: JobKind[] = [
  "DISCOVER_DAY",
  "INSTRUMENT_INFO",
  "DAILY_HISTORY",
  "TICKS",
];

export type ControlState = {
  desiredState: "RUNNING" | "PAUSED";
  blocked: boolean;
  blockedReason: string | null;
  workerState: string | null;
  currentJobKey: string | null;
  heartbeatAt: Date | null;
  kinds: JobKind[];
};

export async function ensureControl(
  prisma: PrismaClient,
  kinds: JobKind[] = ALL_JOB_KINDS,
): Promise<ControlState> {
  const existing = await prisma.crawlControl.findUnique({
    where: { id: CONTROL_ID },
  });
  if (existing) return existing as unknown as ControlState;
  return prisma.crawlControl.create({
    data: { id: CONTROL_ID, desiredState: "PAUSED", kinds },
  }) as unknown as ControlState;
}

export async function readControl(
  prisma: PrismaClient,
): Promise<ControlState | null> {
  const row = await prisma.crawlControl.findUnique({
    where: { id: CONTROL_ID },
  });
  return row as unknown as ControlState | null;
}

/** The worker calls this every loop so the UI can tell it is alive. */
export async function writeHeartbeat(
  prisma: PrismaClient,
  state: { workerState: string; currentJobKey: string | null },
): Promise<void> {
  await prisma.crawlControl.update({
    where: { id: CONTROL_ID },
    data: { heartbeatAt: new Date(), ...state },
  });
}

export async function setBlocked(
  prisma: PrismaClient,
  reason: string,
): Promise<void> {
  await prisma.crawlControl.update({
    where: { id: CONTROL_ID },
    data: { blocked: true, blockedReason: reason, workerState: "BLOCKED" },
  });
}

/** Also drops the stale BLOCKED state; the worker overwrites it on the next heartbeat. */
export async function clearBlocked(prisma: PrismaClient): Promise<void> {
  await prisma.crawlControl.update({
    where: { id: CONTROL_ID },
    data: { blocked: false, blockedReason: null, workerState: null },
  });
}

export async function setDesiredState(
  prisma: PrismaClient,
  desiredState: "RUNNING" | "PAUSED",
): Promise<void> {
  await prisma.crawlControl.update({
    where: { id: CONTROL_ID },
    data: { desiredState },
  });
}

/** `workerAlive` in the API is the heartbeat newer than 30 s (docs/07). */
export function isWorkerAlive(
  heartbeatAt: Date | null,
  now = new Date(),
  ttlMs = 30_000,
): boolean {
  if (!heartbeatAt) return false;
  return now.getTime() - heartbeatAt.getTime() < ttlMs;
}
