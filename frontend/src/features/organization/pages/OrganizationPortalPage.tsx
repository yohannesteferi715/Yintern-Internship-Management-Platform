import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import logoMark from "../../../assets/Yintren Graduation Mark.png";
import { CodeCopyBanner, type OneTimeCodeNotice } from "../../../components/ui/CodeCopyBanner";
import {
  PlannedV0ModulePanel,
  type FutureV0ModuleSpec,
} from "../../../components/ui/PlannedV0ModulePanel";
import {
  ActivityIcon,
  BellIcon,
  BriefcaseIcon,
  BuildingIcon,
  ClipboardCheckIcon,
  DashboardIcon,
  FileTextIcon,
  LogOutIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PlusIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "../../../components/ui/PortalIcons";
import { StatusBadge } from "../../../components/ui/StateDisplay";
import { PLATFORM_MOTTO, PLATFORM_NAME } from "../../../constants/branding";
import { getApiErrorMessage } from "../../../services/apiClient";
import {
  formatRoleLabel,
  formatUserStatusLabel,
  getUserStatusBadgeVariant,
  type MentorPublic,
  type OrganizationPublic,
  type UserStatus,
} from "../../../types/api";
import { useAuth } from "../../auth/context/AuthContext";
import {
  getInstitutionStatusMeta,
  InstitutionProfileSection,
  type InstitutionProfileUpdateInput,
} from "../../institutions/components/InstitutionProfileSection";
import { organizationApi } from "../api/organizationApi";
import { OrgDashboardView, type OrgSectionKey } from "../components/OrgDashboardView";
import { OrgMentorsSection } from "../components/OrgMentorsSection";

const ORG_SIDEBAR_STORAGE_KEY = "yintern_org_sidebar_collapsed";

function readInitialCollapsed(): boolean {
  try {
    return window.localStorage.getItem(ORG_SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getInitials(value: string | undefined, fallback = "OR"): string {
  if (!value) {
    return fallback;
  }
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return fallback;
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

const ORG_ADMIN_V0_MODULES: Record<
  Exclude<OrgSectionKey, "dashboard" | "profile" | "mentors">,
  FutureV0ModuleSpec
> = {
  opportunities: {
    title: "Internship Opportunities",
    stageLabel: "Stage 06 (V0)",
    srsRefs: "FR-ORG-03..06, Section 9 CRUD (org)",
    summary:
      "Create, publish, close, and archive internship listings (title, requirements, positions, duration, physical/remote location, deadline, and required text documents).",
    plannedActions: [
      { label: "+ Create Opportunity Draft", description: "Draft a new V0 internship opportunity" },
      { label: "Publish Listing", description: "Make a draft opportunity discoverable to students" },
      { label: "Close / Archive", description: "Stop accepting new applications" },
    ],
  },
  applicants: {
    title: "All Applicants & Selection",
    stageLabel: "Stages 07–08 (V0)",
    srsRefs: "FR-ORG-07, FR-APP-01..08, BR-07",
    summary:
      "Review applicant profiles and participation type per opportunity, update review state (UNDER_REVIEW, SHORTLISTED, ACCEPTED, REJECTED), and select independently.",
    plannedActions: [
      { label: "Shortlist Selected", description: "Move reviewed applicants to SHORTLISTED" },
      { label: "Accept Applicant", description: "Accept candidate (positions guard FR-APP-07)" },
      { label: "Reject Applicant", description: "Record rejection decision" },
    ],
  },
  placements: {
    title: "Internship Placements",
    stageLabel: "Stage 09 (V0)",
    srsRefs: "FR-PLC-01..05, BR-15",
    summary:
      "Confirm ACCEPTED applications into structured internship placements, assign a Workplace Mentor, set WEEKLY or MONTHLY assessment frequency, and track active status.",
    plannedActions: [
      { label: "Create Placement", description: "Confirm accepted candidate into a placement" },
      { label: "Assign / Change Mentor", description: "Assign an active organization mentor" },
      { label: "Cancel Placement", description: "Cancel with mandatory audit reason" },
    ],
  },
  assessments: {
    title: "Workplace Assessments (Read-Only)",
    stageLabel: "Stage 10 (V0)",
    srsRefs: "FR-ASM-09, Section 9 R (org)",
    summary:
      "Read-only organization administrator oversight over weekly or monthly evaluations and revision histories submitted by your assigned workplace mentors.",
    plannedActions: [
      { label: "Inspect Submitted Evaluations", description: "Read finalized mentor assessments" },
      { label: "View Revision History", description: "Inspect mentor correction history" },
    ],
  },
  notifications: {
    title: "Organization Notifications",
    stageLabel: "Stage 12 (V0)",
    srsRefs: "FR-NOT-01..02, Section 9 R (own)",
    summary:
      "In-app alerts covering institution verification decisions, newly received applications, and placement milestones.",
    plannedActions: [
      { label: "View Unread Notifications", description: "Inspect unread in-app notification feed" },
      { label: "Mark All Read", description: "Acknowledge unread alerts" },
    ],
  },
};

const MENTOR_V0_MODULES: Record<
  Exclude<OrgSectionKey, "dashboard" | "profile" | "mentors" | "applicants">,
  FutureV0ModuleSpec
> = {
  opportunities: {
    title: "Organization Opportunities (Read-Only)",
    stageLabel: "Stage 06 (V0)",
    srsRefs: "Section 9 R (Mentor)",
    summary:
      "Read-only visibility into active internship opportunities published by your organization.",
    plannedActions: [
      { label: "Filter Published Listings", description: "Browse organization opportunities" },
    ],
  },
  placements: {
    title: "Assigned Intern Placements",
    stageLabel: "Stage 09 (V0)",
    srsRefs: "FR-PLC-02..04, Section 9 R (ment)",
    summary:
      "View interns specifically assigned to you, placement start/end dates, and required assessment cadence (WEEKLY or MONTHLY).",
    plannedActions: [
      { label: "Filter Active Interns", description: "Show currently assigned active interns" },
      { label: "View Placement Schedule", description: "Check weekly/monthly assessment due periods" },
    ],
  },
  assessments: {
    title: "Periodic Workplace Assessments",
    stageLabel: "Stage 10 (V0)",
    srsRefs: "FR-ASM-01..08, BR-08, Section 9 CRU (ment)",
    summary:
      "Create and submit weekly or monthly evaluations across the 7 criteria (technical skills, communication, teamwork, problem solving, attendance, task completion, behavior) and record revisions.",
    plannedActions: [
      { label: "+ New Draft Assessment", description: "Score 1-5 criteria & draft feedback" },
      { label: "Submit Final Evaluation", description: "Publish evaluation to student & supervisor" },
      { label: "Add Assessment Revision", description: "Record correction with mandatory reason" },
    ],
  },
  notifications: {
    title: "Mentor Notifications",
    stageLabel: "Stage 12 (V0)",
    srsRefs: "FR-NOT-01..02, Section 9 R (own)",
    summary:
      "In-app alerts when you are assigned to a new student placement or receive schedule updates.",
    plannedActions: [
      { label: "Mark All Read", description: "Acknowledge unread mentor alerts" },
    ],
  },
};

/**
 * Organization & Workplace Mentor portal redesigned in a 2-column collapsible SaaS shell
 * matching the JobHuntly layout reference in the platform faded-blue palette.
 */
export function OrganizationPortalPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const isOrgAdmin = user?.role === "ORGANIZATION_ADMIN";

  const [activeSection, setActiveSection] = useState<OrgSectionKey>("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readInitialCollapsed);

  const [organization, setOrganization] = useState<OrganizationPublic | null>(null);
  const [mentorsSummary, setMentorsSummary] = useState<MentorPublic[]>([]);
  const [mentorsSummaryTotal, setMentorsSummaryTotal] = useState(0);
  const [myMentorProfile, setMyMentorProfile] = useState<MentorPublic | null>(null);

  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [mentorsTableItems, setMentorsTableItems] = useState<MentorPublic[]>([]);
  const [mentorsTableTotal, setMentorsTableTotal] = useState(0);
  const [mentorsTableLoading, setMentorsTableLoading] = useState(false);
  const [mentorsTableError, setMentorsTableError] = useState<string | null>(null);
  const [mentorSearch, setMentorSearch] = useState("");
  const [mentorStatusFilter, setMentorStatusFilter] = useState<UserStatus | "">("");
  const [createMentorOpen, setCreateMentorOpen] = useState(false);

  const [issuedCode, setIssuedCode] = useState<OneTimeCodeNotice | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const loadSummary = useCallback(
    async (signal?: AbortSignal) => {
      setSummaryLoading(true);
      setSummaryError(null);
      try {
        if (!isOrgAdmin) {
          const profile = await organizationApi.getMyMentorProfile(signal);
          if (!signal?.aborted) {
            setMyMentorProfile(profile);
          }
          return;
        }

        const [orgData, mentorList] = await Promise.all([
          organizationApi.getMe(signal),
          organizationApi.listMentors({ pageSize: 100 }, signal),
        ]);
        if (!signal?.aborted) {
          setOrganization(orgData);
          setMentorsSummary(mentorList.items);
          setMentorsSummaryTotal(mentorList.total);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setSummaryError(getApiErrorMessage(err, "Failed to load organization workspace."));
      } finally {
        if (!signal?.aborted) {
          setSummaryLoading(false);
        }
      }
    },
    [isOrgAdmin]
  );

  const loadFilteredMentors = useCallback(
    async (signal?: AbortSignal) => {
      if (!isOrgAdmin) {
        return;
      }
      setMentorsTableLoading(true);
      setMentorsTableError(null);
      try {
        const result = await organizationApi.listMentors(
          {
            search: mentorSearch.trim() || undefined,
            status: mentorStatusFilter || undefined,
            pageSize: 100,
          },
          signal
        );
        if (!signal?.aborted) {
          setMentorsTableItems(result.items);
          setMentorsTableTotal(result.total);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setMentorsTableError(getApiErrorMessage(err, "Failed to load workplace mentors."));
      } finally {
        if (!signal?.aborted) {
          setMentorsTableLoading(false);
        }
      }
    },
    [isOrgAdmin, mentorSearch, mentorStatusFilter]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadSummary(controller.signal);
    return () => controller.abort();
  }, [loadSummary, refreshTick]);

  useEffect(() => {
    if (!isOrgAdmin) {
      return;
    }
    const controller = new AbortController();
    void loadFilteredMentors(controller.signal);
    return () => controller.abort();
  }, [isOrgAdmin, loadFilteredMentors, refreshTick]);

  useEffect(() => {
    if (!sidebarOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSidebarOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sidebarOpen]);

  function triggerRefresh() {
    setRefreshTick((prev) => prev + 1);
  }

  function toggleSidebarCollapsed() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(ORG_SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write errors in restricted contexts.
      }
      return next;
    });
  }

  function handleSelectSection(section: OrgSectionKey) {
    setActiveSection(section);
    setSidebarOpen(false);
    if (section === "dashboard") {
      triggerRefresh();
    }
  }

  function handleSignOut() {
    signOut();
    navigate("/login");
  }

  async function handleSaveProfile(payload: InstitutionProfileUpdateInput) {
    const updated = await organizationApi.updateMe(payload);
    setOrganization(updated);
  }

  async function handleResubmitProfile(payload: InstitutionProfileUpdateInput) {
    const updated = await organizationApi.resubmitMe(payload);
    setOrganization(updated);
  }

  const isVerified = organization?.status === "VERIFIED";
  const orgStatusMeta = organization ? getInstitutionStatusMeta(organization.status) : null;

  const verificationWarning =
    isOrgAdmin && organization && !isVerified
      ? `Your organization (${organization.name}) is currently ${orgStatusMeta?.label ?? organization.status}. Super Admin verification must be completed before publishing opportunities or accepting applicants (BR-02).`
      : null;

  return (
    <div className="admin-layout">
      <header className="admin-mobile-bar">
        <button
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={() => setSidebarOpen((open) => !open)}
          aria-expanded={sidebarOpen}
          aria-label="Toggle organization navigation menu"
        >
          {sidebarOpen ? "Close" : "Menu"}
        </button>
        <div className="admin-mobile-bar__brand">
          <div className="app-header__logo-badge">
            <img src={logoMark} alt={`${PLATFORM_NAME} logo`} className="app-header__logo-img" />
          </div>
          <span className="admin-mobile-bar__title">
            {isOrgAdmin ? "Company Portal" : "Mentor Portal"}
          </span>
        </div>
        <span className="admin-user-chip__avatar" aria-hidden="true">
          {getInitials(user?.full_name)}
        </span>
      </header>

      {sidebarOpen && (
        <div
          className="admin-sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`admin-sidebar ${sidebarOpen ? "admin-sidebar--open" : ""} ${
          sidebarCollapsed ? "admin-sidebar--collapsed" : ""
        }`}
        aria-label="Organization navigation"
      >
        <div className="admin-sidebar__brand">
          <div className="admin-sidebar__brand-row">
            <button
              type="button"
              className="admin-sidebar__logo-btn"
              onClick={() => handleSelectSection("dashboard")}
              title={`${PLATFORM_NAME} — Go to Dashboard`}
            >
              <span className="admin-sidebar__monogram" aria-hidden={!sidebarCollapsed}>
                YP
              </span>
              <div className="app-header__logo-badge admin-sidebar__logo-full">
                <img src={logoMark} alt={`${PLATFORM_NAME} logo`} className="app-header__logo-img" />
              </div>
            </button>
            <button
              type="button"
              className="admin-sidebar__collapse-btn"
              onClick={toggleSidebarCollapsed}
              aria-expanded={!sidebarCollapsed}
              aria-label={sidebarCollapsed ? "Expand navigation drawer" : "Collapse navigation drawer"}
              title={sidebarCollapsed ? "Expand drawer" : "Collapse drawer"}
            >
              {sidebarCollapsed ? <PanelLeftOpenIcon /> : <PanelLeftCloseIcon />}
            </button>
            <button
              type="button"
              className="admin-sidebar__mobile-close"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation drawer"
              title="Close menu"
            >
              <PanelLeftCloseIcon />
            </button>
          </div>
          <span className="app-header__motto admin-sidebar__motto">{PLATFORM_MOTTO}</span>
        </div>

        <nav className="admin-sidebar__nav">
          <span className="admin-sidebar__section-label">Workspace</span>
          <button
            type="button"
            className={`admin-nav-item ${activeSection === "dashboard" ? "admin-nav-item--active" : ""}`}
            onClick={() => handleSelectSection("dashboard")}
            title="Dashboard"
          >
            <DashboardIcon className="admin-nav-item__icon" />
            <span className="admin-nav-item__label">Dashboard</span>
          </button>

          <button
            type="button"
            className={`admin-nav-item ${activeSection === "profile" ? "admin-nav-item--active" : ""}`}
            onClick={() => handleSelectSection("profile")}
            title={isOrgAdmin ? "Company Profile" : "My Mentor Profile"}
          >
            <BuildingIcon className="admin-nav-item__icon" />
            <span className="admin-nav-item__label">
              {isOrgAdmin ? "Company Profile" : "My Profile"}
            </span>
          </button>

          {isOrgAdmin && (
            <button
              type="button"
              className={`admin-nav-item ${activeSection === "mentors" ? "admin-nav-item--active" : ""}`}
              onClick={() => handleSelectSection("mentors")}
              title={`Workplace Mentors (${mentorsSummaryTotal})`}
            >
              <UsersIcon className="admin-nav-item__icon" />
              <span className="admin-nav-item__label">Workplace Mentors</span>
              {mentorsSummaryTotal > 0 && (
                <span className="admin-nav-badge">{mentorsSummaryTotal}</span>
              )}
            </button>
          )}

          <span className="admin-sidebar__section-label" style={{ marginTop: "0.75rem" }}>
            V0 Planned Modules
          </span>

          <button
            type="button"
            className={`admin-nav-item ${activeSection === "opportunities" ? "admin-nav-item--active" : ""}`}
            onClick={() => handleSelectSection("opportunities")}
            title="Opportunities (Stage 06)"
          >
            <BriefcaseIcon className="admin-nav-item__icon" />
            <span className="admin-nav-item__label">Opportunities</span>
            <span className="admin-nav-stage-pill">S06</span>
          </button>

          {isOrgAdmin && (
            <button
              type="button"
              className={`admin-nav-item ${activeSection === "applicants" ? "admin-nav-item--active" : ""}`}
              onClick={() => handleSelectSection("applicants")}
              title="All Applicants (Stages 07–08)"
            >
              <FileTextIcon className="admin-nav-item__icon" />
              <span className="admin-nav-item__label">All Applicants</span>
              <span className="admin-nav-stage-pill">S08</span>
            </button>
          )}

          <button
            type="button"
            className={`admin-nav-item ${activeSection === "placements" ? "admin-nav-item--active" : ""}`}
            onClick={() => handleSelectSection("placements")}
            title="Placements (Stage 09)"
          >
            <ClipboardCheckIcon className="admin-nav-item__icon" />
            <span className="admin-nav-item__label">
              {isOrgAdmin ? "Placements" : "Assigned Interns"}
            </span>
            <span className="admin-nav-stage-pill">S09</span>
          </button>

          <button
            type="button"
            className={`admin-nav-item ${activeSection === "assessments" ? "admin-nav-item--active" : ""}`}
            onClick={() => handleSelectSection("assessments")}
            title="Assessments (Stage 10)"
          >
            <ShieldCheckIcon className="admin-nav-item__icon" />
            <span className="admin-nav-item__label">Assessments</span>
            <span className="admin-nav-stage-pill">S10</span>
          </button>

          <button
            type="button"
            className={`admin-nav-item ${activeSection === "notifications" ? "admin-nav-item--active" : ""}`}
            onClick={() => handleSelectSection("notifications")}
            title="Notifications (Stage 12)"
          >
            <BellIcon className="admin-nav-item__icon" />
            <span className="admin-nav-item__label">Notifications</span>
            <span className="admin-nav-stage-pill">S12</span>
          </button>
        </nav>

        <div className="admin-sidebar__footer">
          <div
            className="admin-user-chip"
            title={`${user?.full_name ?? "User"} (${user?.email ?? ""})`}
          >
            <div className="admin-user-chip__avatar" aria-hidden="true">
              {getInitials(user?.full_name)}
            </div>
            <div className="admin-user-chip__meta">
              <strong>{user?.full_name ?? "Organization User"}</strong>
              <span>{user?.email ?? ""}</span>
              {user && <span className="admin-role-pill">{formatRoleLabel(user.role)}</span>}
            </div>
          </div>
          <div className="admin-sidebar__footer-actions">
            <Link to="/status" className="btn btn--secondary btn--sm" title="System Status">
              <ActivityIcon />
              <span className="admin-footer-action-label">Status</span>
            </Link>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={handleSignOut}
              title="Sign Out"
            >
              <LogOutIcon />
              <span className="admin-footer-action-label">Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      <main className="admin-workspace">
        <div className="admin-topbar">
          <div className="admin-topbar__left">
            <button
              type="button"
              className="btn btn--secondary btn--sm admin-topbar__drawer-toggle"
              onClick={toggleSidebarCollapsed}
              aria-expanded={!sidebarCollapsed}
              aria-label={sidebarCollapsed ? "Expand navigation drawer" : "Collapse navigation drawer"}
              title={sidebarCollapsed ? "Expand drawer" : "Collapse drawer"}
            >
              {sidebarCollapsed ? <PanelLeftOpenIcon /> : <PanelLeftCloseIcon />}
            </button>

            <div className="org-top-company-chip">
              <div className="org-top-company-chip__emblem" aria-hidden="true">
                {getInitials(organization?.name ?? myMentorProfile?.full_name ?? user?.full_name, "CO")}
              </div>
              <div>
                <span className="admin-topbar__eyebrow">
                  {isOrgAdmin ? "Company" : "Workplace Mentor"}
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                  <strong className="admin-topbar__section-name">
                    {isOrgAdmin
                      ? (organization?.name ?? "Organization Workspace")
                      : (myMentorProfile?.full_name ?? user?.full_name ?? "Mentor")}
                  </strong>
                  {isOrgAdmin && orgStatusMeta && (
                    <StatusBadge variant={orgStatusMeta.variant} label={orgStatusMeta.label} />
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="actions-cell">
            <button
              type="button"
              className="org-icon-bell-btn"
              onClick={() => handleSelectSection("notifications")}
              title="Notifications (Stage 12)"
              aria-label="Open Notifications"
            >
              <BellIcon />
            </button>

            {isOrgAdmin && (
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => handleSelectSection("opportunities")}
                title={
                  isVerified
                    ? "Post a new internship opportunity (Stage 06)"
                    : "Requires Super Admin verification (BR-02) · Stage 06"
                }
              >
                <PlusIcon /> Post Opportunity
              </button>
            )}

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={triggerRefresh}
              disabled={summaryLoading}
            >
              {summaryLoading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        {issuedCode && (
          <div style={{ marginBottom: "1rem" }}>
            <CodeCopyBanner notice={issuedCode} onDismiss={() => setIssuedCode(null)} />
          </div>
        )}

        {activeSection === "dashboard" && (
          <OrgDashboardView
            user={user}
            isOrgAdmin={isOrgAdmin}
            organization={organization}
            mentorsSummary={mentorsSummary}
            mentorsTotal={mentorsSummaryTotal}
            myMentorProfile={myMentorProfile}
            loading={summaryLoading}
            error={summaryError}
            onNavigate={handleSelectSection}
            onOpenAddMentor={() => {
              setCreateMentorOpen(true);
              handleSelectSection("mentors");
            }}
            onRetry={triggerRefresh}
          />
        )}

        {activeSection === "profile" &&
          (isOrgAdmin && organization ? (
            <InstitutionProfileSection
              kind="organization"
              institution={organization}
              onSaveProfile={handleSaveProfile}
              onResubmit={handleResubmitProfile}
            />
          ) : (
            <section className="admin-card">
              <div className="admin-card__header">
                <div>
                  <h2 style={{ margin: 0 }}>My Mentor Profile</h2>
                  <p className="muted" style={{ margin: "0.2rem 0 0" }}>
                    Read-only mentor identity details (GET /organization/mentors/me).
                  </p>
                </div>
                {myMentorProfile && (
                  <StatusBadge
                    variant={getUserStatusBadgeVariant(myMentorProfile.user_status)}
                    label={formatUserStatusLabel(myMentorProfile.user_status)}
                  />
                )}
              </div>
              {myMentorProfile && (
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
              )}
            </section>
          ))}

        {activeSection === "mentors" && isOrgAdmin && (
          <OrgMentorsSection
            organization={organization}
            mentors={mentorsTableItems}
            totalMentors={mentorsTableTotal}
            loading={mentorsTableLoading}
            error={mentorsTableError}
            search={mentorSearch}
            statusFilter={mentorStatusFilter}
            createFormOpen={createMentorOpen}
            onCreateFormOpenChange={setCreateMentorOpen}
            onSearchChange={setMentorSearch}
            onStatusFilterChange={setMentorStatusFilter}
            onGoToProfile={() => handleSelectSection("profile")}
            onRetry={() => void loadFilteredMentors()}
            onMutated={triggerRefresh}
            onCodeIssued={(notice) => setIssuedCode(notice)}
          />
        )}

        {activeSection !== "dashboard" &&
          activeSection !== "profile" &&
          activeSection !== "mentors" && (
            <PlannedV0ModulePanel
              spec={
                isOrgAdmin
                  ? ORG_ADMIN_V0_MODULES[activeSection]
                  : activeSection === "applicants"
                  ? MENTOR_V0_MODULES.assessments
                  : MENTOR_V0_MODULES[activeSection]
              }
              prerequisiteNotice={verificationWarning}
              onBackToDashboard={() => handleSelectSection("dashboard")}
            />
          )}
      </main>
    </div>
  );
}
