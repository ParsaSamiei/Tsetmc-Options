import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ApiTryIt } from "@/components/ApiTryIt";
import { PageShell } from "@/components/PageShell";
import { Prose } from "@/components/Prose";
import { InlineCode } from "@/components/Prose";
import { fa } from "@/lib/fa";
import { formatNumber } from "@/lib/time";
import {
  ENDPOINTS,
  RECIPES,
  bodyLabels,
  endpoint,
  paramLabels,
  recipeText,
  type EndpointSpec,
  type EndpointSlug,
} from "@/lib/cookbook";

// Answers are read off the live database, so nothing here belongs in the build cache.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const spec = endpoint(slug);
  return {
    title: spec ? fa.cookbook.endpoints[spec.slug].title : fa.cookbook.notFound,
  };
}

function MethodChip({ spec }: { spec: EndpointSpec }) {
  return (
    <span
      className={`rounded-badge bg-surface-raised px-2 py-1 text-xs leading-[18px] ${
        spec.method === "GET" ? "text-text-muted" : "text-warn"
      }`}
    >
      <bdi dir="ltr">{spec.method}</bdi>
    </span>
  );
}

/**
 * The parameter table. Nothing is hidden below a breakpoint: a cookbook is read one field at a
 * time and dropping a column would hide a rule the reader came for.
 */
