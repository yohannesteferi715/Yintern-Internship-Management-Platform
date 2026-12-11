import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import yintrenLogo from "../../../assets/Yintren Graduation Mark.png";
import { PublicNavbar } from "../../../components/layout/PublicNavbar";
import { PLATFORM_MOTTO } from "../../../constants/branding";
import { getPortalPathForRole, type HealthResponse } from "../../../types/api";
import { useAuth } from "../../auth/context/AuthContext";
import { healthApi } from "../../health/api/healthApi";
import { CartoonStageHero } from "../components/CartoonStageHero";
import { CartoonStageMegaphone } from "../components/CartoonStageMegaphone";
import {
  ArrowRightIcon,
  CheckBadgeIcon,
  DotMatrixDecal,
  ModuleIcon,
} from "../components/LandingIcons";
import {
  PLATFORM_GUARANTEES,
  PLATFORM_MODULES,
  WORKFLOW_STEPS,
} from "../data/landingContent";
import "../styles/landing.css";

function CurvedBrushUnderline() {
  return (
    <svg
      className="landing-brush-svg"
      viewBox="0 0 180 18"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M3 12.5C45 3.5 130 2.5 177 11.5"
        stroke="currentColor"
        strokeWidth="5.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function LandingPage() {
  const { user, isAuthenticated } = useAuth();
  const [selectedModuleId, setSelectedModuleId] = useState<string>("student");
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    healthApi
      .getHealth(controller.signal)
      .then((data) => setHealth(data))
      .catch(() => {
        // Non-blocking readiness check; the dedicated System Status page handles retry states.
      });
    return () => controller.abort();
  }, []);

  const activePortalPath = isAuthenticated && user ? getPortalPathForRole(user.role) : "/login";
  const selectedModule =
    PLATFORM_MODULES.find((item) => item.id === selectedModuleId) ?? PLATFORM_MODULES[0];

  function resolveModuleTarget(ctaPath: string, hasPortalRole?: boolean): string {
    if (isAuthenticated && user && hasPortalRole) {
      return activePortalPath;
    }
    return ctaPath;
  }

  return (
    <div className="landing-page" id="top">
      <PublicNavbar />

      {/* =========================================================
          Hero Section
         ========================================================= */}
      <section className="landing-hero-shell">
        <div className="landing-hero-shell__orb landing-hero-shell__orb--left" aria-hidden="true" />
        <div className="landing-hero-shell__orb landing-hero-shell__orb--center" aria-hidden="true" />
        <div className="landing-hero-shell__orb landing-hero-shell__orb--right" aria-hidden="true" />
        <DotMatrixDecal className="landing-dots landing-dots--hero-right" />

        <div className="landing-container landing-hero__grid">
          <div className="landing-hero__copy">
            <span className="landing-eyebrow">Internship &amp; Career Placement Platform</span>

            <h1 className="landing-hero__title">
              Launch your internship journey{" "}
              <span className="landing-word-accent">
                easily
                <CurvedBrushUnderline />
              </span>
            </h1>

            <p className="landing-hero__subtitle">
              One trusted home connecting{" "}
              <strong className="landing-word-gold">students, universities, and host employers</strong>{" "}
              — sign in to your internship portal or activate your institutional invitation to begin.
            </p>

            <div className="landing-hero__cta-row">
              {isAuthenticated && user ? (
                <>
                  <Link className="landing-pill-btn landing-pill-btn--gold" to={activePortalPath}>
                    Go to My Portal <ArrowRightIcon />
                  </Link>
                  <Link className="landing-pill-btn landing-pill-btn--glass" to="/status">
                    Check System Status
                  </Link>
                </>
              ) : (
                <>
                  <Link className="landing-pill-btn landing-pill-btn--sapphire" to="/login">
                    Sign In to Portal <ArrowRightIcon />
                  </Link>
                  <Link className="landing-pill-btn landing-pill-btn--gold" to="/activate">
                    Activate Account
                  </Link>
                </>
              )}
            </div>

            <div className="landing-hero__quick-links">
              <span className="landing-quick-pill">
                <span className="landing-quick-pill__dot" />
                {PLATFORM_MOTTO}
              </span>
              <Link to="/register?type=independent" className="landing-hero__text-cta">
                Create Independent Account <ArrowRightIcon />
              </Link>
              <Link to="/register?type=university" className="landing-hero__text-cta">
                Register Institution <ArrowRightIcon />
              </Link>
              <Link to="/reset-password" className="landing-hero__text-cta">
                Forgot Password? <ArrowRightIcon />
              </Link>
              <Link to="/status" className="landing-hero__text-cta">
                System Status <ArrowRightIcon />
              </Link>
            </div>
          </div>

          <div className="landing-hero__visual">
            <CartoonStageHero health={health} />
          </div>
        </div>
      </section>

      <main>
        {/* =========================================================
            Section 2: Internship Portals & Member Access
           ========================================================= */}
        <section className="landing-modules" id="portals">
          <DotMatrixDecal className="landing-dots landing-dots--modules-left" />

          <div className="landing-container">
            <div className="landing-section-head">
              <span className="landing-eyebrow">Internship Portals &amp; Onboarding</span>
              <h2 className="landing-section-title">
                Connecting every internship{" "}
                <span className="landing-word-accent">
                  role
                  <CurvedBrushUnderline />
                </span>{" "}
                in one place
              </h2>
              <p className="landing-section-desc">
                Select any member workspace or onboarding option below to see how students,
                university supervisors, employers, and administrators connect on Yintren.
              </p>
            </div>

            <div className="modules-grid">
              {PLATFORM_MODULES.map((item) => {
                const isSelected = selectedModule?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`module-card ${isSelected ? "is-selected" : ""}`}
                    onClick={() => setSelectedModuleId(item.id)}
                  >
                    <span
                      className="module-card__icon"
                      style={{
                        backgroundColor: item.accentSoft,
                        color: item.accentHex,
                      }}
                    >
                      <ModuleIcon name={item.icon} />
                    </span>
                    <div className="module-card__body">
                      <h3>{item.title}</h3>
                      <p>{item.subtitle}</p>
                      <span className="module-card__meta">{item.badgeText}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedModule && (
              <div className="landing-glass-frame module-spotlight-frame">
                <div className="module-spotlight" aria-live="polite">
                  <div className="module-spotlight__left">
                    <span
                      className="module-spotlight__badge"
                      style={{
                        backgroundColor: selectedModule.accentSoft,
                        color: selectedModule.accentHex,
                      }}
                    >
                      {selectedModule.badgeText}
                    </span>
                    <h3>{selectedModule.title}</h3>
                    <p>{selectedModule.description}</p>
                    <div className="module-spotlight__chips">
                      {selectedModule.capabilities.map((cap) => (
                        <span key={cap} className="module-spotlight__chip">
                          <CheckBadgeIcon /> {cap}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="module-spotlight__actions">
                    <Link
                      className="landing-pill-btn landing-pill-btn--gold"
                      to={resolveModuleTarget(selectedModule.ctaPath, selectedModule.hasPortalRole)}
                    >
                      {isAuthenticated && user && selectedModule.hasPortalRole
                        ? "Open Your Portal"
                        : selectedModule.ctaLabel}
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* =========================================================
            Section 3: Megaphone Showcase ("Why Yintren")
           ========================================================= */}
        <section className="landing-provide" id="provide">
          <div className="landing-container">
            <div className="landing-glass-frame landing-provide__frame">
              <div className="landing-provide__card">
                <div className="landing-provide__visual">
                  <CartoonStageMegaphone />
                </div>

                <div className="landing-provide__copy">
                  <span className="landing-eyebrow">Why Choose Yintren</span>
                  <h2 className="landing-section-title landing-section-title--left">
                    Guiding students, faculty, and mentors into the{" "}
                    <span className="landing-word-accent">
                      right portal
                      <CurvedBrushUnderline />
                    </span>
                  </h2>
                  <p className="landing-section-desc landing-section-desc--left">
                    Yintren keeps internship onboarding clear and dependable for every partner — from
                    your first invitation code through daily portal access.
                  </p>

                  <ul className="provide-checklist">
                    {PLATFORM_GUARANTEES.map((item) => (
                      <li key={item}>
                        <span className="provide-checklist__icon">
                          <CheckBadgeIcon />
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="provide-actions">
                    <Link
                      className="landing-pill-btn landing-pill-btn--sapphire"
                      to={isAuthenticated && user ? activePortalPath : "/login"}
                    >
                      {isAuthenticated && user ? "Open My Portal" : "Sign In to Yintren"}
                    </Link>
                    <Link className="landing-pill-btn landing-pill-btn--glass" to="/activate">
                      Activate Account
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =========================================================
            Section 4: How It Works
           ========================================================= */}
        <section className="landing-workflow" id="workflow">
          <div className="landing-container">
            <div className="landing-section-head">
              <span className="landing-eyebrow">How Yintren Works</span>
              <h2 className="landing-section-title">
                How{" "}
                <span className="landing-word-accent">
                  Yintren
                  <CurvedBrushUnderline />
                </span>{" "}
                takes you from invitation to active placement portal
              </h2>
            </div>

            <div className="workflow-grid">
              {WORKFLOW_STEPS.map((item) => (
                <article key={item.step} className="workflow-card">
                  <span className="workflow-card__step">{item.step}</span>
                  <h3>{item.title}</h3>
                  <p>{item.summary}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* =========================================================
            Section 5: Closing CTA Banner
           ========================================================= */}
        <section className="landing-cta-band">
          <div className="landing-container">
            <div className="landing-glass-frame">
              <div className="landing-cta-banner">
                <div className="landing-cta-banner__copy">
                  <span className="landing-eyebrow">Start Your Journey</span>
                  <h2>Ready to enter your internship workspace?</h2>
                  <p>
                    Sign in to continue where you left off, activate a new invitation from your
                    university or employer, or verify live system availability.
                  </p>
                </div>
                <div className="landing-cta-banner__actions">
                  <Link
                    className="landing-pill-btn landing-pill-btn--gold"
                    to={isAuthenticated && user ? activePortalPath : "/login"}
                  >
                    {isAuthenticated && user ? "Go to My Portal" : "Sign In Now"}
                  </Link>
                  <Link className="landing-pill-btn landing-pill-btn--glass" to="/activate">
                    Activate Account
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* =========================================================
          Footer
         ========================================================= */}
      <footer className="landing-footer">
        <div className="landing-container landing-footer__inner">
          <div className="landing-footer__brand">
            <span className="public-nav__logo-box">
              <img src={yintrenLogo} alt="Yintren" className="public-nav__logo-img" />
            </span>
            <p className="landing-footer__motto">{PLATFORM_MOTTO}</p>
          </div>

          <nav className="landing-footer__links" aria-label="Footer navigation">
            <a href="#top">Home</a>
            <Link to="/login">Sign In</Link>
            <Link to="/activate">Activate</Link>
            <Link to="/reset-password">Reset Password</Link>
            <Link to="/status">System Status</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
