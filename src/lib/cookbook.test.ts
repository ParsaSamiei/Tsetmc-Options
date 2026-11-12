import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fa } from "./fa";
import {
  ENDPOINTS,
  GROUPS,
  RECIPES,
  bodyLabels,
  buildBody,
  buildPath,
  buildQuery,
  endpoint,
  endpointsOf,
  initialValues,
  paramLabels,
  recipeText,
  requestUrl,
  type EndpointSpec,
} from "./cookbook";

const PERSIAN = /[؀-ۿ]/;

/** Every route handler on disk, as the catalogue writes it: `src/app/api/chain/route.ts` is `/api/chain`. */
function routeTemplates(
  dir = path.join(process.cwd(), "src/app/api"),
  base = "/api",
): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const segment = entry.name.replace(/^\[(\w+)\]$/, "{id}");
    found.push(
      ...routeTemplates(path.join(dir, entry.name), `${base}/${segment}`),
    );
  }
  if (readdirSync(dir).includes("route.ts")) found.push(base);
  return found;
}

describe("the cookbook covers the real API", () => {
  it("has one catalogue entry per route handler", () => {
    expect(ENDPOINTS.map((spec) => spec.path).sort()).toEqual(
      routeTemplates().sort(),
    );
  });

  it("puts every endpoint in exactly one group", () => {
    const grouped = GROUPS.flatMap((group) => endpointsOf(group.key));
    expect(grouped.length).toBe(ENDPOINTS.length);
    expect(new Set(grouped.map((spec) => spec.slug)).size).toBe(
      ENDPOINTS.length,
    );
  });

  it("links only to endpoints and documents that exist", () => {
    const slugs = new Set(ENDPOINTS.map((spec) => spec.slug));
    const files = new Set(
      ENDPOINTS.flatMap((spec) => spec.docs.map((doc) => doc.file)),
    );
    for (const spec of ENDPOINTS) {
      for (const related of spec.related) {
        expect(slugs.has(related)).toBe(true);
        expect(related).not.toBe(spec.slug);
      }
      for (const doc of spec.docs) {
        expect(files.has(doc.file)).toBe(true);
        expect(doc.label).toMatch(PERSIAN);
      }
    }
  });

  it("marks only GETs as runnable from the page", () => {
    for (const spec of ENDPOINTS) {
      expect(spec.runnable).toBe(spec.method === "GET");
    }
    expect(
      ENDPOINTS.filter((spec) => !spec.runnable).map((spec) => spec.slug),
    ).toEqual(["crawlControl", "crawlEnqueue"]);
  });
});

describe("the cookbook speaks Persian", () => {
  it("labels every endpoint with a title, a summary, a shape and a note", () => {
    for (const spec of ENDPOINTS) {
      const text = fa.cookbook.endpoints[spec.slug];
      expect(text.title).toMatch(PERSIAN);
      expect(text.summary.length).toBeGreaterThan(40);
      expect(text.summary).toMatch(PERSIAN);
      expect(text.response).toMatch(PERSIAN);
      expect(text.notes.length).toBeGreaterThan(0);
      for (const note of text.notes) expect(note).toMatch(PERSIAN);
    }
  });

  it("explains every parameter and body field, and nothing extra", () => {
    for (const spec of ENDPOINTS) {
      const labels = paramLabels(spec.slug);
      expect(Object.keys(labels).sort()).toEqual(
        spec.params.map((param) => param.name).sort(),
      );
      for (const name of Object.keys(labels)) {
        expect(labels[name]?.label).toMatch(PERSIAN);
        expect(labels[name]?.hint).toMatch(PERSIAN);
      }

      const bodies = bodyLabels(spec.slug);
      expect(Object.keys(bodies ?? {}).sort()).toEqual(
        (spec.body ?? []).map((field) => field.name).sort(),
      );
    }
  });

  it("keeps the group and convention labels in Persian", () => {
    for (const group of GROUPS) expect(group.label).toMatch(PERSIAN);
    expect(fa.cookbook.conventions).toMatch(PERSIAN);
    for (const item of fa.cookbook.conventionItems)
      expect(item).toMatch(PERSIAN);
  });
});

