import Link from "next/link";
import { PageShell } from "@/components/PageShell";
import { Prose } from "@/components/Prose";
import { fa } from "@/lib/fa";
import { formatNumber } from "@/lib/time";
import {
  ENDPOINTS,
  GROUPS,
  RECIPES,
  endpointsOf,
  endpoint,
  recipeText,
  type EndpointSpec,
} from "@/lib/cookbook";

// Every answer here comes off the live database, so the page cannot be prerendered into the image.
export const dynamic = "force-dynamic";

export const metadata = { title: fa.cookbook.pageTitle };

function Method({ spec }: { spec: EndpointSpec }) {
  return (
    <span
      className={
        spec.method === "GET"
          ? "rounded-badge bg-surface-raised text-text-muted px-2 py-0.5 text-xs leading-[18px]"
          : "rounded-badge bg-surface-raised text-warn px-2 py-0.5 text-xs leading-[18px]"
      }
    >
      <bdi dir="ltr">{spec.method}</bdi>
    </span>
  );
}

function Row({ spec }: { spec: EndpointSpec }) {
  const text = fa.cookbook.endpoints[spec.slug];
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/cookbook/${spec.slug}`}
          className="text-accent hover:text-accent-strong text-[16px] leading-[26px] font-medium"
        >
          {text.title}
        </Link>
        <Method spec={spec} />
        <bdi
          dir="ltr"
          className="text-text-muted rounded-badge bg-surface-raised px-2 py-0.5 font-mono text-[13px]"
        >
          {spec.path}
        </bdi>
      </div>
      <p className="text-text-muted mt-2 max-w-[46rem] text-sm leading-[22px]">
        <Prose text={text.summary} />
      </p>
      <p className="text-text-muted mt-1 text-xs leading-[18px]">
        {spec.params.length + (spec.body?.length ?? 0) === 0
          ? fa.cookbook.try.noParams
          : `${formatNumber(spec.params.length + (spec.body?.length ?? 0))} ${fa.cookbook.try.paramCount}`}
        <span className="mx-2" aria-hidden="true">
          ·
        </span>
        {spec.runnable ? fa.cookbook.try.runsHere : fa.cookbook.try.writeTitle}
      </p>
    </li>
  );
}

export default function CookbookPage() {
  return (
    <PageShell title={fa.cookbook.pageTitle}>
      <p className="text-text max-w-[46rem] text-[16px] leading-[26px]">
        <Prose text={fa.cookbook.pageIntro} />
      </p>

      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm leading-[22px]">
        <Link href="/docs" className="text-accent hover:text-accent-strong">
          {fa.cookbook.toDocs}
        </Link>
        <span className="text-text-muted">
          {formatNumber(ENDPOINTS.length)} {fa.cookbook.unit}
        </span>
      </div>

      <section className="mt-10">
        <h2 className="text-text text-[20px] leading-[28px] font-medium">
          {fa.cookbook.conventions}
        </h2>
        <ul className="text-text-muted marker:border-border marker:text-text-muted mt-3 max-w-[46rem] list-disc space-y-2 ps-6 text-sm leading-[22px]">
          {fa.cookbook.conventionItems.map((item) => (
            <li key={item}>
              <Prose text={item} />
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-text text-[20px] leading-[28px] font-medium">
          {fa.cookbook.recipes.title}
        </h2>
        <p className="text-text-muted mt-2 max-w-[46rem] text-sm leading-[22px]">
          <Prose text={fa.cookbook.recipes.intro} />
        </p>
        <ul className="border-border mt-3 divide-y divide-[color:var(--border)] border-y">
          {RECIPES.map((recipe) => {
            const text = recipeText(recipe.slug);
            return (
              <li key={recipe.slug} className="py-4">
                <h3 className="text-text text-[16px] leading-[26px] font-medium">
                  <Prose text={text.title} />
                </h3>
                <p className="text-text-muted mt-1 max-w-[46rem] text-sm leading-[22px]">
                  <Prose text={text.goal} />
                </p>
                <ol className="mt-3 space-y-2">
                  {recipe.slugs.map((slug, index) => {
                    const spec = endpoint(slug);
                    if (!spec) return null;
                    return (
                      <li
                        key={slug}
                        className="flex flex-wrap items-baseline gap-x-2 gap-y-1"
                      >
                        <span className="text-text-muted text-xs leading-[18px]">
                          {fa.cookbook.recipes.step} {formatNumber(index + 1)}
                        </span>
                        <Link
                          href={`/cookbook/${spec.slug}`}
                          className="text-accent hover:text-accent-strong text-sm leading-[22px]"
                        >
                          {fa.cookbook.endpoints[spec.slug].title}
                        </Link>
                        <bdi
                          dir="ltr"
                          className="text-text-muted font-mono text-[13px]"
                        >
                          {spec.path}
                        </bdi>
                      </li>
                    );
                  })}
                </ol>
              </li>
            );
          })}
        </ul>
      </section>

      {GROUPS.map((group) => (
        <section key={group.key} className="mt-10">
          <h2 className="text-text text-[20px] leading-[28px] font-medium">
            {group.label}
          </h2>
          <ul className="border-border mt-3 divide-y divide-[color:var(--border)] border-y">
            {endpointsOf(group.key).map((spec) => (
              <Row key={spec.slug} spec={spec} />
            ))}
          </ul>
        </section>
      ))}
    </PageShell>
  );
}
