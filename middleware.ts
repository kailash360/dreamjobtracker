import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/jobs",
  "/companies",
  "/notifications",
  "/saved-jobs",
  "/complete-profile",
  "/profile",
  "/settings",
  "/admin",
];

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function hasPasswordAmr(accessToken: string | undefined): boolean {
  if (!accessToken) return false;
  const parts = accessToken.split(".");
  if (parts.length < 2) return false;

  try {
    const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded)) as { amr?: unknown };
    if (!Array.isArray(payload.amr)) return false;
    return payload.amr.some((entry) => {
      if (typeof entry === "string") return entry.toLowerCase() === "password";
      if (entry && typeof entry === "object") {
        const method = (entry as { method?: unknown }).method;
        return typeof method === "string" && method.toLowerCase() === "password";
      }
      return false;
    });
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { response, user, session } = await updateSession(request);
  const { pathname } = request.nextUrl;

  if (!isProtected(pathname)) {
    return response;
  }

  if (!user) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  if (pathname.startsWith("/admin")) {
    const adminEmail = process.env.ADMIN_EMAIL;
    const isAdminByEmail = Boolean(adminEmail && user.email?.toLowerCase() === adminEmail.toLowerCase());
    const hasPasswordSession = hasPasswordAmr(session?.access_token);
    if (!isAdminByEmail || !hasPasswordSession) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/login";
      redirectUrl.searchParams.set("next", "/admin");
      redirectUrl.searchParams.set("error", "Admin access requires email and password login.");
      return NextResponse.redirect(redirectUrl);
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
