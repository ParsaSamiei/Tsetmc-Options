/**
 * A small Markdown reader for the documents page.
 *
 * The project documents (`docs/*.md`) are written for people, in English, and prettier formats
 * them, so the constructs actually used are a closed set: `#`–`####` headings, paragraphs, bullet
 * and numbered lists (indented nesting), pipe tables, fenced code, blockquotes, `---`, and the
 * inline spans `` `code` ``, `**bold**`, `*italic*` / `_italic_`, `[text](url)`. That list is what
 * this parser implements — nothing else in CommonMark, which keeps the file readable enough to
 * defend in an oral exam (docs/00 rule 6) and avoids a new dependency (rule 6 again).
 *
 * Output is plain data: blocks with inline runs. `src/components/Markdown.tsx` turns it into
 * elements, so this half is testable without React.
 */

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "code"; text: string }
  | { kind: "strong"; children: Inline[] }
  | { kind: "em"; children: Inline[] }
  | { kind: "link"; href: string; children: Inline[] };

export type ListItem = { content: Inline[]; children: Block[] };

export type Block =
  | { kind: "heading"; level: number; id: string; content: Inline[] }
  | { kind: "paragraph"; content: Inline[] }
  | { kind: "list"; ordered: boolean; start: number; items: ListItem[] }
  | { kind: "table"; head: Inline[][]; rows: Inline[][][] }
  | { kind: "code"; text: string }
  | { kind: "quote"; blocks: Block[] }
  | { kind: "hr" };

/** Anchors go in the URL, so they stay ASCII: the docs are English, other text is dropped. */
export function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug;
}

/** Plain text of a run: for the table of contents, anchors and copy-to-clipboard. */
export function inlineText(runs: Inline[]): string {
  return runs
    .map((run) =>
      run.kind === "text" || run.kind === "code"
        ? run.text
        : inlineText(run.children),
    )
    .join("");
}

/* ------------------------------------------------------------------ inline */

const isWord = (ch: string) => /[A-Za-z0-9_]/.test(ch);

/** An underscore between two word characters belongs to an identifier, not to emphasis. */
function insideWord(text: string, at: number, marker: string): boolean {
  if (marker !== "_") return false;
  return isWord(text[at - 1] ?? "") && isWord(text[at + marker.length] ?? "");
}

/**
 * Where the emphasis marker `marker` opened at `from` closes, or -1.
 */
