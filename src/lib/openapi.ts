import {
  ENDPOINTS,
  GROUPS,
  paramLabels,
  type BodySpec,
  type EndpointSpec,
  type ParamSpec,
} from "@/lib/cookbook";
import { fa } from "@/lib/fa";

/**
 * OpenAPI 3.1 for the v1 API, generated from the same catalogue that drives `/cookbook`.
 * There is no second list of endpoints to keep in sync: add a route handler, add its cookbook
 * entry, and both the Persian cookbook and this machine-readable document follow.
 */
export const API_VERSION = "1.0.0";
export const API_PREFIX = "/api/v1";

type Schema = Record<string, unknown>;

function withOptions(
  schema: Schema,
  options: readonly string[] | undefined,
): Schema {
  return options && options.length > 0
    ? { ...schema, enum: [...options] }
    : schema;
}

function paramSchema(param: ParamSpec): Schema {
  switch (param.kind) {
    case "number":
    case "instrument":
      return { type: "integer" };
    case "boolean":
      return { type: "boolean" };
    case "date":
      return { type: "string", format: "date" };
    case "datetime":
      return { type: "string", format: "date-time" };
    case "enum":
      return withOptions({ type: "string" }, param.options);
    default:
      return { type: "string" };
  }
}

function bodySchema(field: BodySpec): Schema {
  switch (field.kind) {
    case "list":
      return {
        type: "array",
        items: withOptions({ type: "string" }, field.options),
      };
    case "number":
      return { type: "integer" };
    case "boolean":
      return { type: "boolean" };
    case "date":
      return { type: "string", format: "date" };
    default:
      return withOptions({ type: "string" }, field.options);
  }
}

/** The cookbook's shape strings are honest sample answers; reuse them as examples. */
function exampleOf(spec: EndpointSpec): unknown {
  try {
    return JSON.parse(spec.shape) as unknown;
  } catch {
    return {};
  }
}

function parametersOf(spec: EndpointSpec): Record<string, unknown>[] {
  const labels = paramLabels(spec.slug);
  return spec.params.map((param) => {
    const schema = paramSchema(param);
    return {
      name: param.name,
      in: param.where,
      required: param.required ?? param.where === "path",
      description: labels[param.name]?.hint ?? labels[param.name]?.label ?? "",
      schema: param.default ? { ...schema, default: param.default } : schema,
      ...(param.sample ? { example: param.sample } : {}),
    };
  });
}

function requestBodyOf(
  spec: EndpointSpec,
): Record<string, unknown> | undefined {
  if (!spec.body) return undefined;
  const properties = Object.fromEntries(
    spec.body.map((field) => [field.name, bodySchema(field)]),
  );
  const required = spec.body
    .filter((field) => field.required)
    .map((field) => field.name);
  return {
    required: true,
    content: {
      "application/json": {
        schema: {
          type: "object",
          properties,
          ...(required.length > 0 ? { required } : {}),
        },
      },
    },
  };
}

const ERROR_SCHEMA: Schema = {
  type: "object",
  required: ["error"],
  properties: {
    error: { type: "string" },
    details: {
      type: "array",
      items: { type: "string" },
      description: "Validation issues, when the request was rejected by zod",
    },
  },
};

function operationOf(spec: EndpointSpec): Record<string, unknown> {
  const text = fa.cookbook.endpoints[spec.slug];
  const responses: Record<string, unknown> = {
    "200": {
      description: text.response,
      content: {
        "application/json": {
          schema: { type: "object" },
          example: exampleOf(spec),
        },
      },
    },
    "400": {
      description: "Invalid query or body",
      content: {
        "application/json": { schema: { $ref: "#/components/schemas/Error" } },
      },
    },
    "404": {
      description: "Unknown instrument or underlying",
      content: {
        "application/json": { schema: { $ref: "#/components/schemas/Error" } },
      },
    },
    "500": {
      description: "Internal error",
      content: {
        "application/json": { schema: { $ref: "#/components/schemas/Error" } },
      },
    },
  };
  if (spec.method === "POST") {
    responses["409"] = {
      description: "Conflicting crawl state",
      content: {
        "application/json": { schema: { $ref: "#/components/schemas/Error" } },
      },
    };
  }
  return {
    operationId: spec.slug,
    summary: text.title,
    description: text.summary,
    tags: [spec.group],
    ...(spec.params.length > 0 ? { parameters: parametersOf(spec) } : {}),
    ...(requestBodyOf(spec) ? { requestBody: requestBodyOf(spec) } : {}),
    responses,
  };
}

export function openApiDocument(): Record<string, unknown> {
  const paths: Record<string, unknown> = {};
  for (const spec of ENDPOINTS) {
    const path = `${API_PREFIX}${spec.path.replace(/^\/api/, "")}`;
    paths[path] = { [spec.method.toLowerCase()]: operationOf(spec) };
  }
  paths[`${API_PREFIX}/openapi.json`] = {
    get: {
      operationId: "openapi",
      summary: "This OpenAPI document",
      tags: ["api"],
      responses: {
        "200": {
          description: "The OpenAPI 3.1 document for the v1 API",
          content: {
            "application/json": { schema: { type: "object" } },
          },
        },
      },
    },
  };

  return {
    openapi: "3.1.0",
    info: {
      title: "TSETMC Options Tick API",
      version: API_VERSION,
      description:
        "Local read-only-by-default API for the cleaned Iranian options tick dataset. " +
        "Every path is served under /api/v1; the unversioned /api/* paths are the same " +
        "handlers and remain for the UI. No authentication: the server binds to localhost. " +
        "Query parameters are validated with zod, dates are YYYY-MM-DD and timestamps are " +
        "ISO 8601 in UTC, prices are integer rials.",
    },
    servers: [{ url: "/", description: "This server (localhost)" }],
    tags: [
      ...GROUPS.map((group) => ({
        name: group.key,
        description: group.label,
      })),
      { name: "api", description: "API metadata" },
    ],
    paths,
    components: { schemas: { Error: ERROR_SCHEMA } },
  };
}
