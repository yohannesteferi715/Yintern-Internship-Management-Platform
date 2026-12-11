import { useMemo, useState } from "react";
import { EmptyState, ErrorState, LoadingState, StatusBadge } from "../../../components/ui/StateDisplay";
import {
  ChevronRightIcon,
  ClockAlertIcon,
  PlusIcon,
  UsersIcon,
} from "../../../components/ui/PortalIcons";
import {
  formatUserStatusLabel,
  getUserStatusBadgeVariant,
  type MentorPublic,
  type OrganizationPublic,
  type UserPublic,
} from "../../../types/api";
import { getInstitutionStatusMeta } from "../../institutions/components/InstitutionProfileSection";

export type OrgSectionKey =
  | "dashboard"
  | "profile"
  | "mentors"
  | "opportunities"
  | "applicants"
  | "placements"
  | "assessments"
  | "notifications";

interface OrgDashboardViewProps {
  user: UserPublic | null;
  isOrgAdmin: boolean;
  organization: OrganizationPublic | null;
  mentorsSummary: MentorPublic[];
  mentorsTotal: number;
  myMentorProfile: MentorPublic | null;
  loading: boolean;
  error: string | null;
  onNavigate: (section: OrgSectionKey) => void;
  onOpenAddMentor: () => void;
  onRetry: () => void;
}

type StatsChartTab = "overview" | "statuses";
type StatsScopeFilter = "roster" | "v0";

function getGreetingPrefix(): string {
  const hour = new Date().getHours();
  if (hour < 12) {
    return "Good morning";
  }
  if (hour < 18) {
    return "Good afternoon";
  }
  return "Good evening";
}

function getFirstName(fullName: string | undefined): string {
  if (!fullName) {
    return "there";
  }
  return fullName.trim().split(/\s+/)[0] || "there";
}

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "MT";
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

/**
 * Organization & Workplace Mentor dashboard view matching the JobHuntly 3-zone SaaS layout
 * in the platform faded-blue palette with 100% live backend data and honest V0 stage actions.
 */
