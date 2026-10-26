export type ErrorKind = "ok" | "retryable" | "blocked";

/**
 * Crawler errors carry the HTTP status and whether the circuit breaker should count them.
 * A network/5xx problem is retryable; 403/429/HTML is a block and must stop the crawl (docs/05).
 */
export class CrawlError extends Error {
  readonly kind: ErrorKind;
  readonly httpStatus: number;

  constructor(kind: ErrorKind, httpStatus: number, message: string) {
    super(message);
    this.name = "CrawlError";
    this.kind = kind;
    this.httpStatus = httpStatus;
  }
}

export function asCrawlError(error: unknown): CrawlError {
  if (error instanceof CrawlError) return error;
  const message = error instanceof Error ? error.message : String(error);
  return new CrawlError("retryable", 0, message);
}
