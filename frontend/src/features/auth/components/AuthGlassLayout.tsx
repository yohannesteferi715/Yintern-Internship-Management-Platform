import type { ReactNode } from "react";
import campusBg from "../../../assets/Campus Collaboration at Golden Hour.png";
import { PublicNavbar } from "../../../components/layout/PublicNavbar";

interface AuthGlassLayoutProps {
  title: string;
  subtitle?: string;
  wide?: boolean;
  children: ReactNode;
}

/**
 * Shared full-bleed glassmorphism layout for public auth routes (/login, /activate, /reset-password, /register),
 * using the unified PublicNavbar shared with the Landing Page.
 */
export function AuthGlassLayout({ title, subtitle, wide = false, children }: AuthGlassLayoutProps) {
  return (
    <div
      className="auth-stage"
      style={{
        backgroundImage: `linear-gradient(105deg, rgba(4, 24, 61, 0.36) 0%, rgba(4, 30, 78, 0.72) 55%, rgba(3, 25, 68, 0.88) 100%), url(${campusBg})`,
      }}
    >
      <PublicNavbar />

      <div className={`auth-stage__center ${wide ? "auth-stage__center--wide" : ""}`}>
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
