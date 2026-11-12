"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { fa } from "@/lib/fa";

const links = [
  { href: "/", label: fa.nav.overview },
  { href: "/instruments", label: fa.nav.instruments },
  { href: "/chain", label: fa.nav.chain },
  { href: "/quality", label: fa.nav.quality },
  { href: "/crawl", label: fa.nav.crawl },
  { href: "/databaseschema", label: fa.nav.schema },
  { href: "/cookbook", label: fa.nav.api },
  { href: "/docs", label: fa.nav.docs },
] as const;

function navClass(active: boolean): string {
  return [
    "inline-flex min-h-11 items-center border-b-2 px-2 text-sm md:min-h-9",
    active
      ? "border-accent font-medium text-accent"
      : "border-transparent text-text-muted hover:text-text",
  ].join(" ");
}

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="border-border bg-surface border-b">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 md:px-6 lg:px-8">
        <Link href="/" className="text-text text-base font-medium">
          {fa.appName}
        </Link>

        <nav
          className="hidden items-center gap-1 md:flex"
          aria-label={fa.appName}
        >
          {links.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={navClass(active)}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          className="rounded-control border-border text-text inline-flex min-h-11 min-w-11 items-center justify-center border text-sm md:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? fa.nav.close : fa.nav.menu}
        </button>
      </div>

      {open ? (
        <nav
          id="mobile-nav"
          className="border-border flex flex-col border-t px-4 py-2 md:hidden"
          aria-label={fa.nav.menu}
        >
          {links.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={navClass(active)}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </header>
  );
}
