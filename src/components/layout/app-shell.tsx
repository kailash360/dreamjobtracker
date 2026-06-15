import type { ReactNode } from "react";
import { signOut } from "@/actions/auth";
import { Navigation } from "./navigation";

type AppShellProps = {
  title: string;
  subtitle: string;
  userEmail?: string;
  isAdmin: boolean;
  children: ReactNode;
};

export function AppShell({ title, subtitle, userEmail, isAdmin, children }: AppShellProps) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="grid">
          <div className="logo">DreamJobTracker</div>
          <Navigation isAdmin={isAdmin} />
        </div>
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            {userEmail ?? "Signed in"}
          </p>
          <form action={signOut} style={{ marginTop: 12 }}>
            <button className="btn btn-secondary" type="submit">
              Logout
            </button>
          </form>
        </div>
      </aside>

      <main className="main-content">
        <header className="page-header">
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </header>
        {children}
      </main>
      <Navigation isAdmin={isAdmin} mobile />
    </div>
  );
}
