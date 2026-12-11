import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import campusBg from "../../../assets/Campus Collaboration at Golden Hour.png";
import yintrenLogo from "../../../assets/Yintren Graduation Mark.png";
import { PLATFORM_MOTTO } from "../../../constants/branding";

interface AuthGlassLayoutProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

/**
 * Shared full-bleed glassmorphism layout for public auth routes (/login, /activate, /reset-password).
 */
export function AuthGlassLayout({ title, subtitle, children }: AuthGlassLayoutProps) {
  return (
    <div
      className="auth-stage"
      style={{
        backgroundImage: `linear-gradient(105deg, rgba(4, 24, 61, 0.35) 0%, rgba(4, 30, 78, 0.72) 55%, rgba(3, 25, 68, 0.88) 100%), url(${campusBg})`,
      }}
    >
      <div className="auth-stage__topbar">
        <div className="auth-motto-banner" aria-label="Platform motto">
          <span className="auth-motto-banner__dot" aria-hidden="true" />
          <span className="auth-motto-banner__text">{PLATFORM_MOTTO}</span>
          <span className="auth-motto-banner__line" aria-hidden="true" />
        </div>

        <Link className="auth-stage__status-link" to="/status">
          System Status
        </Link>
      </div>

      <div className="auth-stage__content">
        <div className="auth-glass-frame">
          <section className="auth-glass-card" aria-labelledby="auth-card-heading">
            <div className="auth-glass-card__logo-wrap">
              <img
                src={yintrenLogo}
                alt="Yintren Internship Management Platform"
                className="auth-glass-card__logo"
              />
            </div>

            <h1 id="auth-card-heading" className="auth-glass-card__title">
              {title}
            </h1>
            {subtitle && <p className="auth-glass-card__subtitle">{subtitle}</p>}

            {children}
          </section>
        </div>
      </div>
    </div>
  );
}
