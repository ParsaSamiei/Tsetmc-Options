import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fa } from "./fa";
import {
  DOC_FILES,
  DOC_GROUPS,
  docIndex,
  docLinks,
  docsDir,
  fileOf,
  loadDoc,
  slugOf,
  type DocFile,
} from "./docsLibrary";

/**
 * The documents page is a window onto this repository, so the two halves must not drift: the files
 * on disk, and the catalogue that gives each one a URL, a group and a Persian label. These tests are
 * the drift guard — a new `docs/*.md` that nobody listed fails here rather than 404ing in the UI.
 */

function filesOnDisk(): string[] {
  return readdirSync(docsDir())
    .filter((name) => name.endsWith(".md"))
    .sort();
}

describe("the document catalogue matches the repository", () => {
  it("lists every markdown file in docs/ and nothing else", () => {
    expect([...DOC_FILES].sort()).toEqual(filesOnDisk());
  });

  it("puts each file in exactly one group", () => {
    const seen = DOC_GROUPS.flatMap((group) => group.files);
    expect(seen.sort()).toEqual([...DOC_FILES].sort());
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("gives every file a Persian title and summary", () => {
    for (const file of DOC_FILES) {
      const title = fa.docs.titles[file];
      const summary = fa.docs.summaries[file];
      expect(title.length, file).toBeGreaterThan(2);
      // titles are the label a Persian reader scans; only the technical ones keep a Latin word
      expect(/[؀-ۿ]/.test(title), file).toBe(true);
      expect(summary.length, file).toBeGreaterThan(20);
      expect(/[؀-ۿ]/.test(summary), file).toBe(true);
    }
  });

  it("links every file name mentioned in prose to its page", () => {
    const links = docLinks();
    for (const file of DOC_FILES) {
      expect(links[file], file).toBe(`/docs/${slugOf(file)}`);
    }
    expect(Object.keys(links).length).toBe(DOC_FILES.length);
  });
});

describe("slugs", () => {
  it("drops only the extension", () => {
    expect(slugOf("05-crawler.md")).toBe("05-crawler");
  });

  it("resolves known files and refuses everything else", () => {
    expect(fileOf("05-crawler")).toBe("05-crawler.md");
    for (const bad of [
      "05-crawler.md",
      "../package.json",
      "",
      "nope",
      "05-crawler.md/",
    ]) {
      expect(fileOf(bad), bad).toBeNull();
    }
  });
});

describe("reading a document", () => {
  it("parses the index with sections in reading order", () => {
    const index = docIndex();
    expect(index.map((group) => group.docs.length)).toEqual(
      DOC_GROUPS.map((group) => group.files.length),
    );
    const first = index[0].docs[0];
    expect(first.file).toBe("00-ai-instructions.md");
    expect(first.sections.length).toBeGreaterThan(2);
  });

  it("keeps one anchor per heading so the table of contents can link to it", () => {
    for (const file of DOC_FILES) {
      const doc = loadDoc(slugOf(file));
      expect(doc, file).not.toBeNull();
      const ids = (doc?.sections ?? []).map((section) => section.id);
      expect(new Set(ids).size, file).toBe(ids.length);
      for (const id of ids) expect(id, file).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it("keeps the English title the file opens with", () => {
    const doc = loadDoc("07-backend-api");
    expect(doc?.originalTitle).toBe("Backend API");
    expect(doc?.title).toBe(fa.docs.titles["07-backend-api.md"]);
  });

  it("returns null instead of reading outside docs/", () => {
    expect(loadDoc("../../package")).toBeNull();
    expect(loadDoc("00-ai-instructions.md")).toBeNull();
  });

  /**
   * The page renders whatever the file says, so a table or a fenced block the parser drops would be
   * a silent lie about the project. One real document is checked end to end here.
   */
  it("renders the blocks of a real document without losing any", () => {
    const slug = "06-cleaning-quality";
    const doc = loadDoc(slug);
    const source = readFileSync(
      path.join(docsDir(), `${slug}.md` as DocFile),
      "utf8",
    );
    const fences = (source.match(/^```/gm) ?? []).length / 2;
    expect(doc?.blocks.filter((block) => block.kind === "code").length).toBe(
      fences,
    );

    // `| a | b |` lines are header, divider or body: the parsed tables must hold the rest.
    const rows = (source.match(/^\|.*\|$/gm) ?? []).length;
    const tables = (doc?.blocks ?? []).filter(
      (block) => block.kind === "table",
    );
    const bodyRows = tables.reduce(
      (total, table) =>
        total + (table.kind === "table" ? table.rows.length : 0),
      0,
    );
    expect(tables.length).toBeGreaterThan(0);
    expect(bodyRows).toBe(rows - tables.length * 2);
  });
});
