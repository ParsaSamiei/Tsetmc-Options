import { spawn, type ChildProcess } from "node:child_process";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

/**
 * `npm run dev` runs the app and the crawl worker together: the queue only moves while a worker
 * process is alive (docs/05), so restarting the app must restart the worker too. Arguments after
 * `--` go to `next dev` (`npm run dev -- -p 3001`).
 *
 * One worker at a time: do not also run the Docker `crawler` service, or the request rate doubles.
 */

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const bin = (name: string) => join(root, "node_modules", ".bin", name);

type Child = {
  label: "web" | "crawler";
  process: ChildProcess;
  exited: boolean;
};

const children: Child[] = [];
let shuttingDown = false;

function start(label: Child["label"], command: string, args: string[]): void {
  const child = spawn(command, args, {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    // Own process group: the terminal's Ctrl-C reaches this script, which forwards it once.
    detached: true,
  });
  const entry: Child = { label, process: child, exited: false };
  children.push(entry);

  for (const stream of [child.stdout, child.stderr]) {
    if (!stream) continue;
    createInterface({ input: stream }).on("line", (line) => {
      process.stdout.write(`[${label}] ${line}\n`);
    });
  }

  child.on("exit", (code, signal) => {
    entry.exited = true;
    process.stdout.write(`[${label}] exited (${signal ?? `code ${code}`})\n`);
    if (label === "web") {
      shutdown(code ?? 1);
    } else if (!shuttingDown) {
      process.stdout.write(
        "[dev] the crawl worker stopped; queued jobs wait until it runs again (npm run crawler -- work)\n",
      );
    }
  });
}

function signalAll(signal: NodeJS.Signals): void {
  for (const entry of children) {
    if (entry.exited || entry.process.pid === undefined) continue;
    try {
      process.kill(-entry.process.pid, signal);
    } catch {
      entry.process.kill(signal);
    }
  }
}

function shutdown(code: number): void {
  if (shuttingDown) return;
  shuttingDown = true;
  signalAll("SIGTERM");
  const deadline = setTimeout(() => {
    signalAll("SIGKILL");
    process.exit(code);
  }, 15_000);
  deadline.unref();
  const poll = setInterval(() => {
    if (children.every((entry) => entry.exited)) {
      clearInterval(poll);
      clearTimeout(deadline);
      process.exit(code);
    }
  }, 200);
}

process.on("SIGINT", () => {
  if (shuttingDown) {
    signalAll("SIGKILL");
    process.exit(130);
  }
  process.stdout.write(
    "\n[dev] stopping the web app and the crawl worker (Ctrl-C again to force)\n",
  );
  shutdown(0);
});
process.on("SIGTERM", () => shutdown(0));

start("web", bin("next"), ["dev", ...process.argv.slice(2)]);
start("crawler", bin("tsx"), ["crawler/src/cli.ts", "work"]);
