 "use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { ChevronDown, PanelLeft, PanelLeftClose, UserCircle2 } from "lucide-react";
import { signOut } from "@/actions/auth";
import { Navigation } from "./navigation";
import { SubmitButton } from "@/components/ui/submit-button";
import { AppearanceToggle } from "@/components/settings/appearance-toggle";
import { ScoreCalculationHelp } from "@/components/dashboard/score-calculation-help";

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
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="app-shell bg-background text-foreground" style={{marginTop: "auto"}}>
      <aside className={`sidebar ${collapsed ? "sidebar-collapsed" : ""}`}>
        <div className="sidebar-inner">
          <div className="sidebar-header">
            <div className="logo">
              <span className="logo-text">DreamJobTracker</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary sidebar-collapse-btn"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setCollapsed((value) => !value)}
            >
              {collapsed ? <PanelLeft size={16} /> : <PanelLeftClose size={16} />}
            </button>
          </div>
          <Navigation isAdmin={isAdmin} />
          <ScoreCalculationHelp
            containerClassName="sidebar-score-help"
            buttonClassName="btn btn-track-untracked sidebar-action-btn sidebar-score-help-btn"
          />
          <details className="profile-menu sidebar-profile-menu">
            <summary className="profile-menu-trigger">
              <UserCircle2 size={18} />
              <span className="profile-name">{displayIdentity}</span>
              <ChevronDown size={16} />
            </summary>
            <div className="profile-menu-content card sidebar-profile-menu-content">
              <p className="muted profile-menu-email">{userEmail ?? displayIdentity}</p>
              <AppearanceToggle />
              <form action={signOut}>
                <SubmitButton className="btn btn-secondary sidebar-action-btn" pendingLabel="Logging out...">
                  Logout
                </SubmitButton>
              </form>
            </div>
          </details>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-spacer" />
        </header>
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
