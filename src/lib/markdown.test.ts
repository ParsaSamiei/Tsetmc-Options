import { describe, expect, it } from "vitest";
import {
  docHeadings,
  inlineText,
  parseInline,
  parseMarkdown,
  slugify,
  type Block,
} from "./markdown";

function kinds(blocks: Block[]): string[] {
  return blocks.map((block) => block.kind);
}

function text(blocks: Block[]): string {
  return blocks
    .map((block) => {
      if (block.kind === "paragraph") return inlineText(block.content);
      if (block.kind === "heading") return inlineText(block.content);
      if (block.kind === "code") return block.text;
      if (block.kind === "list")
        return block.items.map((item) => inlineText(item.content)).join(" ");
      return "";
    })
    .join(" ");
}

describe("inline markdown", () => {
  it("reads code spans, bold, italic and links", () => {
    const runs = parseInline(
      "use `RAW_DATA_DIR` with **care**, _not_ [docs](05.md)",
    );
    expect(runs.map((run) => run.kind)).toEqual([
      "text",
      "code",
      "text",
      "strong",
      "text",
      "em",
      "text",
      "link",
    ]);
    expect(runs[1]).toEqual({ kind: "code", text: "RAW_DATA_DIR" });
    const link = runs[7];
    if (link.kind !== "link") throw new Error("expected a link");
    expect(link.href).toBe("05.md");
    expect(inlineText(link.children)).toBe("docs");
  });

  it("keeps underscores inside identifiers literal", () => {
    expect(
      inlineText(parseInline("`REQUEST_DELAY_MS=167` and CRAWL_START_DATE")),
    ).toBe("REQUEST_DELAY_MS=167 and CRAWL_START_DATE");
  });

  it("treats an unmatched marker as text", () => {
    expect(inlineText(parseInline("at most 8 req/s * 2"))).toBe(
      "at most 8 req/s * 2",
    );
  });

  /**
   * RTL bidi: two chips with a bare `/` between them are two isolates and the separator gets
   * reordered. Joined chips are one machine token, so they must render as one isolate.
   */
  it("folds an unwrapped slash into the machine token it joins", () => {
    expect(parseInline("`ts`/`seq`")).toEqual([
      { kind: "code", text: "ts/seq" },
    ]);
    expect(parseInline("قیمت `open`/`high`/`low`/`close` دارد")).toEqual([
      { kind: "text", text: "قیمت " },
      { kind: "code", text: "open/high/low/close" },
      { kind: "text", text: " دارد" },
    ]);
  });

  it("leaves a spaced-out slash to the paragraph", () => {
    expect(parseInline("`M1` / `M5`").map((run) => run.kind)).toEqual([
      "code",
      "text",
      "code",
    ]);
  });
});

describe("block markdown", () => {
  it("parses the headings and paragraphs a document is made of", () => {
    const blocks = parseMarkdown(
      [
        "# Title",
        "",
        "Some **words** here.",
        "",
        "## Section",
        "",
        "- one",
        "- two",
      ].join("\n"),
    );
    expect(kinds(blocks)).toEqual(["heading", "paragraph", "heading", "list"]);
    expect(docHeadings(blocks)).toEqual([
      { level: 2, id: "section", text: "Section" },
    ]);
  });

  it("joins a prettier word-wrap into one sentence", () => {
    const blocks = parseMarkdown(
      "1. **Be polite.** At most\n   8 requests per second.\n2. Next step.",
    );
    const list = blocks[0];
    expect(list.kind).toBe("list");
    if (list.kind !== "list") return;
    expect(list.ordered).toBe(true);
    expect(list.start).toBe(1);
    expect(inlineText(list.items[0].content)).toBe(
      "Be polite. At most 8 requests per second.",
    );
  });

  it("joins an unindented continuation of a list item too", () => {
    const blocks = parseMarkdown(
      "Notes:\n\n- Look by `insCode` via `GET\n/api/instruments?insCode=` for convenience.",
    );
    const list = blocks[1];
    if (list.kind !== "list") throw new Error("expected a list");
    expect(inlineText(list.items[0].content)).toBe(
      "Look by insCode via GET /api/instruments?insCode= for convenience.",
    );
  });

  it("nests a sub-list under its item", () => {
    const blocks = parseMarkdown(
      [
        "3. Monitor regularly:",
        "   - `df -h /` (free space)",
        "   - `du -sh data/raw` (raw size)",
        "4. Rule: keep going.",
      ].join("\n"),
    );
    const list = blocks[0];
    if (list.kind !== "list") throw new Error("expected a list");
    expect(list.items).toHaveLength(2);
    const sub = list.items[0].children[0];
    if (sub?.kind !== "list") throw new Error("expected a nested list");
    expect(sub.items).toHaveLength(2);
    expect(inlineText(sub.items[1].content)).toBe("du -sh data/raw (raw size)");
  });

  it("reads a pipe table with code in its cells", () => {
    const blocks = parseMarkdown(
      [
        "| Method | Returns |",
        "| ------ | ------- |",
        "| `GET /api/health` | `{ ok, db: true }` |",
        "",
        "After the table.",
      ].join("\n"),
    );
    expect(kinds(blocks)).toEqual(["table", "paragraph"]);
    const table = blocks[0];
    if (table.kind !== "table") throw new Error("expected a table");
    expect(inlineText(table.head[0])).toBe("Method");
    expect(inlineText(table.rows[0][0])).toBe("GET /api/health");
    expect(inlineText(table.rows[0][1])).toBe("{ ok, db: true }");
  });

  it("keeps a fenced block verbatim, pipes and all", () => {
    const blocks = parseMarkdown(
      "```bash\ndocker compose up --build | tee\n```",
    );
    const code = blocks[0];
    if (code.kind !== "code") throw new Error("expected code");
    expect(code.text).toBe("docker compose up --build | tee");
  });

  it("separates rules, quotes and paragraphs", () => {
    const blocks = parseMarkdown(
      [
        "Read this:",
        "",
        "> **First line**",
        "> second line",
        "",
        "---",
        "",
        "Done.",
      ].join("\n"),
    );
    expect(kinds(blocks)).toEqual(["paragraph", "quote", "hr", "paragraph"]);
    const quote = blocks[1];
    if (quote.kind !== "quote") throw new Error("expected a quote");
    expect(text(quote.blocks)).toContain("First line second line");
  });
});

describe("anchors", () => {
  it("slugifies a heading into a safe id", () => {
    expect(slugify("Environment variables (`.env.example`)")).toBe(
      "environment-variables-env-example",
    );
    expect(slugify("Non-ASCII only ✓")).toBe("non-ascii-only");
  });

  it("never yields an empty id", () => {
    const blocks = parseMarkdown("## ✓");
    const heading = blocks[0];
    if (heading.kind !== "heading") throw new Error("expected a heading");
    expect(heading.id).toMatch(/^block-\d+$/);
  });
});
