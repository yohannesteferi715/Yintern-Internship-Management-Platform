import { useMemo, useState } from "react";
import { EmptyState, ErrorState, LoadingState, StatusBadge } from "../../../components/ui/StateDisplay";
import {
  formatRoleLabel,
  formatUserStatusLabel,
  getUserStatusBadgeVariant,
  type AdminOverviewResponse,
  type InstitutionStatus,
  type InstitutionVerificationItem,
  type UserPublic,
  type UserStatus,
} from "../../../types/api";
import { getInstitutionStatusMeta } from "../../institutions/components/InstitutionProfileSection";
import {
  ArrowUpRightIcon,
  BuildingIcon,
  ClipboardCheckIcon,
  ClockAlertIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "./AdminIcons";

export type AdminSectionKey =
  | "dashboard"
  | "verification"
  | "administrators"
  | "opportunities"
  | "applications"
  | "placements"
  | "assessments"
  | "notifications";

interface AdminDashboardViewProps {
  overview: AdminOverviewResponse | null;
  overviewLoading: boolean;
  overviewError: string | null;
  canManageAdministrators: boolean;
  adminsSummary: UserPublic[];
  adminsTotal: number;
  adminsLoading: boolean;
  adminsError: string | null;
  institutionsSummary: InstitutionVerificationItem[];
  institutionsTotal: number;
  institutionsLoading: boolean;
  institutionsError: string | null;
  onNavigate: (section: AdminSectionKey) => void;
  onOpenVerificationPending: () => void;
  onOpenCreateAdmin: () => void;
  onRetryAll: () => void;
}

type TableEntityMode = "institutions" | "administrators";

function formatShortDate(value: string | null): string {
  if (!value) {
    return "—";
  }
  return new Date(value).toLocaleDateString();
}

/**
 * 3-row Super Admin SaaS dashboard following the Figma visual layout:
 * Row 1: Quick Stats strip (real counts + V0 Stage 09 Placements button)
 * Row 2: Platform Statistics dual-bar chart + Pending Approvals queue preview
 * Row 3: Interactive Manage Institutions / Manage Administrators summary table
 */
export function AdminDashboardView({
  overview,
  overviewLoading,
  overviewError,
  canManageAdministrators,
  adminsSummary,
  adminsTotal,
  adminsLoading,
  adminsError,
  institutionsSummary,
  institutionsTotal,
  institutionsLoading,
  institutionsError,
  onNavigate,
  onOpenVerificationPending,
  onOpenCreateAdmin,
  onRetryAll,
}: AdminDashboardViewProps) {
  const [tableMode, setTableMode] = useState<TableEntityMode>("institutions");
  const [tableSearch, setTableSearch] = useState("");
  const [institutionStatusFilter, setInstitutionStatusFilter] = useState<InstitutionStatus | "">("");
  const [adminStatusFilter, setAdminStatusFilter] = useState<UserStatus | "">("");

  const metrics = useMemo(() => {
    const instPending = institutionsSummary.filter((item) => item.status === "PENDING_VERIFICATION");
    const instVerified = institutionsSummary.filter((item) => item.status === "VERIFIED");
    const instRejected = institutionsSummary.filter((item) => item.status === "REJECTED");
    const universities = institutionsSummary.filter((item) => item.institution_type === "UNIVERSITY");
    const organizations = institutionsSummary.filter((item) => item.institution_type === "ORGANIZATION");

    const adminPending = adminsSummary.filter((item) => item.status === "PENDING_ACTIVATION");
    const adminActive = adminsSummary.filter((item) => item.status === "ACTIVE");
    const adminSuspended = adminsSummary.filter((item) => item.status === "SUSPENDED");
    const adminDeactivated = adminsSummary.filter((item) => item.status === "DEACTIVATED");
    const superAdmins = adminsSummary.filter((item) => item.role === "SUPER_ADMIN");
    const platformAdmins = adminsSummary.filter((item) => item.role === "PLATFORM_ADMIN");

    return {
      instPending,
      instVerifiedCount: instVerified.length,
      instRejectedCount: instRejected.length,
      universitiesCount: universities.length,
      organizationsCount: organizations.length,
      adminPendingCount: adminPending.length,
      adminActiveCount: adminActive.length,
      adminSuspendedCount: adminSuspended.length,
      adminDeactivatedCount: adminDeactivated.length,
      superAdminsCount: superAdmins.length,
      platformAdminsCount: platformAdmins.length,
    };
  }, [adminsSummary, institutionsSummary]);

  const chartSeries = useMemo(
    () => [
      {
        label: "Pending",
        institutions: metrics.instPending.length,
        admins: metrics.adminPendingCount,
      },
      {
        label: "Active / Verif.",
        institutions: metrics.instVerifiedCount,
        admins: metrics.adminActiveCount,
      },
      {
        label: "Rej. / Susp.",
        institutions: metrics.instRejectedCount,
        admins: metrics.adminSuspendedCount,
      },
      {
        label: "Deactivated",
        institutions: 0,
        admins: metrics.adminDeactivatedCount,
      },
      {
        label: "Univ. / Super",
        institutions: metrics.universitiesCount,
        admins: metrics.superAdminsCount,
      },
      {
        label: "Org. / Platf.",
        institutions: metrics.organizationsCount,
        admins: metrics.platformAdminsCount,
      },
    ],
    [metrics]
  );

  const chartMax = useMemo(() => {
    const rawMax = chartSeries.reduce(
      (max, bucket) => Math.max(max, bucket.institutions, bucket.admins),
      0
    );
    return Math.max(4, Math.ceil(rawMax / 2) * 2);
  }, [chartSeries]);

  const filteredInstitutions = useMemo(() => {
    const term = tableSearch.trim().toLowerCase();
    return institutionsSummary
      .filter((item) => {
        if (institutionStatusFilter && item.status !== institutionStatusFilter) {
          return false;
        }
        if (!term) {
          return true;
        }
        return (
          item.name.toLowerCase().includes(term) ||
          item.official_email.toLowerCase().includes(term) ||
          item.city.toLowerCase().includes(term) ||
          item.country.toLowerCase().includes(term)
        );
      })
      .slice(0, 8);
  }, [institutionsSummary, institutionStatusFilter, tableSearch]);

  const filteredAdmins = useMemo(() => {
    const term = tableSearch.trim().toLowerCase();
    return adminsSummary
      .filter((item) => {
        if (adminStatusFilter && item.status !== adminStatusFilter) {
          return false;
        }
        if (!term) {
          return true;
        }
        return (
          item.full_name.toLowerCase().includes(term) ||
          item.email.toLowerCase().includes(term)
        );
      })
      .slice(0, 8);
  }, [adminsSummary, adminStatusFilter, tableSearch]);

  if (overviewLoading) {
    return <LoadingState message="Loading Super Admin governance overview..." />;
  }

  if (overviewError) {
    return <ErrorState message={overviewError} onRetry={onRetryAll} />;
  }

  if (!canManageAdministrators) {
    return (
      <div className="admin-dashboard-stack">
        <section className="quick-stats-section">
          <div className="quick-stats-intro">
            <h1 className="admin-page-title">Quick Stats</h1>
            <p className="muted" style={{ margin: 0 }}>
              Read-only Platform Admin overview (OI-02).
            </p>
          </div>
          <div className="quick-stats-grid">
            <div className="quick-stat-card quick-stat-card--featured">
              <div className="quick-stat-card__top">
                <span className="quick-stat-card__icon">
                  <ShieldCheckIcon />
                </span>
              </div>
              <strong className="quick-stat-card__value">OI-02</strong>
              <span className="quick-stat-card__label">Read-Only Role</span>
            </div>
            <button
              type="button"
              className="quick-stat-card quick-stat-card--interactive"
              onClick={() => onNavigate("placements")}
            >
              <div className="quick-stat-card__top">
                <span className="quick-stat-card__icon">
                  <ClipboardCheckIcon />
                </span>
                <span className="quick-stat-card__arrow">
                  <ArrowUpRightIcon />
                </span>
              </div>
              <strong className="quick-stat-card__value">—</strong>
              <span className="quick-stat-card__label">Placements (Stage 09)</span>
            </button>
          </div>
        </section>

        <section className="admin-card">
          <h2 style={{ marginTop: 0 }}>{overview?.message ?? "Platform Admin Overview"}</h2>
          <p style={{ color: "#334155" }}>
            {overview?.note ??
              "Institution verification and administrator account management endpoints are restricted to SUPER_ADMIN accounts."}
          </p>
          <EmptyState
            title="Read-Only Access Mode"
            description="Your Platform Admin role has read-only scope in V0. Contact a Super Admin if elevated governance permissions are required."
          />
        </section>
      </div>
    );
  }

  return (
    <div className="admin-dashboard-stack">
      {/* Row 1: Quick Stats strip */}
      <section className="quick-stats-section" aria-label="Quick Stats">
        <div className="quick-stats-intro">
          <h1 className="admin-page-title">Quick Stats</h1>
          <p className="muted" style={{ margin: 0, fontSize: "0.86rem", lineHeight: 1.45 }}>
            Live V0 platform metrics across verification &amp; governance.
          </p>
        </div>

        <div className="quick-stats-grid">
          <button
            type="button"
            className="quick-stat-card quick-stat-card--interactive"
            onClick={() => onNavigate("administrators")}
          >
            <div className="quick-stat-card__top">
              <span className="quick-stat-card__icon">
                <UsersIcon />
              </span>
            </div>
            <strong className="quick-stat-card__value">{adminsLoading ? "…" : adminsTotal}</strong>
            <span className="quick-stat-card__label">Total Admins</span>
          </button>

          <button
            type="button"
            className="quick-stat-card quick-stat-card--interactive"
            onClick={() => onNavigate("verification")}
          >
            <div className="quick-stat-card__top">
              <span className="quick-stat-card__icon">
                <BuildingIcon />
              </span>
            </div>
            <strong className="quick-stat-card__value">
              {institutionsLoading ? "…" : institutionsTotal}
            </strong>
            <span className="quick-stat-card__label">Institutions</span>
          </button>

          <button
            type="button"
            className="quick-stat-card quick-stat-card--featured quick-stat-card--interactive"
            onClick={onOpenVerificationPending}
          >
            <div className="quick-stat-card__top">
              <span className="quick-stat-card__icon">
                <ClockAlertIcon />
              </span>
              <span className="quick-stat-card__arrow" aria-hidden="true">
                <ArrowUpRightIcon />
              </span>
            </div>
            <strong className="quick-stat-card__value">
              {institutionsLoading ? "…" : metrics.instPending.length}
            </strong>
            <span className="quick-stat-card__label">Pending Reviews</span>
          </button>

          <button
            type="button"
            className="quick-stat-card quick-stat-card--interactive"
            onClick={() => onNavigate("verification")}
          >
            <div className="quick-stat-card__top">
              <span className="quick-stat-card__icon">
                <ShieldCheckIcon />
              </span>
            </div>
            <strong className="quick-stat-card__value">
              {institutionsLoading ? "…" : metrics.instVerifiedCount}
            </strong>
            <span className="quick-stat-card__label">Verified</span>
          </button>

          <button
            type="button"
            className="quick-stat-card quick-stat-card--interactive"
            onClick={() => onNavigate("administrators")}
          >
            <div className="quick-stat-card__top">
              <span className="quick-stat-card__icon">
                <UsersIcon />
              </span>
            </div>
            <strong className="quick-stat-card__value">
              {adminsLoading ? "…" : metrics.adminActiveCount}
            </strong>
            <span className="quick-stat-card__label">Active Admins</span>
          </button>

          <button
            type="button"
            className="quick-stat-card quick-stat-card--interactive quick-stat-card--future"
            onClick={() => onNavigate("placements")}
            title="Planned V0 module — Stage 09 backend not yet implemented"
          >
            <div className="quick-stat-card__top">
              <span className="quick-stat-card__icon">
                <ClipboardCheckIcon />
              </span>
              <span className="quick-stat-card__stage-tag">Stage 09</span>
            </div>
            <strong className="quick-stat-card__value">—</strong>
            <span className="quick-stat-card__label">Placements</span>
          </button>
        </div>
      </section>

      {/* Row 2: Platform Statistics Bar Chart + Pending Approvals Preview */}
      <div className="admin-row-two">
        <section className="admin-card" aria-labelledby="platform-stats-heading">
          <div className="admin-card__header">
            <div>
              <h2 id="platform-stats-heading" style={{ margin: 0 }}>
                Platform Statistics
              </h2>
              <p className="muted" style={{ margin: "0.2rem 0 0", fontSize: "0.84rem" }}>
                Live status and category distribution from registered records
              </p>
            </div>
            <div className="stats-chart-legend">
              <span className="stats-legend-item">
                <span className="stats-legend-dot stats-legend-dot--primary" />
                Institutions
              </span>
              <span className="stats-legend-item">
                <span className="stats-legend-dot stats-legend-dot--soft" />
                Admin Accounts
              </span>
            </div>
          </div>

          {institutionsLoading || adminsLoading ? (
            <LoadingState message="Calculating live platform metrics..." />
          ) : institutionsError || adminsError ? (
            <ErrorState
              message={institutionsError ?? adminsError ?? "Unable to load chart metrics."}
              onRetry={onRetryAll}
            />
          ) : (
            <div className="stats-chart-frame" role="region" aria-label="Platform statistics bar chart">
              <div className="stats-chart-y-axis" aria-hidden="true">
                <span>{chartMax}</span>
                <span>{Math.round(chartMax * 0.75)}</span>
                <span>{Math.round(chartMax * 0.5)}</span>
                <span>{Math.round(chartMax * 0.25)}</span>
                <span>0</span>
              </div>
              <div className="stats-chart-plot">
                <div className="stats-chart-gridlines" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <div className="stats-chart-groups">
                  {chartSeries.map((bucket) => {
                    const instHeight = Math.round((bucket.institutions / chartMax) * 100);
                    const adminHeight = Math.round((bucket.admins / chartMax) * 100);
                    return (
                      <div key={bucket.label} className="stats-chart-group">
                        <div className="stats-chart-bars">
                          <div className="stats-chart-bar-wrap" tabIndex={0}>
                            <span className="stats-chart-tooltip">
                              {bucket.institutions} Inst.
                            </span>
                            <div
                              className="stats-chart-bar stats-chart-bar--primary"
                              style={{ height: `${Math.max(instHeight, bucket.institutions > 0 ? 6 : 2)}%` }}
                              aria-label={`${bucket.label} institutions: ${bucket.institutions}`}
                            />
                          </div>
                          <div className="stats-chart-bar-wrap" tabIndex={0}>
                            <span className="stats-chart-tooltip">{bucket.admins} Admins</span>
                            <div
                              className="stats-chart-bar stats-chart-bar--soft"
                              style={{ height: `${Math.max(adminHeight, bucket.admins > 0 ? 6 : 2)}%` }}
                              aria-label={`${bucket.label} admins: ${bucket.admins}`}
                            />
                          </div>
                        </div>
                        <span className="stats-chart-x-label">{bucket.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="admin-card" aria-labelledby="pending-approvals-heading">
          <div className="admin-card__header">
            <div>
              <h2 id="pending-approvals-heading" style={{ margin: 0 }}>
                Pending Approvals
              </h2>
              <p className="muted" style={{ margin: "0.2rem 0 0", fontSize: "0.84rem" }}>
                Institutions awaiting verification review
              </p>
            </div>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={onOpenVerificationPending}
            >
              View Queue
            </button>
          </div>

          {institutionsLoading ? (
            <LoadingState message="Loading pending approvals..." />
          ) : institutionsError ? (
            <ErrorState message={institutionsError} onRetry={onRetryAll} />
          ) : metrics.instPending.length === 0 ? (
            <EmptyState
              title="Queue Clear"
              description="No universities or organizations are waiting for review right now."
            />
          ) : (
            <ul className="pending-approvals-list">
              {metrics.instPending.slice(0, 5).map((item) => (
                <li key={item.id} className="pending-approval-item">
                  <div className="pending-approval-item__avatar" aria-hidden="true">
                    {item.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="pending-approval-item__info">
                    <strong>{item.name}</strong>
                    <span className="muted">
                      {item.institution_type === "UNIVERSITY" ? "University" : "Organization"} ·{" "}
                      {item.city}, {item.country} · {formatShortDate(item.submitted_at)}
                    </span>
                  </div>
                  <div className="pending-approval-item__right">
                    <StatusBadge variant="warning" label="Pending" />
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={onOpenVerificationPending}
                    >
                      Review
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Row 3: Manage Institutions / Administrators Overview Table */}
      <section className="admin-card" aria-labelledby="manage-records-heading">
        <div className="admin-card__header admin-card__header--wrap">
          <div className="admin-manage-title-group">
            <h2 id="manage-records-heading" style={{ margin: 0 }}>
              {tableMode === "institutions" ? "Manage Institutions" : "Manage Administrators"}
            </h2>
            <div className="portal-tabs" role="tablist" aria-label="Switch dashboard table">
              <button
                type="button"
                role="tab"
                aria-selected={tableMode === "institutions"}
                className={`portal-tab ${tableMode === "institutions" ? "portal-tab--active" : ""}`}
                onClick={() => {
                  setTableMode("institutions");
                  setTableSearch("");
                }}
              >
                Institutions
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tableMode === "administrators"}
                className={`portal-tab ${tableMode === "administrators" ? "portal-tab--active" : ""}`}
                onClick={() => {
                  setTableMode("administrators");
                  setTableSearch("");
                }}
              >
                Administrators
              </button>
            </div>
          </div>

          <div className="admin-manage-controls">
            <input
              type="search"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder={
                tableMode === "institutions" ? "Filter institutions..." : "Filter administrators..."
              }
              aria-label="Quick filter table"
            />
            {tableMode === "institutions" ? (
              <select
                value={institutionStatusFilter}
                onChange={(e) =>
                  setInstitutionStatusFilter(e.target.value as InstitutionStatus | "")
                }
                aria-label="Filter institutions by status"
              >
                <option value="">All Statuses</option>
                <option value="PENDING_VERIFICATION">Pending Verification</option>
                <option value="VERIFIED">Verified</option>
                <option value="REJECTED">Rejected</option>
              </select>
            ) : (
              <select
                value={adminStatusFilter}
                onChange={(e) => setAdminStatusFilter(e.target.value as UserStatus | "")}
                aria-label="Filter administrators by status"
              >
                <option value="">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="PENDING_ACTIVATION">Pending Activation</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="DEACTIVATED">Deactivated</option>
              </select>
            )}
            {tableMode === "institutions" ? (
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => onNavigate("verification")}
              >
                Open Full Queue
              </button>
            ) : (
              <button type="button" className="btn btn--primary btn--sm" onClick={onOpenCreateAdmin}>
                + Register Admin
              </button>
            )}
          </div>
        </div>

        {tableMode === "institutions" ? (
          institutionsLoading ? (
            <LoadingState message="Loading institutions..." />
          ) : institutionsError ? (
            <ErrorState message={institutionsError} onRetry={onRetryAll} />
          ) : filteredInstitutions.length === 0 ? (
            <EmptyState
              title="No Institutions Match"
              description="Adjust your quick filter or open the full verification queue."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Institution</th>
                    <th>Type</th>
                    <th>Location</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInstitutions.map((item) => {
                    const statusMeta = getInstitutionStatusMeta(item.status);
                    return (
                      <tr key={item.id}>
                        <td>
                          <div className="admin-person-cell">
                            <strong>{item.name}</strong>
                            <span className="muted">{item.official_email}</span>
                            {item.duplicate_warnings.length > 0 && (
                              <span className="warning-pill">
                                Duplicate warning ({item.duplicate_warnings.length})
                              </span>
                            )}
                          </div>
                        </td>
                        <td>{item.institution_type === "UNIVERSITY" ? "University" : "Organization"}</td>
                        <td>
                          {item.city}, {item.country}
                        </td>
                        <td>
                          <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
                        </td>
                        <td>{formatShortDate(item.submitted_at)}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => onNavigate("verification")}
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : adminsLoading ? (
          <LoadingState message="Loading administrators..." />
        ) : adminsError ? (
          <ErrorState message={adminsError} onRetry={onRetryAll} />
        ) : filteredAdmins.length === 0 ? (
          <EmptyState
            title="No Administrators Match"
            description="Adjust your quick filter or manage administrator accounts directly."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Administrator</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Last Login</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredAdmins.map((admin) => (
                  <tr key={admin.id}>
                    <td>
                      <div className="admin-person-cell">
                        <strong>{admin.full_name}</strong>
                        <span className="muted">{admin.email}</span>
                      </div>
                    </td>
                    <td>{formatRoleLabel(admin.role)}</td>
                    <td>
                      <StatusBadge
                        variant={getUserStatusBadgeVariant(admin.status)}
                        label={formatUserStatusLabel(admin.status)}
                      />
                    </td>
                    <td>{formatShortDate(admin.last_login_at)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => onNavigate("administrators")}
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
