"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavigationProps = {
  isAdmin: boolean;
  mobile?: boolean;
};

const baseItems = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/jobs", label: "Jobs" },
  { href: "/companies", label: "Dream Companies" },
  { href: "/notifications", label: "Notifications" },
  { href: "/saved-jobs", label: "Saved Jobs" },
  { href: "/profile", label: "Profile" },
  { href: "/settings", label: "Settings" },
];

export function Navigation({ isAdmin, mobile = false }: NavigationProps) {
  const pathname = usePathname();
  const items = isAdmin ? [...baseItems, { href: "/admin", label: "Admin" }] : baseItems;
  const mobileItems = items.slice(0, 5);

  const renderedItems = mobile ? mobileItems : items;

  return (
    <nav className={mobile ? "mobile-nav" : "nav-list"}>
      {renderedItems.map((item) => {
        const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link key={item.href} className={`nav-link ${isActive ? "active" : ""}`} href={item.href}>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
