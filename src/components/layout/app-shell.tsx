import type { ReactNode } from "react";
import { signOut } from "@/actions/auth";
import { Navigation } from "./navigation";
import { SubmitButton } from "@/components/ui/submit-button";

type AppShellProps = {
  title: string;
  subtitle: string;
  userName?: string;
  userEmail?: string;
  isAdmin: boolean;
  children: ReactNode;
};

type AppFrameProps = {
  userName?: string;
  userEmail?: string;
  isAdmin: boolean;
  children: ReactNode;
};

type PageHeaderProps = {
  title: string;
  subtitle: string;
};

export function AppFrame({ userName, userEmail, isAdmin, children }: AppFrameProps) {
  const displayIdentity = userName?.trim() || userEmail || "Signed in";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="grid">
          <div className="logo">DreamJobTracker</div>
          <Navigation isAdmin={isAdmin} />
        </div>
        <div className="card">
          <p
            className="muted"
            style={{ margin: 0, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            title={displayIdentity}
          >
            {displayIdentity}
          </p>
          <form action={signOut} style={{ marginTop: 12 }}>
            <SubmitButton className="btn btn-secondary" pendingLabel="Logging out...">
              Logout
            </SubmitButton>
          </form>
        </div>
      </aside>

      <main className="main-content">
        <div className="section-stack">{children}</div>
      </main>
      <Navigation isAdmin={isAdmin} mobile />
    </div>
  );
}

export function PageHeader({ title, subtitle }: PageHeaderProps) {
  return (
    <header className="page-header">
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </header>
  );
}

export function AppShell({ title, subtitle, userName, userEmail, isAdmin, children }: AppShellProps) {
  return (
    <AppFrame userName={userName} userEmail={userEmail} isAdmin={isAdmin}>
      <PageHeader title={title} subtitle={subtitle} />
      {children}
    </AppFrame>
  );
}