function FieldTable({
  rows,
}: {
  rows: {
    name: string;
    label?: string;
    required: boolean;
    rules: string[];
  }[];
}) {
  return (
    <div className="border-border bg-surface rounded-panel mt-3 overflow-x-auto border">
      <table className="w-full min-w-[34rem] border-collapse text-sm leading-[22px]">
        <thead>
          <tr className="border-border bg-surface">
            <th
              scope="col"
              className="border-border text-text sticky top-0 border-b px-3 py-2 text-start font-medium"
            >
              {fa.cookbook.fieldName}
            </th>
            <th
              scope="col"
              className="border-border text-text sticky top-0 border-b px-3 py-2 text-start font-medium"
            >
              {fa.cookbook.fieldMeaning}
            </th>
            <th
              scope="col"
              className="border-border text-text sticky top-0 border-b px-3 py-2 text-start font-medium"
            >
              {fa.cookbook.fieldRules}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.name}
              className="border-border hover:bg-surface-raised border-b last:border-b-0"
            >
              <td className="border-border px-3 py-2 align-top whitespace-nowrap">
                <InlineCode text={row.name} />
              </td>
              <td className="border-border px-3 py-2 align-top">
                {row.label ?? "—"}
              </td>
              <td className="border-border text-text-muted px-3 py-2 align-top">
                <span className="block text-xs leading-[18px]">
                  {row.required
                    ? fa.cookbook.try.required
                    : fa.cookbook.try.optional}
                  {row.rules.map((rule) => (
                    <span key={rule}>
                      <span className="mx-2" aria-hidden="true">
                        ·
                      </span>
                      <Prose text={rule} />
                    </span>
                  ))}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function neighbours(slug: string): {
  previous: EndpointSpec | null;
  next: EndpointSpec | null;
} {
  const index = ENDPOINTS.findIndex((spec) => spec.slug === slug);
  if (index < 0) return { previous: null, next: null };
  return {
    previous: ENDPOINTS[index - 1] ?? null,
    next: ENDPOINTS[index + 1] ?? null,
  };
}

export default async function CookbookEndpointPage({ params }: Props) {
  const { slug } = await params;
  const spec = endpoint(slug);
  if (!spec) notFound();

  const text = fa.cookbook.endpoints[spec.slug];
  const labels = paramLabels(spec.slug);
  const bodies = bodyLabels(spec.slug);
  const { previous, next } = neighbours(spec.slug);
  const inRecipes = RECIPES.filter((recipe) =>
    (recipe.slugs as readonly EndpointSlug[]).includes(spec.slug),
  );

  /** One line per rule: what the server assumes, what values are allowed, then the meaning. */
  const rules = (
    field: { default?: string; options?: readonly string[] },
    hint?: string,
  ): string[] => {
    const out: string[] = [];
    if (field.default) {
      out.push(`${fa.cookbook.try.defaultPrefix} \`${field.default}\``);
    }
    if (field.options) {
      out.push(
        `${fa.cookbook.fieldOptions}: ${field.options
          .map((option) => `\`${option}\``)
          .join("، ")}`,
      );
    }
    if (hint) out.push(hint);
    return out;
  };

  const rows = spec.params.map((param) => ({
    name: param.name,
    label: labels[param.name]?.label,
    required: Boolean(param.required),
    rules: rules(param, labels[param.name]?.hint),
  }));

  const bodyRows = (spec.body ?? []).map((field) => ({
    name: field.name,
    label: bodies?.[field.name]?.label,
    required: Boolean(field.required),
    rules: rules(field, bodies?.[field.name]?.hint),
  }));

  return (
    <PageShell title={text.title}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <MethodChip spec={spec} />
          <bdi
            dir="ltr"
            className="text-text rounded-badge bg-surface-raised px-2 py-1 font-mono text-[13px]"
          >
            {spec.path}
          </bdi>
        </div>
        <Link
          href="/cookbook"
          className="text-accent hover:text-accent-strong text-sm leading-[22px]"
        >
          {fa.cookbook.back}
        </Link>
      </div>

      <p className="text-text mt-4 max-w-[46rem] text-[16px] leading-[26px]">
        <Prose text={text.summary} />
      </p>

      {rows.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-text text-[20px] leading-[28px] font-medium">
            {fa.cookbook.try.params}
          </h2>
          <FieldTable rows={rows} />
        </section>
      ) : null}

      {bodyRows.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-text text-[20px] leading-[28px] font-medium">
            {fa.cookbook.try.body}
          </h2>
          <FieldTable rows={bodyRows} />
        </section>
      ) : null}

      <ApiTryIt spec={spec} />

      <section className="mt-8">
        <h2 className="text-text text-[20px] leading-[28px] font-medium">
          {fa.cookbook.try.responseShape}
        </h2>
        <p className="text-text-muted mt-2 max-w-[46rem] text-sm leading-[22px]">
          <Prose text={text.response} />
        </p>
        <pre
          dir="ltr"
          className="border-border text-text rounded-panel mt-3 max-h-[32rem] overflow-auto border p-3 font-mono text-[13px] leading-5"
        >
          {spec.shape}
        </pre>
      </section>

      {text.notes.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-text text-[20px] leading-[28px] font-medium">
            {fa.cookbook.try.notes}
          </h2>
          <ul className="text-text-muted marker:border-border marker:text-text-muted mt-3 max-w-[46rem] list-disc space-y-2 ps-6 text-sm leading-[22px]">
            {text.notes.map((note) => (
              <li key={note}>
                <Prose text={note} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {inRecipes.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-text text-[20px] leading-[28px] font-medium">
            {fa.cookbook.recipes.title}
          </h2>
          <ul className="border-border mt-3 divide-y divide-[color:var(--border)] border-y">
            {inRecipes.map((recipe) => {
              const copy = recipeText(recipe.slug);
              const at = recipe.slugs.indexOf(spec.slug);
              return (
                <li key={recipe.slug} className="py-4">
                  <h3 className="text-text text-[16px] leading-[26px] font-medium">
                    <Prose text={copy.title} />
                  </h3>
                  <p className="text-text-muted mt-1 max-w-[46rem] text-sm leading-[22px]">
                    <Prose text={copy.goal} />
                  </p>
                  <ol className="mt-3 space-y-2">
                    {recipe.slugs.map((step, index) => {
                      const target = endpoint(step);
                      if (!target) return null;
                      return (
                        <li
                          key={step}
                          className={`flex flex-wrap items-baseline gap-x-2 gap-y-1 ${
                            index === at ? "text-text font-medium" : ""
                          }`}
                        >
                          <span className="text-text-muted text-xs leading-[18px]">
                            {fa.cookbook.recipes.step} {formatNumber(index + 1)}
                          </span>
                          <Link
                            href={`/cookbook/${target.slug}`}
                            className={
                              index === at
                                ? "text-text text-sm leading-[22px]"
                                : "text-accent hover:text-accent-strong text-sm leading-[22px]"
                            }
                          >
                            {fa.cookbook.endpoints[target.slug].title}
                          </Link>
                          <bdi
                            dir="ltr"
                            className="text-text-muted font-mono text-[13px]"
                          >
                            {target.path}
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
      ) : null}

      <section className="mt-8 flex flex-wrap gap-x-8 gap-y-4">
        {spec.related.length > 0 ? (
          <div className="max-w-[46rem] min-w-0">
            <h2 className="text-text text-sm leading-[22px] font-medium">
              {fa.cookbook.try.related}
            </h2>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {spec.related.map((related) => (
                <li key={related}>
                  <Link
                    href={`/cookbook/${related}`}
                    className="text-accent hover:text-accent-strong text-sm leading-[22px]"
                  >
                    {fa.cookbook.endpoints[related].title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {spec.docs.length > 0 ? (
          <div className="max-w-[46rem] min-w-0">
            <h2 className="text-text text-sm leading-[22px] font-medium">
              {fa.cookbook.try.docs}
            </h2>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {spec.docs.map((doc) => (
                <li key={doc.file}>
                  <Link
                    href={`/docs/${doc.file.replace(/\.md$/, "")}`}
                    className="text-accent hover:text-accent-strong text-sm leading-[22px]"
                  >
                    {doc.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <hr className="border-border mt-10 mb-6" />

      <nav
        aria-label={fa.cookbook.pageTitle}
        className="flex flex-wrap items-center justify-between gap-4"
      >
        <span>
          {previous ? (
            <Link
              href={`/cookbook/${previous.slug}`}
              className="text-accent hover:text-accent-strong text-sm leading-[22px]"
            >
              {fa.cookbook.previous}:{" "}
              {fa.cookbook.endpoints[previous.slug].title}
            </Link>
          ) : null}
        </span>
        <span>
          {next ? (
            <Link
              href={`/cookbook/${next.slug}`}
              className="text-accent hover:text-accent-strong text-sm leading-[22px]"
            >
              {fa.cookbook.next}: {fa.cookbook.endpoints[next.slug].title}
            </Link>
          ) : null}
        </span>
      </nav>
    </PageShell>
  );
}
