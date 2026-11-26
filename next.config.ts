import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: projectRoot,
  /**
   * v1 is a namespace over the same handlers the UI uses: one implementation, one set of tests,
   * two paths. The spec route has its own file and is matched first, so it is not rewritten to a
   * non-existent `/api/openapi.json`.
   */
  async rewrites() {
    return [
      { source: "/api/v1/openapi.json", destination: "/openapi.json" },
      { source: "/api/v1/:path*", destination: "/api/:path*" },
    ];
  },
};

export default nextConfig;
