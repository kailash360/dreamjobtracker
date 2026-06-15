import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppFrame } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";

type AuthenticatedLayoutProps = {
  children: ReactNode;
};

export default async function AuthenticatedLayout({ children }: AuthenticatedLayoutProps) {
  const { user, profile, isAdmin } = await getAuthContext();

  if (!user) {
    redirect("/login");
  }

  return (
    <AppFrame userName={profile?.full_name ?? user.user_metadata?.full_name} userEmail={user.email} isAdmin={isAdmin}>
      {children}
    </AppFrame>
  );
}