function findClose(text: string, marker: string, from: number): number {
  for (let i = from; i <= text.length - marker.length; i++) {
    if (!text.startsWith(marker, i)) continue;
    if (insideWord(text, i, marker)) continue;
    if (text.slice(from, i).trim() === "") continue;
    return i;
  }
  return -1;
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let plain = "";
  let i = 0;
  const flush = () => {
    if (plain) out.push({ kind: "text", text: plain });
    plain = "";
  };

  while (i < text.length) {
    const ch = text[i];

    if (ch === "`") {
      const fence = /^\`+/.exec(text.slice(i))![0];
      const close = text.indexOf(fence, i + fence.length);
      if (close > -1) {
        flush();
        out.push({ kind: "code", text: text.slice(i + fence.length, close) });
        i = close + fence.length;
        continue;
      }
    }

    if (ch === "[") {
      const labelEnd = text.indexOf("]", i);
      const link =
        labelEnd > -1 ? /^\(([^)\s]*)\)/.exec(text.slice(labelEnd + 1)) : null;
      if (link && labelEnd > i) {
        flush();
        out.push({
          kind: "link",
          href: link[1],
          children: parseInline(text.slice(i + 1, labelEnd)),
        });
        i = labelEnd + 1 + link[0].length;
        continue;
      }
    }

    if (ch === "*" || ch === "_") {
      const marker = ch === "*" && text[i + 1] === "*" ? "**" : ch;
      if (insideWord(text, i, marker)) {
        plain += ch;
        i++;
        continue;
      }
      const from = i + marker.length;
      const end = findClose(text, marker, from);
      if (end > -1) {
        const children = parseInline(text.slice(from, end));
        if (children.length) {
          flush();
          out.push(
            marker === "**"
              ? { kind: "strong", children }
              : { kind: "em", children },
          );
          i = end + marker.length;
          continue;
        }
      }
    }

    plain += ch;
    i++;
  }

  flush();
  return mergeSlashRuns(out);
}

/**
 * `` `ts`/`seq` `` parses to chip, slash, chip. Each chip is its own directional isolate, so a bare
 * `/` between two of them is a neutral that the bidi engine claims for the surrounding paragraph and
 * reorders — in the Persian RTL UI the separator lands on the wrong side of the token. A slash that
 * joins chips with no space around it is part of the machine token, so it folds into a single chip
 * and the whole run becomes one LTR island (docs/08 "isolate machine tokens").
 */
export function mergeSlashRuns(runs: Inline[]): Inline[] {
  const out: Inline[] = [];
  let i = 0;
  while (i < runs.length) {
    const head = runs[i];
    if (head.kind !== "code") {
      out.push(head);
      i += 1;
      continue;
    }
    let text = head.text;
    let next = i + 1;
    for (;;) {
      const sep = runs[next];
      const tail = runs[next + 1];
      if (
        sep === undefined ||
        sep.kind !== "text" ||
        sep.text !== "/" ||
        tail === undefined ||
        tail.kind !== "code"
      ) {
        break;
      }
      text += `/${tail.text}`;
      next += 2;
    }
    out.push(next === i + 1 ? head : { kind: "code", text });
    i = next;
  }
  return out;
}

/* ------------------------------------------------------------------- block */

const BULLET = /^(\s*)[-*+]\s+(.*)$/;
const NUMBER = /^(\s*)(\d{1,3})\.\s+(.*)$/;
const FENCE = /^\s*```/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const HR = /^ {0,2}([-*_])[ \t]*(?:\1[ \t]*){2,}$/;
const QUOTE = /^\s*>\s?/;
const DIVIDER = /^\s*\|?[\s:|-]+\|?\s*$/;
const indentOf = (line: string) => line.match(/^\s*/)![0].length;

function isTableRow(line: string): boolean {
  return /^\s*\|/.test(line) && line.trim().endsWith("|");
}

/** A line that begins a construct of its own; everything else can continue a sentence. */
function startsBlock(line: string): boolean {
  return (
    line.trim() === "" ||
    HEADING.test(line) ||
    BULLET.test(line) ||
    NUMBER.test(line) ||
    FENCE.test(line) ||
    QUOTE.test(line) ||
    HR.test(line) ||
    isTableRow(line)
  );
}

/** Pipe row → cells, ignoring a `|` inside a code span and honouring `\|`. */
function splitRow(line: string): string[] {
  const body = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let current = "";
  let inCode = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "`") inCode = !inCode;
    if (!inCode && ch === "\\") {
      current += body[i + 1] ?? "";
      i++;
      continue;
    }
    if (!inCode && ch === "|") {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

/**
 * One pass over `lines`. Paragraph continuation is deliberately forgiving: prettier reflows prose
 * to a fixed column and does not indent the second line of a list item, so an unrecognised line is
 * joined to what is open (with a space, never a hard break).
 */
function parseBlocks(lines: string[]): Block[] {
  const out: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === "") {
      i++;
      continue;
    }

    if (FENCE.test(line)) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !FENCE.test(lines[i])) body.push(lines[i++]);
      i++; // closing fence
      out.push({ kind: "code", text: body.join("\n") });
      continue;
    }

    if (HR.test(line)) {
      out.push({ kind: "hr" });
      i++;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      const content = parseInline(heading[2].trim());
      out.push({
        kind: "heading",
        level: heading[1].length,
        id: slugify(inlineText(content)) || `block-${out.length}`,
        content,
      });
      i++;
      continue;
    }

    if (QUOTE.test(line)) {
      const body: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i])) {
        body.push(lines[i].replace(QUOTE, ""));
        i++;
      }
      out.push({ kind: "quote", blocks: parseBlocks(body) });
      continue;
    }

    // A table is a row followed by its divider; the divider is what tells a `|` line from prose.
    if (isTableRow(line) && DIVIDER.test(lines[i + 1] ?? "")) {
      const head = splitRow(line).map(parseInline);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(splitRow(lines[i]).map(parseInline));
        i++;
      }
      out.push({ kind: "table", head, rows });
      continue;
    }

    if (BULLET.test(line) || NUMBER.test(line)) {
      const ordered = NUMBER.test(line);
      const base = (NUMBER.exec(line) ?? BULLET.exec(line))![1].length;
      const items: ListItem[] = [];
      let start = 1;

      while (i < lines.length) {
        const itemLine = lines[i];
        const match = ordered ? NUMBER.exec(itemLine) : BULLET.exec(itemLine);
        if (!match || indentOf(itemLine) !== base) break;
        if (ordered && items.length === 0) start = Number(match[2]);
        const text = ordered ? match[3] : match[2];
        i++;

        const own: string[] = [text];
        const chunk: string[] = [];
        while (i < lines.length) {
          const next = lines[i];
          if (next.trim() === "") {
            // a loose list: the item continues below, unless a real block starts there
            const after = lines[i + 1] ?? "";
            if (after.trim() !== "" && indentOf(after) > base) {
              i++;
              continue;
            }
            break;
          }
          const deeper = indentOf(next) > base;
          if (!deeper && !startsBlock(next)) {
            own.push(next.trim()); // prettier's word-wrap of this sentence
            i++;
            continue;
          }
          if (!deeper) break; // a sibling item or a block at this level
          const isSubMarker = BULLET.test(next) || NUMBER.test(next);
          if (chunk.length === 0 && !isSubMarker && !startsBlock(next)) {
            own.push(next.trim()); // indented prose that is not a sub-list
            i++;
            continue;
          }
          chunk.push(next);
          i++;
        }

        items.push({
          content: parseInline(own.join(" ").trim()),
          children: chunk.length ? parseBlocks(dedent(chunk)) : [],
        });
      }

      out.push({ kind: "list", ordered, start, items });
      continue;
    }

    // paragraph: take lines until a blank line or another construct starts
    const body: string[] = [line.trim()];
    i++;
    while (i < lines.length) {
      const next = lines[i];
      if (next.trim() === "" || startsBlock(next)) break;
      body.push(next.trim());
      i++;
    }
    out.push({ kind: "paragraph", content: parseInline(body.join(" ")) });
  }

  return out;
}

/** Nested chunks arrive already shifted; trim any residue so the recursion sees indent 0. */
function dedent(lines: string[]): string[] {
  const smallest = Math.min(
    ...lines.filter((l) => l.trim() !== "").map(indentOf),
    99,
  );
  return lines.map((l) => l.slice(smallest));
}

export function parseMarkdown(source: string): Block[] {
  return parseBlocks(source.replace(/\r\n/g, "\n").split("\n"));
}

/** What the table of contents needs: every h2 and h3 with the anchor the renderer emits. */
export function docHeadings(
  blocks: Block[],
): { level: number; id: string; text: string }[] {
  const found: { level: number; id: string; text: string }[] = [];
  for (const block of blocks) {
    if (block.kind === "heading" && block.level >= 2 && block.level <= 3) {
      found.push({
        level: block.level,
        id: block.id,
        text: inlineText(block.content),
      });
    }
    if (block.kind === "quote") {
      found.push(...docHeadings(block.blocks));
    }
  }
  return found;
}
