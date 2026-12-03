"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Header link that shows which page you're on. */
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`hidden rounded-full px-3 py-1.5 transition-colors sm:inline-flex ${
        active
          ? "bg-[var(--foreground)]/[0.07] font-medium text-[var(--foreground)]"
          : "text-[var(--foreground)]/70 hover:bg-[var(--border)] hover:text-[var(--foreground)]"
      }`}
    >
      {children}
    </Link>
  );
}
