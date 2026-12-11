import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import yintrenLogo from "../../../assets/Yintren Graduation Mark.png";
import campusBg from "../../../assets/Campus Collaboration at Golden Hour.png";
import { PublicNavbar } from "../../../components/layout/PublicNavbar";

interface AuthGlassLayoutProps {
  title: string;
  subtitle?: string;
  wide?: boolean;
  hidePublicNav?: boolean;
  children: ReactNode;
}

/**
 * Shared full-bleed glassmorphism layout for public auth routes (/login, /activate, /reset-password, /register)
 * and the isolated administrator sign-in view (/admin/login).
 */
export function AuthGlassLayout({
  title,
  subtitle,
  wide = false,
  hidePublicNav = false,
  children,
}: AuthGlassLayoutProps) {
  return (
    <div
      className="auth-stage"
      style={{
        backgroundImage: `linear-gradient(105deg, rgba(4, 24, 61, 0.36) 0%, rgba(4, 30, 78, 0.72) 55%, rgba(3, 25, 68, 0.88) 100%), url(${campusBg})`,
      }}
    >
      {hidePublicNav ? (
        <header className="public-nav" aria-label="Administration portal header">
          <div className="public-nav__inner">
            <Link to="/" className="public-nav__brand" aria-label="Yintren Home">
              <span className="public-nav__logo-box">
                <img src={yintrenLogo} alt="Yintren" className="public-nav__logo-img" />
              </span>
              <span className="public-nav__motto">Administration Console</span>
            </Link>
            <div className="public-nav__actions">
              <Link className="public-nav__cta" to="/">
                Public Site
              </Link>
            </div>
          </div>
        </header>
      ) : (
        <PublicNavbar />
      )}

      <div
        className={`auth-stage__center ${wide || hidePublicNav ? "auth-stage__center--wide" : ""}`}
      >
        <div className={`auth-stage__content ${wide ? "auth-stage__content--wide" : ""}`}>
          <div className={`auth-glass-frame ${wide ? "auth-glass-frame--wide" : ""}`}>
            <section className="auth-glass-card" aria-labelledby="auth-card-heading">
              <h1 id="auth-card-heading" className="auth-glass-card__title">
                {title}
              </h1>
              {subtitle && <p className="auth-glass-card__subtitle">{subtitle}</p>}

              {children}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
