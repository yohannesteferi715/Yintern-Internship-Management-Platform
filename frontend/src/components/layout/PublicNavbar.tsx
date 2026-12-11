import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import yintrenLogo from "../../assets/Yintren Graduation Mark.png";
import { PLATFORM_MOTTO } from "../../constants/branding";
import { useAuth } from "../../features/auth/context/AuthContext";
import { getPortalPathForRole } from "../../types/api";
import "./PublicNavbar.css";

interface NavRouteItem {
  label: string;
  to: string;
  matchPaths?: string[];
}

const PUBLIC_NAV_ITEMS: NavRouteItem[] = [
  { label: "Home", to: "/" },
  { label: "Sign In", to: "/login" },
  { label: "Activate", to: "/activate", matchPaths: ["/activate", "/reset-password"] },
  { label: "Register", to: "/register" },
  { label: "System Status", to: "/status" },
];

/**
 * Unified top navigation bar shared across Landing (/), Sign In (/login),
 * Activate Account (/activate), and Reset Password (/reset-password).
 */
export function PublicNavbar() {
  const { user, isAuthenticated } = useAuth();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  const portalPath = isAuthenticated && user ? getPortalPathForRole(user.role) : "/login";

  function isItemActive(item: NavRouteItem): boolean {
    if (item.matchPaths) {
      return item.matchPaths.includes(pathname);
    }
    return pathname === item.to;
  }

  const secondaryCta =
    pathname === "/activate" || pathname === "/reset-password"
      ? { label: "Sign In", to: "/login" }
      : { label: "Activate Account", to: "/activate" };

  return (
    <header className="public-nav">
      <div className="public-nav__inner">
        <Link to="/" className="public-nav__brand" aria-label="Yintren Home">
          <span className="public-nav__logo-box">
            <img src={yintrenLogo} alt="Yintren" className="public-nav__logo-img" />
          </span>
          <span className="public-nav__motto">{PLATFORM_MOTTO}</span>
        </Link>

        <nav className="public-nav__links" aria-label="Primary navigation">
          {PUBLIC_NAV_ITEMS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`public-nav__link ${isItemActive(item) ? "is-active" : ""}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="public-nav__actions">
          {isAuthenticated && user ? (
            <>
              <span className="public-nav__user-chip">{user.full_name}</span>
              <Link className="public-nav__cta public-nav__cta--sapphire" to={portalPath}>
                Go to My Portal
              </Link>
            </>
          ) : (
            <Link className="public-nav__cta" to={secondaryCta.to}>
              {secondaryCta.label}
            </Link>
          )}

          <button
            type="button"
            className="public-nav__toggle"
            aria-expanded={menuOpen}
            aria-label="Toggle navigation menu"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav className="public-nav__mobile" aria-label="Mobile navigation">
          {PUBLIC_NAV_ITEMS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={isItemActive(item) ? "is-active" : undefined}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </Link>
          ))}
          <div className="public-nav__mobile-cta">
            {isAuthenticated && user ? (
              <Link
                className="public-nav__cta public-nav__cta--sapphire"
                to={portalPath}
                onClick={() => setMenuOpen(false)}
              >
                Go to My Portal
              </Link>
            ) : (
              <Link
                className="public-nav__cta"
                to={secondaryCta.to}
                onClick={() => setMenuOpen(false)}
              >
                {secondaryCta.label}
              </Link>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
