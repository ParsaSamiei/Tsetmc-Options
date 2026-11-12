import Link from "next/link";
import { PageShell } from "@/components/PageShell";
import { EmptyState } from "@/components/States";
import { Prose } from "@/components/Prose";
import { fa } from "@/lib/fa";
import { formatNumber } from "@/lib/time";
import { docIndex, docsAvailable, DOC_FILES } from "@/lib/docsLibrary";

// The documents are files on disk that change with every commit, so nothing here can be cached
// into a build (the image build does not even have the database, let alone a stable docs tree).
export const dynamic = "force-dynamic";

export const metadata = { title: fa.docs.pageTitle };

export default function DocsPage() {
  if (!docsAvailable()) {
    return (
      <PageShell title={fa.docs.pageTitle}>
        <EmptyState
          title={fa.docs.missingFolder}
          hint={fa.docs.missingFolderHint}
        />
      </PageShell>
    );
  }

  const groups = docIndex();

  return (
    <PageShell title={fa.docs.pageTitle}>
      <p className="text-text max-w-[46rem] text-[16px] leading-[26px]">
        <Prose text={fa.docs.pageIntro} />
      </p>
      <p className="text-text-muted mt-2 text-sm leading-[22px]">
        <Prose text={fa.docs.sourceNote} />
      </p>

      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm leading-[22px]">
        <Link href="/cookbook" className="text-accent hover:text-accent-strong">
          {fa.docs.toCookbook}
        </Link>
        <span className="text-text-muted">
          {formatNumber(DOC_FILES.length)} {fa.docs.unit}
        </span>
      </div>

      {groups.map((group) => (
        <section key={group.group} className="mt-10">
          <h2 className="text-text text-[20px] leading-[28px] font-medium">
            <Prose text={group.label} />
          </h2>
          <ul className="border-border mt-3 divide-y divide-[color:var(--border)] border-y">
            {group.docs.map((doc) => (
              <li key={doc.slug} className="py-4">
                <Link
                  href={`/docs/${doc.slug}`}
                  className="text-accent hover:text-accent-strong text-[16px] leading-[26px] font-medium"
                >
                  {doc.title}
                </Link>
                <p className="text-text-muted mt-1 max-w-[46rem] text-sm leading-[22px]">
                  {doc.summary}
                </p>
                <p className="text-text-muted mt-2 text-xs leading-[18px]">
                  <bdi dir="ltr">{doc.file}</bdi>
                  <span className="mx-2" aria-hidden="true">
                    ·
                  </span>
                  {formatNumber(doc.sections.length)} {fa.docs.sectionsUnit}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </PageShell>
  );
}
