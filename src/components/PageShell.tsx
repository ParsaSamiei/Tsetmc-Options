import type { ReactNode } from "react";

export function PageShell({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-6 md:px-6 md:py-8 lg:px-8">
      <h1 className="text-text text-[24px] leading-8 font-medium">{title}</h1>
      <hr className="border-border mt-4 mb-6" />
      {children}
    </main>
  );
}
