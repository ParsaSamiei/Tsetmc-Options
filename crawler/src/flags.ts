export type CliFlags = {
  command: string;
  from?: string;
  to?: string;
  limit?: number;
  insCode?: string;
  kind?: string;
  tf?: string;
  offline: boolean;
  dryRun: boolean;
  ignoreMarketHours: boolean;
  allDays: boolean;
  watch: boolean;
  autostart: boolean;
  resumeAfterBlock: boolean;
  /** `--last 10` prices or queues the ten newest days that actually traded */
  last?: number;
  /** `--no-post` keeps `crawl` on the network step only */
  noPost: boolean;
  /** `--reset` truncates every table before `ingest` rebuilds from the raw store */
  reset: boolean;
  help: boolean;
};

export function parseFlags(argv: string[]): CliFlags {
  const [command = "help", ...rest] = argv;
  const flags: CliFlags = {
    command,
    offline: false,
    dryRun: false,
    ignoreMarketHours: false,
    allDays: false,
    watch: false,
    autostart: false,
    resumeAfterBlock: false,
    noPost: false,
    reset: false,
    help: command === "help" || command === "--help" || command === "-h",
  };
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    const next = rest[i + 1];
    if (token === "--from" && next) {
      flags.from = next;
      i += 1;
    } else if (token === "--to" && next) {
      flags.to = next;
      i += 1;
    } else if (token === "--limit" && next) {
      flags.limit = Number(next);
      i += 1;
    } else if (token === "--insCode" && next) {
      flags.insCode = next;
      i += 1;
    } else if (token === "--kind" && next) {
      flags.kind = next;
      i += 1;
    } else if (token === "--tf" && next) {
      flags.tf = next;
      i += 1;
    } else if (token === "--last" && next) {
      flags.last = Number(next);
      i += 1;
    } else if (token === "--offline") flags.offline = true;
    else if (token === "--dry-run") flags.dryRun = true;
    else if (token === "--ignore-market-hours") flags.ignoreMarketHours = true;
    else if (token === "--all-days") flags.allDays = true;
    else if (token === "--watch") flags.watch = true;
    else if (token === "--autostart") flags.autostart = true;
    else if (token === "--resume-after-block") flags.resumeAfterBlock = true;
    else if (token === "--no-post") flags.noPost = true;
    else if (token === "--reset") flags.reset = true;
    else if (token === "--help" || token === "-h") flags.help = true;
  }
  return flags;
}
