import type { ReactNode } from "react";
import { parseInline, type Inline } from "@/lib/markdown";

/**
 * Inline text for both halves of the app: the English documents (rendered inside an LTR article)
 * and the Persian UI strings (rendered inside the RTL page).
 *
 * Persian prose that mentions a machine token — `nextCursor`, `YYYY-MM-DD`, `Cache-Control` — is a
 * bidi trap: the Arabic shaping engine puts the punctuation and the colon where the RTL run wants
 * them, and the line reads backwards (docs/08 "isolate machine tokens"). So every Latin run here is
 * wrapped in `<bdi>`, whichever way the surrounding text flows. Backticks in a string additionally
 * make the token a code chip; a bare `API` in a sentence only gets the isolation.
 */

/** `05-crawler.md` and friends: a file named in the prose links to its page. */
export type DocLinks = Record<string, string>;

const LATIN = /([A-Za-z][A-Za-z0-9 ./:_+\-=,()[\]{}<>*#&%?]*)/g;

function isolateLatin(text: string): ReactNode {
  const parts = text.split(LATIN);
  return parts.map((part, index) =>
    /^[A-Za-z]/.test(part) ? <bdi key={index}>{part}</bdi> : part,
  );
}

export function InlineCode({ text }: { text: string }) {
  return (
    <code className="bg-surface-raised text-text rounded-badge px-1.5 py-0.5 font-mono text-[13px] whitespace-nowrap">
      <bdi>{text}</bdi>
    </code>
  );
}

export function renderInline(runs: Inline[], links: DocLinks = {}): ReactNode {
  return runs.map((run, index) => {
    switch (run.kind) {
      case "text":
        return <span key={index}>{isolateLatin(run.text)}</span>;
      case "code": {
        const href = links[run.text];
        if (!href) return <InlineCode key={index} text={run.text} />;
        return (
          <a
            key={index}
            href={href}
            className="text-accent hover:text-accent-strong"
          >
            <InlineCode text={run.text} />
          </a>
        );
      }
      case "strong":
        return (
          <strong key={index} className="font-bold">
            {renderInline(run.children, links)}
          </strong>
        );
      case "em":
        return <em key={index}>{renderInline(run.children, links)}</em>;
      case "link": {
        const external = /^https?:\/\//.test(run.href);
        return (
          <a
            key={index}
            href={run.href}
            className="text-accent hover:text-accent-strong"
            {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
          >
            {renderInline(run.children, links)}
          </a>
        );
      }
    }
  });
}

/**
 * A Persian UI string that may mention machine tokens: `` `nextCursor` `` becomes a chip, a bare
 * `API` is only isolated. Used by the documents and cookbook pages, where the strings come from
 * `src/lib/fa.ts`.
 */
export function Prose({
  text,
  className = "",
  links = {},
}: {
  text: string;
  className?: string;
  links?: DocLinks;
}) {
  return (
    <span className={className}>{renderInline(parseInline(text), links)}</span>
  );
}