describe("recipes chain endpoints that answer each other", () => {
  it("has one Persian step for each step", () => {
    for (const recipe of RECIPES) {
      const text = recipeText(recipe.slug);
      expect(recipe.slugs.length).toBe(text.steps.length);
      expect(text.title).toMatch(PERSIAN);
      expect(text.goal).toMatch(PERSIAN);
      for (const step of text.steps) expect(step).toMatch(PERSIAN);
      for (const slug of recipe.slugs) expect(endpoint(slug)).toBeTruthy();
    }
  });

  it("covers every recipe in fa.cookbook.recipeList and no more", () => {
    expect(Object.keys(fa.cookbook.recipeList).sort()).toEqual(
      RECIPES.map((recipe) => recipe.slug as string).sort(),
    );
  });

  /**
   * A step that needs a value must follow an endpoint whose answer carries it, otherwise the
   * recipe is a list of unrelated requests. `at` and `tf` are the reader's own choices.
   */
  it("carries every required value out of the step before it", () => {
    const carried: Record<string, string[]> = {
      id: ['"id"', '"instrumentId"'],
      date: ['"date"', '"day"', "latestDay"],
      underlying: ['"symbol"', '"underlyingSymbol"'],
      expiry: ['"expiry"'],
    };
    for (const recipe of RECIPES) {
      recipe.slugs.forEach((slug, index) => {
        const spec = endpoint(slug)!;
        for (const param of spec.params) {
          if (!param.required || !(param.name in carried)) continue;
          const before = recipe.slugs
            .slice(0, index)
            .map((earlier) => endpoint(earlier)!.shape);
          const hit = carried[param.name]!.some((key) =>
            before.some((shape) => shape.includes(key)),
          );
          expect(`${recipe.slug}/${slug}/${param.name}: ${hit}`).toBe(
            `${recipe.slug}/${slug}/${param.name}: true`,
          );
        }
      });
    }
  });
});

function spec(slug: string): EndpointSpec {
  const found = endpoint(slug);
  if (!found) throw new Error(`unknown slug ${slug}`);
  return found;
}

describe("request building", () => {
  it("fills the path segment and leaves the rest for the query", () => {
    const ticks = spec("ticks");
    expect(buildPath(ticks, { id: "42", date: "2025-06-20" })).toBe(
      "/api/instruments/42/ticks",
    );
    expect(
      buildQuery(ticks, { id: "42", date: "2025-06-20", limit: "25" }),
    ).toBe("date=2025-06-20&limit=25");
  });

  it("keeps catalogue order and drops blank values", () => {
    const instruments = spec("instruments");
    expect(
      buildQuery(instruments, {
        pageSize: "10",
        underlying: "",
        type: "CALL",
        q: "  ",
        strikeMin: "120000",
      }),
    ).toBe("type=CALL&strikeMin=120000&pageSize=10");
  });

  it("escapes what a cursor or a search really contains", () => {
    const ticks = spec("ticks");
    expect(
      buildQuery(ticks, { date: "2025-06-20", cursor: "a-b_c+d/e=" }),
    ).toBe("date=2025-06-20&cursor=a-b_c%2Bd%2Fe%3D");
  });

  it("leaves an unfilled id visible instead of inventing one", () => {
    expect(buildPath(spec("daily"), {})).toBe("/api/instruments/{id}/daily");
  });

  it("assembles the URL the panel would fetch", () => {
    expect(requestUrl(spec("health"), {}, "https://example.test")).toBe(
      "https://example.test/api/health",
    );
    expect(
      requestUrl(
        spec("chain"),
        {
          underlying: "A",
          expiry: "2025-06-21",
          at: "2025-06-20T08:00:00.000Z",
        },
        "https://example.test",
      ),
    ).toBe(
      "https://example.test/api/chain?underlying=A&expiry=2025-06-21&at=2025-06-20T08%3A00%3A00.000Z",
    );
  });

  it("turns a body into JSON with the right types", () => {
    const enqueue = spec("crawlEnqueue");
    expect(
      JSON.parse(
        buildBody(enqueue, {
          kinds: "DISCOVER_DAY,TICKS",
          days: "2",
          confirm: "true",
          to: "",
        }),
      ),
    ).toEqual({ kinds: ["DISCOVER_DAY", "TICKS"], days: 2, confirm: true });
  });

  it("pre-fills only values that keep the first answer small", () => {
    expect(initialValues(spec("ticks"))).toEqual({ limit: "25" });
    expect(initialValues(spec("instruments"))).toEqual({ pageSize: "10" });
    expect(initialValues(spec("health"))).toEqual({});
  });
});
