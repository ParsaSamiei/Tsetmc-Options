import type { Block, Inline, ListItem } from "@/lib/markdown";
import { renderInline, type DocLinks } from "@/components/Prose";

/**
 * Renders the parsed documents (`src/lib/markdown.ts`) as React elements.
 *
 * The documents are engineering prose written in English (docs/00: code, comments and docs are
 * English; only the UI is Persian). Rendering that prose inside the RTL page shell would let the
 * bidi algorithm move every colon, dash and parenthesis, so the whole article is an LTR island:
 * Persian stays the language of the chrome — title, table of contents, labels, navigation — and the
 * document reads the way it was written.
 */

const HEADING_CLASS: Record<number, string> = {
  1: "text-[24px] leading-8",
  2: "text-[20px] leading-[28px]",
  3: "text-[16px] leading-[26px]",
  4: "text-sm leading-[22px]",
};

function Heading({
  level,
  id,
  children,
}: {
  level: number;
  id: string;
  children: React.ReactNode;
}) {
  const className = `text-text scroll-mt-24 font-medium ${HEADING_CLASS[level] ?? HEADING_CLASS[4]}`;
  if (level === 1)
    return (
      <h1 id={id} className={className}>
        {children}
      </h1>
    );
  if (level === 2)
    return (
      <h2 id={id} className={className}>
        {children}
      </h2>
    );
  if (level === 3)
    return (
      <h3 id={id} className={className}>
        {children}
      </h3>
    );
  return (
    <h4 id={id} className={className}>
      {children}
    </h4>
  );
}

function ListItemView({ item, links }: { item: ListItem; links: DocLinks }) {
  return (
    <li className="text-text text-[16px] leading-[26px]">
      {renderInline(item.content, links)}
      {item.children.length ? (
        <div className="mt-2">
          <MarkdownView blocks={item.children} links={links} />
        </div>
      ) : null}
    </li>
  );
}

/** Markdown tables follow the same shape as `DataTable`: square rows in a bordered panel. */
function TableView({
  head,
  rows,
  links,
}: {
  head: Inline[][];
  rows: Inline[][][];
  links: DocLinks;
}) {
  const width = Math.max(head.length, ...rows.map((row) => row.length));
  const cells = (row: Inline[][]) =>
    Array.from({ length: width }, (_, index) => row[index] ?? []);
  return (
    <div className="border-border bg-surface rounded-panel overflow-x-auto border">
      <table className="w-full min-w-[34rem] border-collapse text-sm leading-[22px]">
        <thead>
          <tr className="border-border bg-surface">
            {cells(head).map((cell, index) => (
              <th
                key={index}
                scope="col"
                className="border-border text-text sticky top-0 border-b px-3 py-2 text-start font-medium"
              >
                {renderInline(cell, links)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr
              key={rowIndex}
              className="border-border hover:bg-surface-raised border-b last:border-b-0"
            >
              {cells(row).map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className="border-border px-3 py-2 align-top"
                >
                  {renderInline(cell, links)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BlockView({ block, links }: { block: Block; links: DocLinks }) {
  switch (block.kind) {
    case "heading":
      return (
        <Heading level={block.level} id={block.id}>
          {renderInline(block.content, links)}
        </Heading>
      );
    case "paragraph":
      return (
        <p className="text-text text-[16px] leading-[26px]">
          {renderInline(block.content, links)}
        </p>
      );
    case "list": {
      // Outside markers with a real indent: document items run long, and a wrapped line has to
      // align under the text, not under the bullet.
      const shared = "text-text space-y-2 ps-6 [&_ul]:ps-6 [&_ol]:ps-6";
      return block.ordered ? (
        <ol start={block.start} className={`${shared} list-decimal`}>
          {block.items.map((item, index) => (
            <ListItemView key={index} item={item} links={links} />
          ))}
        </ol>
      ) : (
        <ul className={`${shared} list-disc`}>
          {block.items.map((item, index) => (
            <ListItemView key={index} item={item} links={links} />
          ))}
        </ul>
      );
    }
    case "table":
      return <TableView head={block.head} rows={block.rows} links={links} />;
    case "code":
      return (
        <pre className="border-border bg-surface-raised rounded-panel text-text overflow-x-auto border px-4 py-3 font-mono text-[13px] leading-5">
          <code>{block.text}</code>
        </pre>
      );
    case "quote":
      return (
        <blockquote className="border-accent bg-surface-raised rounded-panel border-s-2 px-4 py-3">
          <div className="space-y-3">
            <MarkdownView blocks={block.blocks} links={links} />
          </div>
        </blockquote>
      );
    case "hr":
      return <hr className="border-border" />;
  }
}

export function MarkdownView({
  blocks,
  links = {},
}: {
  blocks: Block[];
  links?: DocLinks;
}) {
  return (
    <div className="space-y-4">
      {blocks.map((block, index) => (
        <BlockView key={index} block={block} links={links} />
      ))}
    </div>
  );
}
