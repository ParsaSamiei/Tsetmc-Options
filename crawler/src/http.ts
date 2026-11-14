import { TSETMC_HEADERS } from "@/lib/tsetmc";
import { classifyHttpBody } from "@/lib/guards";

export type Fetched = {
  status: number;
  body: string;
  kind: "ok" | "retryable" | "blocked";
};

export type FetchFn = (
  url: string,
  opts?: { timeoutMs?: number },
) => Promise<Fetched>;

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createFetcher(opts: {
  timeoutMs: number;
  delayMs: number;
  fetchImpl?: typeof fetch;
}): FetchFn {
  const fetchImpl = opts.fetchImpl ?? fetch;
  let lastAt = 0;
  return async (
    url: string,
    callOpts?: { timeoutMs?: number },
  ): Promise<Fetched> => {
    const wait = lastAt + opts.delayMs - Date.now();
    if (wait > 0) await delay(wait);
    lastAt = Date.now();
    try {
      const response = await fetchImpl(url, {
        headers: TSETMC_HEADERS,
        signal: AbortSignal.timeout(callOpts?.timeoutMs ?? opts.timeoutMs),
      });
      const body = await response.text();
      return {
        status: response.status,
        body,
        kind: classifyHttpBody(response.status, body),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // status 0 means the fetch threw (timeout, network reset) and no server body arrived. The
      // message is a diagnostic, NOT a response body: callers must retry without persisting it as
      // raw (see processTicksDay), or the raw store fills with error text the cleaner can't read.
      return { status: 0, body: message, kind: "retryable" };
    }
  };
}
