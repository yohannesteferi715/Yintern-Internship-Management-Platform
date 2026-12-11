import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../features/auth/context/AuthContext";
import { getPortalPathForRole } from "../../types/api";
import { StatusBadge } from "../ui/StateDisplay";

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { user, isAuthenticated, signOut } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await signOut();
    navigate("/login", { replace: true });
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header__brand">
          <h1 className="app-header__title">Internship Management Platform</h1>
          <nav className="app-nav" aria-label="Primary navigation">
            {isAuthenticated && user ? (
              <Link className="app-nav__link" to={getPortalPathForRole(user.role)}>
                Portal Home
              </Link>
            ) : (
              <>
                <Link className="app-nav__link" to="/login">
                  Sign In
                </Link>
                <Link className="app-nav__link" to="/activate">
                  Activate
                </Link>
              </>
            )}
            <Link className="app-nav__link" to="/status">
              System Status
            </Link>
          </nav>
        </div>

        {isAuthenticated && user && (
          <div className="app-header__user">
            <span>{user.full_name}</span>
            <StatusBadge variant="success" label={user.role} />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => void handleLogout()}
            >
              Sign Out
            </button>
          </div>
        )}
      </header>
      <main className="app-main">{children}</main>
    </div>
  );
}
