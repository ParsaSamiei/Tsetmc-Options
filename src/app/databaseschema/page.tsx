import Link from "next/link";
import { PageShell } from "@/components/PageShell";
import { RichText, SchemaDiagram } from "@/components/SchemaDiagram";
import { fa } from "@/lib/fa";

export const metadata = { title: fa.schema.title };

export default function DatabaseSchemaPage() {
  return (
    <PageShell title={fa.schema.title}>
      <p className="text-text-muted mb-6 max-w-[46rem] text-sm leading-[22px]">
        <RichText text={fa.schema.intro} />
      </p>
      <SchemaDiagram />
      <p className="mt-6 text-sm">
        <Link
          href="/docs/04-database-schema.md"
          className="text-accent hover:text-accent-strong"
        >
          {fa.schema.toDocs}
        </Link>
      </p>
    </PageShell>
  );
}
