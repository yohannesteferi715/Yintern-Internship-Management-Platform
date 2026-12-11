import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import logoMark from "../../../assets/Yintren Graduation Mark.png";
import { CodeCopyBanner, type OneTimeCodeNotice } from "../../../components/ui/CodeCopyBanner";
import { PLATFORM_MOTTO, PLATFORM_NAME } from "../../../constants/branding";
import { ApiClientError } from "../../../services/apiClient";
import {
  formatRoleLabel,
  type AdminOverviewResponse,
  type InstitutionVerificationItem,
  type UserPublic,
  type UserStatus,
} from "../../../types/api";
import { useAuth } from "../../auth/context/AuthContext";
import { institutionApi } from "../../institutions/api/institutionApi";
import { adminApi } from "../api/adminApi";
import { AdminAccountsSection } from "../components/AdminAccountsSection";
import { AdminDashboardView, type AdminSectionKey } from "../components/AdminDashboardView";
import { AdminFutureModulePanel, type FutureV0ModuleSpec } from "../components/AdminFutureModulePanel";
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
  ShieldCheckIcon,
  UsersIcon,
} from "../components/AdminIcons";
import { InstitutionVerificationQueue } from "../components/InstitutionVerificationQueue";

const FUTURE_V0_MODULES: Record<
  Exclude<AdminSectionKey, "dashboard" | "verification" | "administrators">,
  FutureV0ModuleSpec
> = {
  opportunities: {
    title: "Internship Opportunities Oversight",
    stageLabel: "Stage 06 (V0)",
    srsRefs: "FR-OPP-01..07, Section 9 Read Matrix",
    summary:
      "Read-only Super Admin visibility across published internship listings created by verified host organizations.",
    plannedActions: [
      { label: "Filter by Verification State", description: "Filter opportunities once Stage 06 ships" },
      { label: "Inspect Listing Details", description: "Open organization opportunity specifications" },
    ],
  },
  applications: {
    title: "Student Applications Oversight",
    stageLabel: "Stages 07–08 (V0)",
    srsRefs: "FR-APP-01..08, Section 9 Read Matrix",
    summary:
      "Platform-wide read visibility into student internship applications, institutional review outcomes, and host offer statuses.",
    plannedActions: [
      { label: "Browse Submitted Applications", description: "Inspect student application records" },
      { label: "Inspect Decision Timeline", description: "Review university & organization approvals" },
    ],
  },
  placements: {
    title: "Active Placements Oversight",
    stageLabel: "Stage 09 (V0)",
    srsRefs: "FR-PLC-01..07, Section 9 Read Matrix",
    summary:
      "Read-only monitoring of active internship placements linking verified students, host mentors, and university supervisors.",
    plannedActions: [
      { label: "View Active Placements", description: "Inspect ongoing V0 internship placements" },
      { label: "Filter by Cohort / Batch", description: "Filter active placements by cohort" },
    ],
  },
  assessments: {
    title: "Evaluations & Assessments Oversight",
    stageLabel: "Stage 10 (V0)",
    srsRefs: "FR-ASM-01..06, Section 9 Read Matrix",
    summary:
      "Read-only governance view over mentor/supervisor internship evaluations and revision requests.",
    plannedActions: [
      { label: "Inspect Submitted Evaluations", description: "Read finalized placement evaluations" },
      { label: "Review Revision Requests", description: "Inspect flagged assessment revisions" },
    ],
  },
  notifications: {
    title: "In-App Notifications",
    stageLabel: "Stage 12 (V0)",
    srsRefs: "FR-NTF-01..04, Section 9 R (own)",
    summary:
      "Personal inbox notifications for your administrator account regarding verification submissions and system milestones.",
    plannedActions: [
      { label: "View Unread Notifications", description: "Read own notification stream" },
      { label: "Mark All Read", description: "Acknowledge unread administrator notifications" },
    ],
  },
};

