import http from "node:http";
import type { AddressInfo } from "node:net";

export type MockResponse = { status: number; body: string };

export type MockServer = {
  baseUrl: string;
  requests: string[];
  close: () => Promise<void>;
};

/**
 * Local stand-in for cdn.tsetmc.com. Tests never hit the real site (docs/09):
 * the handler decides the status/body per path, so blocks and flakes are reproducible.
 */
export async function startMockServer(
  respond: (requestPath: string, seen: number) => MockResponse,
): Promise<MockServer> {
  const counts = new Map<string, number>();
  const requests: string[] = [];

  const server = http.createServer((req, res) => {
    const key = req.url ?? "";
    requests.push(key);
    const seen = (counts.get(key) ?? 0) + 1;
    counts.set(key, seen);
    const answer = respond(key, seen);
    res.writeHead(answer.status, { "content-type": "application/json" });
    res.end(answer.body);
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    requests,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      ),
  };
}
