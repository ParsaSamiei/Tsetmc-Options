import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  docHeadings,
  parseMarkdown,
  inlineText,
  type Block,
} from "@/lib/markdown";
import { fa } from "@/lib/fa";

/**
 * The documents page reads the repository's own `docs/*.md` — the same files the human and the AI
 * agents edit — instead of a second copy of the text that would drift on the first commit.
 *
 * Consequence worth knowing: the files must exist where the app runs. In development they do (the
 * repo root); in Docker the runner stage copies `docs/` in for exactly this page (`Dockerfile.web`).
 * When they are missing, `docsAvailable()` is false and the page says so plainly (docs/00 rule 5)
 * rather than showing an empty shell.
 */

/** Every document that exists in `docs/`, in reading order. */
export const DOC_FILES = [
  "00-ai-instructions.md",
  "01-project-overview.md",
  "02-tsetmc-api.md",
  "03-architecture.md",
  "04-database-schema.md",
  "05-crawler.md",
  "06-cleaning-quality.md",
  "07-backend-api.md",
  "08-frontend.md",
  "09-development-guidelines.md",
  "10-local-setup-mac-docker.md",
  "11-roadmap.md",
  "12-design-system.md",
  "13-demo-and-report.md",
  "api-findings.md",
  "measurements.md",
] as const;

export type DocFile = (typeof DOC_FILES)[number];
export type DocGroup = "start" | "data" | "app" | "dev";

export const DOC_GROUPS: { key: DocGroup; files: DocFile[] }[] = [
  {
    key: "start",
    files: [
      "00-ai-instructions.md",
      "01-project-overview.md",
      "02-tsetmc-api.md",
      "03-architecture.md",
      "11-roadmap.md",
      "10-local-setup-mac-docker.md",
    ],
  },
  {
    key: "data",
    files: [
      "04-database-schema.md",
      "05-crawler.md",
      "06-cleaning-quality.md",
      "api-findings.md",
      "measurements.md",
    ],
  },
  {
    key: "app",
    files: ["07-backend-api.md", "08-frontend.md", "12-design-system.md"],
  },
  {
    key: "dev",
    files: ["09-development-guidelines.md", "13-demo-and-report.md"],
  },
];

/** `05-crawler.md` → `05-crawler`; the file name is the URL, so links stay readable and stable. */
export function slugOf(file: DocFile): string {
  return file.replace(/\.md$/, "");
}

/** A URL segment is user input: only the known file names resolve, so `../` cannot escape. */
export function fileOf(slug: string): DocFile | null {
  const wanted = `${slug}.md`;
  return (DOC_FILES as readonly string[]).includes(wanted)
    ? (wanted as DocFile)
    : null;
}

export function docsDir(): string {
  return path.join(process.cwd(), "docs");
}

export function docsAvailable(): boolean {
  return existsSync(docsDir());
}

/** Filename → page URL, handed to the renderer so `` `05-crawler.md` `` in prose becomes a link. */
export function docLinks(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const file of DOC_FILES) map[file] = `/docs/${slugOf(file)}`;
  return map;
}

export type DocEntry = {
  file: DocFile;
  slug: string;
  group: DocGroup;
  title: string;
  summary: string;
  /** the document's own `# Title`, kept because the prose is English */
  originalTitle: string | null;
  sections: { level: number; id: string; text: string }[];
};

/** The English heading the file opens with, if the parser saw one. */
function originalTitle(blocks: Block[]): string | null {
  const first = blocks.find((block) => block.kind === "heading");
  if (!first || first.kind !== "heading" || first.level !== 1) return null;
  return inlineText(first.content);
}

function entry(file: DocFile, blocks: Block[]): DocEntry {
  const group =
    DOC_GROUPS.find((candidate) => candidate.files.includes(file))?.key ??
    "dev";
  return {
    file,
    slug: slugOf(file),
    group,
    title: fa.docs.titles[file],
    summary: fa.docs.summaries[file],
    originalTitle: originalTitle(blocks),
    sections: docHeadings(blocks),
  };
}

export type DocPage = DocEntry & { blocks: Block[]; source: string };

/**
 * Read and parse one document. `null` means "no such document" — an unknown slug or a file the
 * image does not carry — and the caller decides between a 404 and the honest empty state.
 */
export function loadDoc(slug: string): DocPage | null {
  const file = fileOf(slug);
  if (!file) return null;
  const source = readSource(file);
  if (source === null) return null;
  const blocks = parseMarkdown(source);
  return { ...entry(file, blocks), blocks, source };
}

function readSource(file: DocFile): string | null {
  try {
    return readFileSync(path.join(docsDir(), file), "utf8");
  } catch {
    return null;
  }
}

/** The index page: every document with its Persian label, grouped, with its sections. */
export function docIndex(): {
  group: DocGroup;
  label: string;
  docs: DocEntry[];
}[] {
  return DOC_GROUPS.map((group) => ({
    group: group.key,
    label: fa.docs.groups[group.key],
    docs: group.files.map((file) => {
      const source = readSource(file);
      return entry(file, source === null ? [] : parseMarkdown(source));
    }),
  }));
}