export function OrgDashboardView({
  user,
  isOrgAdmin,
  organization,
  mentorsSummary,
  mentorsTotal,
  myMentorProfile,
  loading,
  error,
  onNavigate,
  onOpenAddMentor,
  onRetry,
}: OrgDashboardViewProps) {
  const [chartTab, setChartTab] = useState<StatsChartTab>("overview");
  const [scopeFilter, setScopeFilter] = useState<StatsScopeFilter>("roster");

  const mentorCounts = useMemo(() => {
    const active = mentorsSummary.filter((m) => m.user_status === "ACTIVE").length;
    const pending = mentorsSummary.filter((m) => m.user_status === "PENDING_ACTIVATION").length;
    const deactivated = mentorsSummary.filter(
      (m) => m.user_status === "DEACTIVATED" || m.user_status === "SUSPENDED"
    ).length;
    return { active, pending, deactivated };
  }, [mentorsSummary]);

  const rosterChartBuckets = useMemo(
    () => [
      { label: "Total", value: mentorsTotal, secondary: mentorCounts.active },
      { label: "Active", value: mentorCounts.active, secondary: 0 },
      { label: "Pending", value: mentorCounts.pending, secondary: 0 },
      { label: "Inactive", value: mentorCounts.deactivated, secondary: 0 },
      { label: "S06 Opp.", value: 0, secondary: 0 },
      { label: "S08 App.", value: 0, secondary: 0 },
      { label: "S09 Plc.", value: 0, secondary: 0 },
    ],
    [mentorCounts, mentorsTotal]
  );

  const chartMax = useMemo(() => {
    const maxVal = rosterChartBuckets.reduce(
      (acc, b) => Math.max(acc, b.value, b.secondary),
      0
    );
    return Math.max(4, Math.ceil(maxVal / 2) * 2);
  }, [rosterChartBuckets]);

  if (loading && !organization && !myMentorProfile) {
    return <LoadingState message="Loading organization workspace..." />;
  }

  if (error && !organization && !myMentorProfile) {
    return <ErrorState message={error} onRetry={onRetry} />;
  }

  const todayFormatted = new Date().toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  // Tailored Mentor View (SRS Section 9: WORKPLACE_MENTOR cannot access Company Profile / Mentors CRUD / Applicants)
  if (!isOrgAdmin) {
    const mentorStatus = myMentorProfile
      ? {
          variant: getUserStatusBadgeVariant(myMentorProfile.user_status),
          label: formatUserStatusLabel(myMentorProfile.user_status),
        }
      : { variant: "success" as const, label: "Active" };

    return (
      <div className="admin-dashboard-stack">
        <div className="org-greeting-row">
          <div>
            <h1 className="org-greeting-title">
              {getGreetingPrefix()}, {getFirstName(myMentorProfile?.full_name ?? user?.full_name)}
            </h1>
            <p className="muted" style={{ margin: "0.2rem 0 0" }}>
              Workplace mentor portal for assigned intern supervision and periodic evaluations.
            </p>
          </div>
          <div className="org-date-pill">
            <span>{todayFormatted}</span>
            <StatusBadge variant={mentorStatus.variant} label={mentorStatus.label} />
          </div>
        </div>

        <div className="org-hero-grid">
          <button
            type="button"
            className="org-hero-card org-hero-card--deep"
            onClick={() => onNavigate("profile")}
          >
            <div className="org-hero-card__main">
              <strong className="org-hero-card__num">1</strong>
              <span className="org-hero-card__text">Mentor profile active</span>
            </div>
            <ChevronRightIcon />
          </button>

          <button
            type="button"
            className="org-hero-card org-hero-card--mid"
            onClick={() => onNavigate("placements")}
          >
            <div className="org-hero-card__main">
              <strong className="org-hero-card__num">—</strong>
              <span className="org-hero-card__text">Assigned interns (Stage 09)</span>
            </div>
            <ChevronRightIcon />
          </button>

          <button
            type="button"
            className="org-hero-card org-hero-card--soft"
            onClick={() => onNavigate("assessments")}
          >
            <div className="org-hero-card__main">
              <strong className="org-hero-card__num">—</strong>
              <span className="org-hero-card__text">Assessments due (Stage 10)</span>
            </div>
            <ChevronRightIcon />
          </button>
        </div>

        <div className="org-main-split">
          <section className="admin-card">
            <div className="admin-card__header">
              <div>
                <h2 style={{ margin: 0 }}>My Mentor Profile</h2>
                <p className="muted" style={{ margin: "0.2rem 0 0", fontSize: "0.84rem" }}>
                  Authenticated profile returned by GET /organization/mentors/me
                </p>
              </div>
              <StatusBadge variant={mentorStatus.variant} label={mentorStatus.label} />
            </div>

            {myMentorProfile ? (
              <div className="org-mentor-profile-grid">
                <div>
                  <span className="muted">Full Name</span>
                  <strong>{myMentorProfile.full_name}</strong>
                </div>
                <div>
                  <span className="muted">Email</span>
                  <strong>{myMentorProfile.email}</strong>
                </div>
                <div>
                  <span className="muted">Job Title</span>
                  <strong>{myMentorProfile.job_title ?? "—"}</strong>
                </div>
                <div>
                  <span className="muted">Phone</span>
                  <strong>{myMentorProfile.phone ?? "—"}</strong>
                </div>
              </div>
            ) : (
              <EmptyState title="Mentor Profile Unavailable" description="Retry loading your mentor record." />
            )}
          </section>

          <section className="admin-card">
            <h2 style={{ marginTop: 0 }}>V0 Planned Mentor Actions</h2>
            <p className="muted" style={{ marginTop: 0, fontSize: "0.86rem" }}>
              Defined in SRS Section 4.10 &amp; 9 for Workplace Mentors (Stages 09–10).
            </p>
            <div className="org-quick-actions-col">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => onNavigate("assessments")}
              >
                Create Draft / Submit Assessment (Stage 10)
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => onNavigate("placements")}
              >
                View Assigned Placements (Stage 09)
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => onNavigate("opportunities")}
              >
                Browse Organization Opportunities (Stage 06)
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const isVerified = organization?.status === "VERIFIED";
  const orgStatusMeta = organization
    ? getInstitutionStatusMeta(organization.status)
    : { label: "Loading", variant: "warning" as const };

  const denom = Math.max(mentorsTotal, 1);
  const activePct = Math.round((mentorCounts.active / denom) * 100);
  const pendingPct = Math.round((mentorCounts.pending / denom) * 100);
  const deactivatedPct = Math.max(0, 100 - activePct - pendingPct);

  return (
    <div className="admin-dashboard-stack">
      {/* Greeting Row matching JobHuntly header */}
      <div className="org-greeting-row">
        <div>
          <h1 className="org-greeting-title">
            {getGreetingPrefix()}, {getFirstName(user?.full_name)}
          </h1>
          <p className="muted" style={{ margin: "0.2rem 0 0" }}>
            Here is your live workspace summary for{" "}
            <strong>{organization?.name ?? "your organization"}</strong>.
          </p>
        </div>
        <div className="org-date-pill">
          <span>{todayFormatted}</span>
          <StatusBadge variant={orgStatusMeta.variant} label={orgStatusMeta.label} />
        </div>
      </div>

      {/* Onboarding Readiness Callout when Organization is still awaiting verification or rejected */}
      {organization && !isVerified && (
        <section className="org-onboarding-card" aria-label="Verification onboarding checklist">
          <div className="org-onboarding-card__body">
            <div>
              <strong style={{ color: "var(--blue-deep)", fontSize: "0.98rem" }}>
                {organization.status === "REJECTED"
                  ? "Registration Declined — Resubmission Required"
                  : "Awaiting Platform Super Admin Verification (BR-02)"}
              </strong>
              <p className="muted" style={{ margin: "0.25rem 0 0", fontSize: "0.86rem" }}>
                {organization.status === "REJECTED"
                  ? organization.review_reason ??
                    "Please update your organization details and resubmit for Super Admin approval."
                  : "Once a Super Admin verifies your organization, adding workplace mentors and V0 internship hiring actions will unlock automatically."}
              </p>
            </div>
            <div className="actions-cell">
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => onNavigate("profile")}
              >
                {organization.status === "REJECTED" ? "Edit & Resubmit Profile" : "Review Company Profile"}
              </button>
            </div>
          </div>
          <div className="org-onboarding-steps">
            <span className="org-step org-step--done">1. Registered</span>
            <span
              className={`org-step ${
                organization.status === "REJECTED" ? "org-step--warn" : "org-step--active"
              }`}
            >
              2. {organization.status === "REJECTED" ? "Revision Needed" : "Pending Super Admin Review"}
            </span>
            <span className="org-step">3. Mentors &amp; Opportunities Unlocked</span>
          </div>
        </section>
      )}

      {/* Row 1: 3 Colorful Hero Action Cards */}
      <div className="org-hero-grid">
        <button
          type="button"
          className="org-hero-card org-hero-card--deep"
          onClick={() => onNavigate("mentors")}
        >
          <div className="org-hero-card__main">
            <strong className="org-hero-card__num">{mentorsTotal}</strong>
            <span className="org-hero-card__text">Workplace mentors registered</span>
          </div>
          <ChevronRightIcon />
        </button>

        <button
          type="button"
          className="org-hero-card org-hero-card--mid"
          onClick={() => onNavigate("applicants")}
          title="Planned V0 module — Stages 07–08 backend not yet implemented"
        >
          <div className="org-hero-card__main">
            <strong className="org-hero-card__num">—</strong>
            <span className="org-hero-card__text">Applicants to review (Stage 08)</span>
          </div>
          <ChevronRightIcon />
        </button>

        <button
          type="button"
          className="org-hero-card org-hero-card--soft"
          onClick={() => onNavigate("placements")}
          title="Planned V0 module — Stage 09 backend not yet implemented"
        >
          <div className="org-hero-card__main">
            <strong className="org-hero-card__num">—</strong>
            <span className="org-hero-card__text">Active placements (Stage 09)</span>
          </div>
          <ChevronRightIcon />
        </button>
      </div>

      {/* Row 2: Left Main Statistics Card + Right Stacked Summary Cards */}
      <div className="org-main-split">
        <section className="admin-card" aria-labelledby="org-stats-heading">
          <div className="admin-card__header admin-card__header--wrap">
            <div>
              <h2 id="org-stats-heading" style={{ margin: 0 }}>
                Organization &amp; Team Statistics
              </h2>
              <p className="muted" style={{ margin: "0.2rem 0 0", fontSize: "0.84rem" }}>
                Live workplace mentor counts alongside V0 module readiness
              </p>
            </div>
            <div className="portal-tabs" role="tablist" aria-label="Statistics mode">
              <button
                type="button"
                role="tab"
                aria-selected={scopeFilter === "roster"}
                className={`portal-tab ${scopeFilter === "roster" ? "portal-tab--active" : ""}`}
                onClick={() => setScopeFilter("roster")}
              >
                Roster
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scopeFilter === "v0"}
                className={`portal-tab ${scopeFilter === "v0" ? "portal-tab--active" : ""}`}
                onClick={() => setScopeFilter("v0")}
              >
                V0 Modules
              </button>
            </div>
          </div>

          <div className="org-underline-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={chartTab === "overview"}
              className={`org-underline-tab ${chartTab === "overview" ? "org-underline-tab--active" : ""}`}
              onClick={() => setChartTab("overview")}
            >
              Overview
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={chartTab === "statuses"}
              className={`org-underline-tab ${chartTab === "statuses" ? "org-underline-tab--active" : ""}`}
              onClick={() => setChartTab("statuses")}
            >
              Mentor Statuses
            </button>
          </div>

          <div className="org-stats-inner-grid">
            {scopeFilter === "v0" ? (
              <div className="org-v0-pipeline-list">
                <button
                  type="button"
                  className="org-pipeline-item org-pipeline-item--ready"
                  onClick={() => onNavigate("profile")}
                >
                  <span>Stage 04 · Company Profile &amp; Verification</span>
                  <StatusBadge variant={orgStatusMeta.variant} label={orgStatusMeta.label} />
                </button>
                <button
                  type="button"
                  className="org-pipeline-item org-pipeline-item--ready"
                  onClick={() => onNavigate("mentors")}
                >
                  <span>Stage 04 · Workplace Mentors ({mentorsTotal})</span>
                  <StatusBadge variant={isVerified ? "success" : "warning"} label={isVerified ? "Live" : "Locked (BR-02)"} />
                </button>
                <button
                  type="button"
                  className="org-pipeline-item"
                  onClick={() => onNavigate("opportunities")}
                >
                  <span>Stage 06 · Internship Opportunities (FR-ORG-03)</span>
                  <span className="admin-nav-stage-pill">Planned</span>
                </button>
                <button
                  type="button"
                  className="org-pipeline-item"
                  onClick={() => onNavigate("applicants")}
                >
                  <span>Stages 07–08 · Applicant Review (FR-APP-01..08)</span>
                  <span className="admin-nav-stage-pill">Planned</span>
                </button>
                <button
                  type="button"
                  className="org-pipeline-item"
                  onClick={() => onNavigate("placements")}
                >
                  <span>Stage 09 · Intern Placements (FR-PLC-01..05)</span>
                  <span className="admin-nav-stage-pill">Planned</span>
                </button>
                <button
                  type="button"
                  className="org-pipeline-item"
                  onClick={() => onNavigate("assessments")}
                >
                  <span>Stage 10 · Assessments Read View (FR-ASM-09)</span>
                  <span className="admin-nav-stage-pill">Planned</span>
                </button>
              </div>
            ) : (
              <div className="stats-chart-frame" role="region" aria-label="Mentor statistics chart">
                <div className="stats-chart-y-axis" aria-hidden="true">
                  <span>{chartMax}</span>
                  <span>{Math.round(chartMax * 0.5)}</span>
                  <span>0</span>
                </div>
                <div className="stats-chart-plot">
                  <div className="stats-chart-gridlines" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="org-chart-groups">
                    {rosterChartBuckets.map((bucket) => {
                      const mainH = Math.round((bucket.value / chartMax) * 100);
                      const secH = Math.round((bucket.secondary / chartMax) * 100);
                      return (
                        <div key={bucket.label} className="stats-chart-group">
                          <div className="org-stacked-bar-track" tabIndex={0}>
                            <span className="stats-chart-tooltip">
                              {bucket.label}: {bucket.value}
                            </span>
                            {chartTab === "overview" && bucket.secondary > 0 && (
                              <div
                                className="org-bar-segment org-bar-segment--accent"
                                style={{ height: `${Math.max(secH, 6)}%` }}
                              />
                            )}
                            <div
                              className="org-bar-segment org-bar-segment--primary"
                              style={{ height: `${Math.max(mainH, bucket.value > 0 ? 8 : 3)}%` }}
                              aria-label={`${bucket.label}: ${bucket.value}`}
                            />
                          </div>
                          <span className="stats-chart-x-label">{bucket.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div className="org-side-kpis">
              <div className="org-mini-kpi-card">
                <div className="org-mini-kpi-card__top">
                  <span className="muted">Active Mentors</span>
                  <span className="org-mini-icon org-mini-icon--blue">
                    <UsersIcon />
                  </span>
                </div>
                <strong className="org-mini-kpi-card__val">{mentorCounts.active}</strong>
                <span className="muted" style={{ fontSize: "0.76rem" }}>
                  Ready for intern assignment
                </span>
              </div>

              <div className="org-mini-kpi-card">
                <div className="org-mini-kpi-card__top">
                  <span className="muted">Pending Activation</span>
                  <span className="org-mini-icon org-mini-icon--amber">
                    <ClockAlertIcon />
                  </span>
                </div>
                <strong className="org-mini-kpi-card__val">{mentorCounts.pending}</strong>
                <span className="muted" style={{ fontSize: "0.76rem" }}>
                  Awaiting one-time code activation
                </span>
              </div>
            </div>
          </div>
        </section>

        <div className="org-right-column">
          <section className="admin-card org-open-card">
            <div className="admin-card__header" style={{ marginBottom: "0.5rem" }}>
              <h2 style={{ margin: 0 }}>Opportunities</h2>
              <span className="admin-nav-stage-pill">Stage 06</span>
            </div>
            <div className="org-open-card__metric">
              <strong>—</strong>
              <span className="muted">Published Opportunities</span>
            </div>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              style={{ marginTop: "0.85rem", width: "100%", justifyContent: "center" }}
              onClick={() => onNavigate("opportunities")}
            >
              <PlusIcon /> Manage Opportunities (Stage 06)
            </button>
          </section>

          <section className="admin-card">
            <h2 style={{ margin: "0 0 0.65rem" }}>Mentors Summary</h2>
            <div className="org-open-card__metric" style={{ marginBottom: "0.75rem" }}>
              <strong>{mentorsTotal}</strong>
              <span className="muted">Workplace Mentors</span>
            </div>

            <div className="org-breakdown-bar" aria-label="Mentor account status breakdown">
              {mentorsTotal === 0 ? (
                <div className="org-breakdown-seg org-breakdown-seg--empty" style={{ width: "100%" }} />
              ) : (
                <>
                  {mentorCounts.active > 0 && (
                    <div
                      className="org-breakdown-seg org-breakdown-seg--active"
                      style={{ width: `${activePct}%` }}
                      title={`Active: ${mentorCounts.active}`}
                    />
                  )}
                  {mentorCounts.pending > 0 && (
                    <div
                      className="org-breakdown-seg org-breakdown-seg--pending"
                      style={{ width: `${pendingPct}%` }}
                      title={`Pending Activation: ${mentorCounts.pending}`}
                    />
                  )}
                  {mentorCounts.deactivated > 0 && (
                    <div
                      className="org-breakdown-seg org-breakdown-seg--inactive"
                      style={{ width: `${deactivatedPct}%` }}
                      title={`Deactivated: ${mentorCounts.deactivated}`}
                    />
                  )}
                </>
              )}
            </div>

            <div className="org-breakdown-legend">
              <div className="org-legend-row">
                <span className="org-legend-dot org-legend-dot--active" />
                <span>Active :</span>
                <strong>{mentorCounts.active}</strong>
              </div>
              <div className="org-legend-row">
                <span className="org-legend-dot org-legend-dot--pending" />
                <span>Pending :</span>
                <strong>{mentorCounts.pending}</strong>
              </div>
              <div className="org-legend-row">
                <span className="org-legend-dot org-legend-dot--inactive" />
                <span>Deactivated :</span>
                <strong>{mentorCounts.deactivated}</strong>
              </div>
              <div className="org-legend-row">
                <span className="org-legend-dot org-legend-dot--verified" />
                <span>Org Status :</span>
                <strong>{isVerified ? "Verified" : "Pending"}</strong>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Row 3: Workplace Mentors Preview Grid (matching Job Updates strip) */}
      <section className="admin-card" aria-labelledby="org-updates-heading">
        <div className="admin-card__header admin-card__header--wrap">
          <div>
            <h2 id="org-updates-heading" style={{ margin: 0 }}>
              Workplace Mentors Roster
            </h2>
            <p className="muted" style={{ margin: "0.2rem 0 0", fontSize: "0.84rem" }}>
              Supervisors registered under {organization?.name ?? "your company"}
            </p>
          </div>
          <div className="actions-cell">
            {isVerified && (
              <button type="button" className="btn btn--primary btn--sm" onClick={onOpenAddMentor}>
                + Add Mentor
              </button>
            )}
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => onNavigate("mentors")}
            >
              View All <ChevronRightIcon />
            </button>
          </div>
        </div>

        {mentorsSummary.length === 0 ? (
          <EmptyState
            title={isVerified ? "No Workplace Mentors Yet" : "Mentors Locked Until Verification"}
            description={
              isVerified
                ? "Click '+ Add Mentor' to register your first team mentor and receive an onboarding activation code."
                : "Your organization is currently pending Super Admin verification. Once verified, you can add mentors here."
            }
            action={
              isVerified ? (
                <button type="button" className="btn btn--primary btn--sm" onClick={onOpenAddMentor}>
                  + Add Workplace Mentor
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => onNavigate("profile")}
                >
                  Open Company Profile
                </button>
              )
            }
          />
        ) : (
          <div className="org-mentor-cards-grid">
            {mentorsSummary.slice(0, 4).map((mentor) => (
              <article key={mentor.id} className="org-mentor-mini-card">
                <div className="org-mentor-mini-card__top">
                  <div className="pending-approval-item__avatar" aria-hidden="true">
                    {getInitials(mentor.full_name)}
                  </div>
                  <StatusBadge
                    variant={getUserStatusBadgeVariant(mentor.user_status)}
                    label={formatUserStatusLabel(mentor.user_status)}
                  />
                </div>
                <strong style={{ marginTop: "0.65rem", display: "block" }}>{mentor.full_name}</strong>
                <span className="muted" style={{ fontSize: "0.82rem", display: "block" }}>
                  {mentor.job_title ?? "Workplace Mentor"}
                </span>
                <span className="muted" style={{ fontSize: "0.78rem", display: "block", marginTop: "0.2rem" }}>
                  {mentor.email}
                </span>
                <div className="org-mentor-mini-card__actions">
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => onNavigate("mentors")}
                  >
                    Manage
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
