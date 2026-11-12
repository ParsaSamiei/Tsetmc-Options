import Link from "next/link";
import { PageShell } from "@/components/PageShell";
import { Button, EmptyState } from "@/components/States";
import { fa } from "@/lib/fa";

/** One Persian 404 for every route, including the unknown `/docs/…` and `/cookbook/…` slugs. */
export default function NotFound() {
  return (
    <PageShell title={fa.notFoundTitle}>
      <EmptyState
        title={fa.notFoundTitle}
        hint={fa.notFoundHint}
        action={
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link href="/">
              <Button type="button" variant="primary">
                {fa.nav.overview}
              </Button>
            </Link>
            <Link
              href="/instruments"
              className="text-accent hover:text-accent-strong text-sm leading-[22px]"
            >
              {fa.nav.instruments}
            </Link>
            <Link
              href="/cookbook"
              className="text-accent hover:text-accent-strong text-sm leading-[22px]"
            >
              {fa.nav.api}
            </Link>
            <Link
              href="/docs"
              className="text-accent hover:text-accent-strong text-sm leading-[22px]"
            >
              {fa.nav.docs}
            </Link>
          </div>
        }
      />
    </PageShell>
  );
}
