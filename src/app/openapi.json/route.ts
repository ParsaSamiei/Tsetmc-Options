import { NO_STORE, jsonResponse } from "@/lib/api";
import { openApiDocument } from "@/lib/openapi";

/** Static text: no database, so the spec is built once and served from the build. */
export const dynamic = "force-static";

export function GET(): Response {
  return jsonResponse(openApiDocument(), { cache: NO_STORE });
}
