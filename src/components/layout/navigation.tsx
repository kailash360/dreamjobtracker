"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Building2, Gauge, Settings, UserRound, Briefcase, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

type NavigationProps = {
  isAdmin: boolean;
  mobile?: boolean;
};

const baseItems = [
  { href: "/dashboard", label: "Dashboard", icon: Gauge },
  { href: "/companies", label: "Companies", icon: Building2 },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/notifications", label: "Matches", icon: Bell },
  { href: "/profile", label: "Profile", icon: UserRound },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Navigation({ isAdmin, mobile = false }: NavigationProps) {
  const pathname = usePathname();
  const items = isAdmin ? [...baseItems, { href: "/admin", label: "Admin", icon: ShieldCheck }] : baseItems;
  const mobileItems = items.slice(0, 5);

  const renderedItems = mobile ? mobileItems : items;

  return (
    <nav className={mobile ? "mobile-nav" : "nav-list"}>
      {renderedItems.map((item) => {
        const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            className={cn("nav-link", isActive && "active", mobile && "flex-col text-[11px] leading-tight")}
            href={item.href}
          >
            <Icon size={16} />
            <span className="nav-label">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
