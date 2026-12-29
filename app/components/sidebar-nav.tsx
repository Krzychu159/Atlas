"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "@/app/components/navigation";

type SidebarNavProps = {
  items: NavItem[];
  onNavigate?: () => void;
  compact?: boolean;
  label?: string;
};

export function SidebarNav({ items, onNavigate, compact = false, label = "Menu główne" }: SidebarNavProps) {
  const pathname = usePathname();
  const groups: { label: NavItem["group"]; items: NavItem[] }[] = [];

  for (const item of items) {
    const previous = groups[groups.length - 1];
    if (previous && previous.label === item.group) previous.items.push(item);
    else groups.push({ label: item.group, items: [item] });
  }

  function renderItem(item: NavItem) {
    const isDashboard =
      item.href === "/owner" ||
      item.href === "/trainer" ||
      item.href === "/client";

    const isActive = isDashboard
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`);

    return (
      <Link
        key={item.href}
        href={item.href}
        // Without loading.tsx a dynamic route prefetch carries only the route tree,
        // yet still hits the session check, so it costs more than it saves.
        prefetch={false}
        onClick={onNavigate}
        aria-current={isActive ? "page" : undefined}
        className={[
          "group flex min-h-11 items-center px-3 py-3 transition-all duration-200 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-light",
          compact ? "md:min-h-10 md:py-2 md:text-sm" : "",
          item.mobileOnly ? "md:hidden" : "",
          isActive
            ? "border-l-4 border-primary bg-surface-container text-primary-light shadow-soft"
            : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface",
        ].join(" ")}
      >
        <item.icon className="mr-3 h-5 w-5 shrink-0" />
        <span className="font-medium">{item.label}</span>
      </Link>
    );
  }

  return (
    <nav data-atlas-sidebar-nav aria-label={label} className="flex flex-col gap-4 md:gap-3">
      {groups.map((group, index) => (
        <div
          key={group.label ?? `ungrouped-${index}`}
          role={group.label ? "group" : undefined}
          aria-label={group.label}
          className={group.items.every(item => item.mobileOnly) ? "md:hidden" : undefined}
        >
          {group.label ? (
            <p aria-hidden="true" className="mb-1 px-3 text-[0.6875rem] font-semibold uppercase leading-5 tracking-widest text-on-surface-muted">
              {group.label}
            </p>
          ) : null}
          <div className={`flex flex-col gap-2 ${compact ? "md:gap-1" : ""}`}>
            {group.items.map(renderItem)}
          </div>
        </div>
      ))}
    </nav>
  );
}
