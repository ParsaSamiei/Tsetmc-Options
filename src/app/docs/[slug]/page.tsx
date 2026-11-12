import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PageShell } from "@/components/PageShell";
import { EmptyState } from "@/components/States";
import { MarkdownView } from "@/components/MarkdownView";
import { Prose } from "@/components/Prose";
import { fa } from "@/lib/fa";
import { formatNumber } from "@/lib/time";
import {
  DOC_FILES,
  docLinks,
  docsAvailable,
  loadDoc,
  slugOf,
  type DocPage,
} from "@/lib/docsLibrary";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const doc = loadDoc(slug);
  return { title: doc ? doc.title : fa.docs.notFound };
}

/** The document's own `# Title` is the page's `originalTitle`; the body starts below it. */
function body(doc: DocPage) {
  const first = doc.blocks[0];
  return first?.kind === "heading" && first.level === 1
    ? doc.blocks.slice(1)
    : doc.blocks;
}

function neighbours(slug: string): {
  previous: { slug: string; title: string } | null;
  next: { slug: string; title: string } | null;
} {
  const index = DOC_FILES.findIndex(
    (file) => slugOf(file) === slug || `${file}` === `${slug}.md`,
  );
  if (index < 0) return { previous: null, next: null };
  const at = (offset: number) => {
    const file = DOC_FILES[index + offset];
    if (!file) return null;
    const wanted = slugOf(file);
    return {
      slug: wanted,
      title: fa.docs.titles[file] ?? fa.docs.pageTitle,
    };
  };
  return { previous: at(-1), next: at(1) };
}

function Contents({ doc }: { doc: DocPage }) {
  if (doc.sections.length === 0) return null;
  return (
    <nav
      aria-label={fa.docs.sections}
      className="border-border rounded-panel border p-4 lg:sticky lg:top-6"
    >
      <h2 className="text-text text-sm leading-[22px] font-medium">
        {fa.docs.sections}
      </h2>
      <ul className="mt-2 space-y-1">
        {doc.sections.map((section) => (
          <li
            key={section.id}
            className={section.level === 3 ? "ps-3" : undefined}
          >
            <a
              href={`#${section.id}`}
              className="text-text-muted hover:text-accent block text-xs leading-[18px]"
            >
              <bdi dir="ltr">{section.text}</bdi>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default async function DocPageView({ params }: Props) {
  const { slug } = await params;

  if (!docsAvailable()) {
    return (
      <PageShell title={fa.docs.pageTitle}>
        <EmptyState
          title={fa.docs.missingFolder}
          hint={fa.docs.missingFolderHint}
          action={
            <Link href="/docs" className="text-accent hover:text-accent-strong">
              {fa.docs.back}
            </Link>
          }
        />
      </PageShell>
    );
  }

  const doc = loadDoc(slug);
  if (!doc) notFound();

  const { previous, next } = neighbours(doc.slug);

  return (
    <PageShell title={doc.title}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <p className="text-text-muted text-sm leading-[22px]">
          {fa.docs.originalTitle}:{" "}
          <bdi dir="ltr" className="text-text">
            {doc.originalTitle ?? doc.file}
          </bdi>
        </p>
        <Link
          href="/docs"
          className="text-accent hover:text-accent-strong text-sm leading-[22px]"
        >
          {fa.docs.back}
        </Link>
      </div>
      <p className="text-text-muted mt-2 max-w-[46rem] text-xs leading-[18px]">
        <Prose text={fa.docs.sourceNote} />
        <span className="mx-2" aria-hidden="true">
          ·
        </span>
        <bdi dir="ltr">{doc.file}</bdi>
        <span className="mx-2" aria-hidden="true">
          ·
        </span>
        {formatNumber(doc.sections.length)} {fa.docs.sectionsUnit}
      </p>

      <div className="mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <Contents doc={doc} />
        <article
          dir="ltr"
          className="max-w-[46rem] min-w-0 text-start lg:order-none"
        >
          <MarkdownView blocks={body(doc)} links={docLinks()} />
        </article>
      </div>

      <hr className="border-border mt-10 mb-6" />

      <nav
        aria-label={fa.docs.pageTitle}
        className="flex flex-wrap items-center justify-between gap-4"
      >
        <span>
          {previous ? (
            <Link
              href={`/docs/${previous.slug}`}
              className="text-accent hover:text-accent-strong text-sm leading-[22px]"
            >
              {fa.docs.previous}: {previous.title}
            </Link>
          ) : null}
        </span>
        <span>
          {next ? (
            <Link
              href={`/docs/${next.slug}`}
              className="text-accent hover:text-accent-strong text-sm leading-[22px]"
            >
              {fa.docs.next}: {next.title}
            </Link>
          ) : null}
        </span>
      </nav>
    </PageShell>
  );
}