function getInitials(fullName: string | undefined): string {
  if (!fullName) {
    return "AD";
  }
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "AD";
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

const SIDEBAR_COLLAPSED_STORAGE_KEY = "yintern_admin_sidebar_collapsed";

function readInitialSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

/**
 * Super Admin & Platform Admin governance portal.
 * Implements the 2-column sidebar SaaS dashboard shell in the platform faded-blue palette,
 * strictly enforcing OI-02 read-only mode for PLATFORM_ADMIN and V0 backend boundaries.
 */
export function AdminPortalPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const [activeSection, setActiveSection] = useState<AdminSectionKey>("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readInitialSidebarCollapsed);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [adminsSummary, setAdminsSummary] = useState<UserPublic[]>([]);
  const [adminsSummaryTotal, setAdminsSummaryTotal] = useState(0);
  const [adminsSummaryLoading, setAdminsSummaryLoading] = useState(false);
  const [adminsSummaryError, setAdminsSummaryError] = useState<string | null>(null);

  const [institutionsSummary, setInstitutionsSummary] = useState<InstitutionVerificationItem[]>([]);
  const [institutionsSummaryTotal, setInstitutionsSummaryTotal] = useState(0);
  const [institutionsSummaryLoading, setInstitutionsSummaryLoading] = useState(false);
  const [institutionsSummaryError, setInstitutionsSummaryError] = useState<string | null>(null);

  const [adminTableItems, setAdminTableItems] = useState<UserPublic[]>([]);
  const [adminTableTotal, setAdminTableTotal] = useState(0);
  const [adminTableLoading, setAdminTableLoading] = useState(false);
  const [adminTableError, setAdminTableError] = useState<string | null>(null);
  const [adminSearch, setAdminSearch] = useState("");
  const [adminStatusFilter, setAdminStatusFilter] = useState<UserStatus | "">("");
  const [createFormOpen, setCreateFormOpen] = useState(false);

  const [oneTimeCode, setOneTimeCode] = useState<OneTimeCodeNotice | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const canManageAdministrators = Boolean(overview?.can_manage_administrators);

  const loadOverviewAndSummary = useCallback(async (signal?: AbortSignal) => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const overviewData = await adminApi.getOverview(signal);
      if (signal?.aborted) {
        return;
      }
      setOverview(overviewData);

      if (!overviewData.can_manage_administrators) {
        setAdminsSummary([]);
        setAdminsSummaryTotal(0);
        setInstitutionsSummary([]);
        setInstitutionsSummaryTotal(0);
        return;
      }

      setAdminsSummaryLoading(true);
      setAdminsSummaryError(null);
      setInstitutionsSummaryLoading(true);
      setInstitutionsSummaryError(null);

      const [adminsResult, institutionsResult] = await Promise.allSettled([
        adminApi.listAdmins({ pageSize: 100 }, signal),
        institutionApi.listVerificationQueue({ pageSize: 100 }, signal),
      ]);

      if (signal?.aborted) {
        return;
      }

      if (adminsResult.status === "fulfilled") {
        setAdminsSummary(adminsResult.value.items);
        setAdminsSummaryTotal(adminsResult.value.total);
      } else {
        setAdminsSummaryError(
          getErrorMessage(adminsResult.reason, "Failed to load administrator statistics.")
        );
      }

      if (institutionsResult.status === "fulfilled") {
        setInstitutionsSummary(institutionsResult.value.items);
        setInstitutionsSummaryTotal(institutionsResult.value.total);
      } else {
        setInstitutionsSummaryError(
          getErrorMessage(institutionsResult.reason, "Failed to load institution statistics.")
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setOverviewError(getErrorMessage(err, "Unable to load admin overview."));
    } finally {
      if (!signal?.aborted) {
        setOverviewLoading(false);
        setAdminsSummaryLoading(false);
        setInstitutionsSummaryLoading(false);
      }
    }
  }, []);

  const loadFilteredAdmins = useCallback(
    async (signal?: AbortSignal) => {
      if (!canManageAdministrators) {
        return;
      }
      setAdminTableLoading(true);
      setAdminTableError(null);
      try {
        const result = await adminApi.listAdmins(
          {
            search: adminSearch.trim() || undefined,
            status: adminStatusFilter || undefined,
            pageSize: 100,
          },
          signal
        );
        if (!signal?.aborted) {
          setAdminTableItems(result.items);
          setAdminTableTotal(result.total);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setAdminTableError(getErrorMessage(err, "Failed to load administrator accounts."));
      } finally {
        if (!signal?.aborted) {
          setAdminTableLoading(false);
        }
      }
    },
    [adminSearch, adminStatusFilter, canManageAdministrators]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadOverviewAndSummary(controller.signal);
    return () => controller.abort();
  }, [loadOverviewAndSummary, refreshTick]);

  useEffect(() => {
    if (!canManageAdministrators) {
      return;
    }
    const controller = new AbortController();
    void loadFilteredAdmins(controller.signal);
    return () => controller.abort();
  }, [canManageAdministrators, loadFilteredAdmins, refreshTick]);

  const pendingInstitutionsCount = institutionsSummary.filter(
    (item) => item.status === "PENDING_VERIFICATION"
  ).length;

  function triggerFullRefresh() {
    setRefreshTick((current) => current + 1);
  }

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

  function toggleSidebarCollapsed() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write errors in restricted browser environments.
      }
      return next;
    });
  }

  function handleSelectSection(section: AdminSectionKey) {
    setActiveSection(section);
    setSidebarOpen(false);
    if (section === "dashboard" && canManageAdministrators) {
      triggerFullRefresh();
    }
  }

  function handleSignOut() {
    signOut();
    navigate("/admin/login");
  }

  const sectionLabels: Record<AdminSectionKey, string> = {
    dashboard: "Governance Dashboard",
    verification: "Institution Verification Queue",
    administrators: "Administrator Accounts",
    opportunities: "Internship Opportunities (V0 Planned)",
    applications: "Student Applications (V0 Planned)",
    placements: "Placements Oversight (V0 Planned)",
    assessments: "Assessments Oversight (V0 Planned)",
    notifications: "Administrator Notifications (V0 Planned)",
  };

  return (
    <div className="admin-layout">
      <header className="admin-mobile-bar">
        <button
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={() => setSidebarOpen((open) => !open)}
          aria-expanded={sidebarOpen}
          aria-label="Toggle navigation menu"
        >
          {sidebarOpen ? "Close" : "Menu"}
        </button>
        <div className="admin-mobile-bar__brand">
          <div className="app-header__logo-badge">
            <img src={logoMark} alt={`${PLATFORM_NAME} logo`} className="app-header__logo-img" />
          </div>
          <span className="admin-mobile-bar__title">Admin Portal</span>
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
        className={`admin-sidebar ${sidebarOpen ? "admin-sidebar--open" : ""} ${sidebarCollapsed ? "admin-sidebar--collapsed" : ""}`}
        aria-label="Super Admin navigation"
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
          <span className="admin-sidebar__section-label">Governance</span>
          <button
            type="button"
            className={`admin-nav-item ${activeSection === "dashboard" ? "admin-nav-item--active" : ""}`}
            onClick={() => handleSelectSection("dashboard")}
            title="Dashboard"
          >
            <DashboardIcon className="admin-nav-item__icon" />
            <span className="admin-nav-item__label">Dashboard</span>
          </button>

          {canManageAdministrators && (
            <>
              <button
                type="button"
                className={`admin-nav-item ${activeSection === "verification" ? "admin-nav-item--active" : ""}`}
                onClick={() => handleSelectSection("verification")}
                title={
                  pendingInstitutionsCount > 0
                    ? `Verification Queue (${pendingInstitutionsCount} pending)`
                    : "Verification Queue"
                }
              >
                <BuildingIcon className="admin-nav-item__icon" />
                <span className="admin-nav-item__label">Verification Queue</span>
                {pendingInstitutionsCount > 0 && (
                  <span className="admin-nav-badge">{pendingInstitutionsCount}</span>
                )}
              </button>

              <button
                type="button"
                className={`admin-nav-item ${activeSection === "administrators" ? "admin-nav-item--active" : ""}`}
                onClick={() => handleSelectSection("administrators")}
                title="Administrators"
              >
                <UsersIcon className="admin-nav-item__icon" />
                <span className="admin-nav-item__label">Administrators</span>
              </button>
            </>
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
          <button
            type="button"
            className={`admin-nav-item ${activeSection === "applications" ? "admin-nav-item--active" : ""}`}
            onClick={() => handleSelectSection("applications")}
            title="Applications (Stages 07–08)"
          >
            <FileTextIcon className="admin-nav-item__icon" />
            <span className="admin-nav-item__label">Applications</span>
            <span className="admin-nav-stage-pill">S07</span>
          </button>
          <button
            type="button"
            className={`admin-nav-item ${activeSection === "placements" ? "admin-nav-item--active" : ""}`}
            onClick={() => handleSelectSection("placements")}
            title="Placements (Stage 09)"
          >
            <ClipboardCheckIcon className="admin-nav-item__icon" />
            <span className="admin-nav-item__label">Placements</span>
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
            title={`${user?.full_name ?? "Administrator"} (${user?.email ?? ""})`}
          >
            <div className="admin-user-chip__avatar" aria-hidden="true">
              {getInitials(user?.full_name)}
            </div>
            <div className="admin-user-chip__meta">
              <strong>{user?.full_name ?? "Administrator"}</strong>
              <span>{user?.email ?? ""}</span>
              {user && (
                <span className="admin-role-pill">{formatRoleLabel(user.role)}</span>
              )}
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
            <div>
              <span className="admin-topbar__eyebrow">{PLATFORM_NAME} · Administration</span>
              <strong className="admin-topbar__section-name">{sectionLabels[activeSection]}</strong>
            </div>
          </div>
          <div className="actions-cell">
            {user && (
              <span className="admin-role-badge-topbar">
                {formatRoleLabel(user.role)}
                {!canManageAdministrators && !overviewLoading ? " (Read-Only)" : ""}
              </span>
            )}
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={triggerFullRefresh}
              disabled={overviewLoading}
            >
              {overviewLoading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        {oneTimeCode && (
          <div style={{ marginBottom: "1rem" }}>
            <CodeCopyBanner notice={oneTimeCode} onDismiss={() => setOneTimeCode(null)} />
          </div>
        )}

        {activeSection === "dashboard" && (
          <AdminDashboardView
            overview={overview}
            overviewLoading={overviewLoading}
            overviewError={overviewError}
            canManageAdministrators={canManageAdministrators}
            adminsSummary={adminsSummary}
            adminsTotal={adminsSummaryTotal}
            adminsLoading={adminsSummaryLoading}
            adminsError={adminsSummaryError}
            institutionsSummary={institutionsSummary}
            institutionsTotal={institutionsSummaryTotal}
            institutionsLoading={institutionsSummaryLoading}
            institutionsError={institutionsSummaryError}
            onNavigate={handleSelectSection}
            onOpenVerificationPending={() => handleSelectSection("verification")}
            onOpenCreateAdmin={() => {
              setCreateFormOpen(true);
              handleSelectSection("administrators");
            }}
            onRetryAll={triggerFullRefresh}
          />
        )}

        {activeSection === "verification" && canManageAdministrators && (
          <InstitutionVerificationQueue />
        )}

        {activeSection === "administrators" && (
          <AdminAccountsSection
            currentUserId={user?.id ?? null}
            canManageAdministrators={canManageAdministrators}
            admins={adminTableItems}
            total={adminTableTotal}
            loading={adminTableLoading}
            error={adminTableError}
            search={adminSearch}
            statusFilter={adminStatusFilter}
            createFormOpen={createFormOpen}
            onCreateFormOpenChange={setCreateFormOpen}
            onSearchChange={setAdminSearch}
            onStatusFilterChange={setAdminStatusFilter}
            onRetry={() => void loadFilteredAdmins()}
            onMutated={triggerFullRefresh}
            onCodeIssued={(notice) => setOneTimeCode(notice)}
          />
        )}

        {activeSection !== "dashboard" &&
          activeSection !== "verification" &&
          activeSection !== "administrators" && (
            <AdminFutureModulePanel
              spec={FUTURE_V0_MODULES[activeSection]}
              onBackToDashboard={() => handleSelectSection("dashboard")}
            />
          )}
      </main>
    </div>
  );
}
