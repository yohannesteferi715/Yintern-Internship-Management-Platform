import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import yintrenLogo from "../../assets/Yintren Graduation Mark.png";
import { PLATFORM_MOTTO, PLATFORM_TITLE } from "../../constants/branding";
import { useAuth } from "../../features/auth/context/AuthContext";
import { formatRoleLabel, getPortalPathForRole } from "../../types/api";
import { StatusBadge } from "../ui/StateDisplay";

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { user, isAuthenticated, signOut } = useAuth();
  const navigate = useNavigate();

  const isAdminSession = user?.role === "SUPER_ADMIN" || user?.role === "PLATFORM_ADMIN";

  async function handleLogout() {
    const redirectTarget = isAdminSession ? "/admin/login" : "/login";
    await signOut();
    navigate(redirectTarget, { replace: true });
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header__inner">
          <h1 className="app-header__title">
            {isAdminSession ? "Yintren Administration Portal" : PLATFORM_TITLE}
          </h1>

          <div className="app-header__right">
            <nav className="app-nav" aria-label="Primary navigation">
              <Link className="app-nav__link" to="/">
                Home
              </Link>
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
                  <Link className="app-nav__link" to="/register">
                    Register
                  </Link>
                </>
              )}
              <Link className="app-nav__link" to="/status">
                System Status
              </Link>
            </nav>

            {isAuthenticated && user && (
              <div className="app-header__user">
                <span>{user.full_name}</span>
                <StatusBadge variant="success" label={formatRoleLabel(user.role)} />
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => void handleLogout()}
                >
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="app-main">
        <div className="app-main__inner">
          <div className="app-brand-center">
            <Link
              to={isAuthenticated && user ? getPortalPathForRole(user.role) : "/login"}
              className="app-header__logo-badge"
              aria-label="Yintren Home"
            >
              <img src={yintrenLogo} alt="Yintren" className="app-header__logo-img" />
            </Link>
            <span className="app-header__motto">{PLATFORM_MOTTO}</span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
