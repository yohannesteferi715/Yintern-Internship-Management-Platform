import type { ReactNode } from "react";
import { Link } from "react-router-dom";

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="app-shell">
      <header className="app-header">
        <h1 className="app-header__title">Internship Management Platform</h1>
        <nav aria-label="Primary navigation">
          <Link to="/" style={{ color: "#f8fafc", textDecoration: "none" }}>
            System Status
          </Link>
        </nav>
      </header>
      <main className="app-main">{children}</main>
    </div>
  );
}
