import { describe, expect, it } from "vitest";
import { ENDPOINTS } from "./cookbook";
import { API_PREFIX, openApiDocument } from "./openapi";
import nextConfig from "../../next.config";

type Operation = {
  operationId?: string;
  parameters?: { name: string; in: string; required?: boolean }[];
  requestBody?: {
    content: {
      "application/json": {
        schema: {
          properties: Record<string, unknown>;
          required?: string[];
        };
      };
    };
  };
  responses: Record<
    string,
    { content?: { "application/json"?: { example?: unknown } } }
  >;
};

type Document = {
  openapi: string;
  info: { version: string };
  paths: Record<string, Record<string, Operation>>;
};

const doc = openApiDocument() as Document;

describe("OpenAPI document", () => {
  it("is OpenAPI 3.1 and carries the v1 version", () => {
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.info.version).toBe("1.0.0");
  });

  it("documents every route under the v1 prefix and nothing unversioned", () => {
    const expected = ENDPOINTS.map(
      (spec) => `${API_PREFIX}${spec.path.replace(/^\/api/, "")}`,
    ).sort();
    const actual = Object.keys(doc.paths)
      .filter((path) => path !== `${API_PREFIX}/openapi.json`)
      .sort();
    expect(actual).toEqual(expected);
    expect(actual.every((path) => path.startsWith("/api/v1/"))).toBe(true);
    expect(actual.some((path) => path.includes("/api/v1/api/"))).toBe(false);
  });

  it("declares path parameters as required and reuses cookbook samples", () => {
    for (const spec of ENDPOINTS) {
      const path = `${API_PREFIX}${spec.path.replace(/^\/api/, "")}`;
      const operation = doc.paths[path]![spec.method.toLowerCase()]!;
      expect(operation.operationId).toBe(spec.slug);
      expect((operation.parameters ?? []).length).toBe(spec.params.length);
      for (const param of operation.parameters ?? []) {
        if (param.in === "path") expect(param.required).toBe(true);
      }
      const example =
        operation.responses["200"]?.content?.["application/json"]?.example;
      // A broken cookbook shape must not silently become an empty example.
      expect(example).toEqual(JSON.parse(spec.shape));
    }
  });

  it("describes both write bodies with their required fields", () => {
    const writes = ENDPOINTS.filter((spec) => spec.body);
    expect(writes.map((spec) => spec.slug)).toEqual([
      "crawlControl",
      "crawlEnqueue",
    ]);
    for (const spec of writes) {
      const path = `${API_PREFIX}${spec.path.replace(/^\/api/, "")}`;
      const operation = doc.paths[path]!.post!;
      const schema = operation.requestBody!.content["application/json"].schema;
      expect(Object.keys(schema.properties).sort()).toEqual(
        spec.body!.map((field) => field.name).sort(),
      );
      expect(schema.required).toEqual(
        spec.body!.filter((field) => field.required).map((field) => field.name),
      );
      expect(operation.responses["409"]).toBeTruthy();
    }
  });

  it("is stable JSON, safe to serve from a static route", () => {
    expect(JSON.stringify(openApiDocument())).toBe(JSON.stringify(doc));
  });
});

describe("v1 routing", () => {
  it("rewrites /api/v1/* to the existing handlers, spec first", async () => {
    const rewrites = (await nextConfig.rewrites?.()) as
      | { source: string; destination: string }[]
      | undefined;
    expect(rewrites?.map((rule) => [rule.source, rule.destination])).toEqual([
      ["/api/v1/openapi.json", "/openapi.json"],
      ["/api/v1/:path*", "/api/:path*"],
    ]);
  });
});
