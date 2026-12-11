import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CodeCopyBanner, type OneTimeCodeNotice } from "../../../components/ui/CodeCopyBanner";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
} from "../../../components/ui/StateDisplay";
import type {
  AdminOverviewResponse,
  AdminStatusAction,
  UserPublic,
  UserStatus,
} from "../../../types/api";
import { formatRoleLabel, formatUserStatusLabel } from "../../../types/api";
import { useAuth } from "../../auth/context/AuthContext";
import { adminApi } from "../api/adminApi";
import { InstitutionVerificationQueue } from "../components/InstitutionVerificationQueue";

interface PendingStatusChange {
  user: UserPublic;
  action: AdminStatusAction;
}

type AdminPortalTab = "verification" | "administrators";

function getStatusVariant(status: UserStatus): "success" | "warning" | "error" {
  switch (status) {
    case "ACTIVE":
      return "success";
    case "PENDING_ACTIVATION":
    case "SUSPENDED":
      return "warning";
    case "DEACTIVATED":
      return "error";
  }
}

export function AdminPortalPage() {
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.role === "SUPER_ADMIN";

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [admins, setAdmins] = useState<UserPublic[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<UserStatus | "">("");
  const [searchQuery, setSearchQuery] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"PLATFORM_ADMIN" | "SUPER_ADMIN">("PLATFORM_ADMIN");
  const [creating, setCreating] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminPortalTab>("verification");
  const [issuedCode, setIssuedCode] = useState<OneTimeCodeNotice | null>(null);

  const [pendingStatus, setPendingStatus] = useState<PendingStatusChange | null>(null);
  const [statusReason, setStatusReason] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const overviewData = await adminApi.getOverview(signal);
        setOverview(overviewData);
        if (overviewData.can_manage_administrators) {
          const listData = await adminApi.listAdmins(
            {
              status: statusFilter || undefined,
              search: searchQuery || undefined,
              pageSize: 50,
            },
            signal
          );
          setAdmins(listData.items);
          setTotal(listData.total);
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setErrorMessage(err instanceof Error ? err.message : "Failed to load portal data.");
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [statusFilter, searchQuery]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  async function handleCreateAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setCreating(true);
    try {
      const created = await adminApi.createAdmin({ email, full_name: fullName, role });
      setIssuedCode({
        email: created.user.email,
        purpose: "ACTIVATION",
        code: created.activation_code,
        expiresAt: created.expires_at,
      });
      setFullName("");
      setEmail("");
      setRole("PLATFORM_ADMIN");
      await loadData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to register administrator.");
    } finally {
      setCreating(false);
    }
  }

  async function handleRegenerate(target: UserPublic) {
    setErrorMessage(null);
    try {
      const res = await adminApi.regenerateActivationCode(target.id);
      setIssuedCode({
        email: target.email,
        purpose: "ACTIVATION",
        code: res.code,
        expiresAt: res.expires_at,
      });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to regenerate code.");
    }
  }

  async function handleIssueReset(target: UserPublic) {
    setErrorMessage(null);
    try {
      const res = await adminApi.issueResetCode(target.id);
      setIssuedCode({
        email: target.email,
        purpose: "RESET",
        code: res.code,
        expiresAt: res.expires_at,
      });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to issue reset code.");
    }
  }

  async function handleConfirmStatusChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingStatus) {
      return;
    }
    setErrorMessage(null);
    setUpdatingStatus(true);
    try {
      await adminApi.updateAdminStatus(pendingStatus.user.id, {
        action: pendingStatus.action,
        reason: statusReason,
      });
      setPendingStatus(null);
      setStatusReason("");
      await loadData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to update account status.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  if (loading && !overview) {
    return <LoadingState message="Loading administration portal..." />;
  }

  return (
    <>
      <section className="card" aria-labelledby="admin-overview-heading">
        <h2 id="admin-overview-heading" style={{ marginTop: 0 }}>
          {isSuperAdmin ? "Super Admin Portal" : "Platform Administrator Portal"}
        </h2>
        {overview && (
          <p className="muted" style={{ marginBottom: 0 }}>
            {overview.note}
          </p>
        )}
      </section>

      {errorMessage && <ErrorState message={errorMessage} onRetry={() => void loadData()} />}

      {issuedCode && <CodeCopyBanner notice={issuedCode} onDismiss={() => setIssuedCode(null)} />}

      {isSuperAdmin && (
        <>
          <div className="portal-tabs" role="tablist" aria-label="Super Admin views">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "verification"}
              className={`portal-tab ${activeTab === "verification" ? "is-active" : ""}`}
              onClick={() => setActiveTab("verification")}
            >
              Institution Verification Queue
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "administrators"}
              className={`portal-tab ${activeTab === "administrators" ? "is-active" : ""}`}
              onClick={() => setActiveTab("administrators")}
            >
              Administrator Accounts ({total})
            </button>
          </div>

          {activeTab === "verification" ? (
            <InstitutionVerificationQueue />
          ) : (
            <>
              <section className="card" aria-labelledby="register-admin-heading">
            <h3 id="register-admin-heading" style={{ marginTop: 0 }}>
              Register Administrator Account
            </h3>
            <form className="form-row" onSubmit={handleCreateAdmin}>
              <div className="field">
                <label htmlFor="admin-full-name">Full Name</label>
                <input
                  id="admin-full-name"
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="admin-email">E-mail</label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="admin-role">Role</label>
                <select
                  id="admin-role"
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as "PLATFORM_ADMIN" | "SUPER_ADMIN")
                  }
                >
                  <option value="PLATFORM_ADMIN">Platform Admin</option>
                  <option value="SUPER_ADMIN">Super Admin</option>
                </select>
              </div>
              <button className="btn btn--primary" type="submit" disabled={creating}>
                {creating ? "Creating..." : "Create Administrator"}
              </button>
            </form>
          </section>

          {pendingStatus && (
            <section className="card" aria-labelledby="status-change-heading">
              <h3 id="status-change-heading" style={{ marginTop: 0 }}>
                Confirm{" "}
                {pendingStatus.action === "REACTIVATE"
                  ? "Reactivate"
                  : pendingStatus.action === "SUSPEND"
                    ? "Suspend"
                    : "Deactivate"}{" "}
                for {pendingStatus.user.email}
              </h3>
              <form className="form-grid" onSubmit={handleConfirmStatusChange}>
                <div className="field">
                  <label htmlFor="status-reason">Reason (required)</label>
                  <input
                    id="status-reason"
                    type="text"
                    required
                    minLength={3}
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                  />
                </div>
                <div className="actions-cell">
                  <button
                    className={
                      pendingStatus.action === "REACTIVATE" ? "btn btn--primary" : "btn btn--danger"
                    }
                    type="submit"
                    disabled={updatingStatus}
                  >
                    {updatingStatus
                      ? "Updating..."
                      : `Confirm ${
                          pendingStatus.action === "REACTIVATE"
                            ? "Reactivate"
                            : pendingStatus.action === "SUSPEND"
                              ? "Suspend"
                              : "Deactivate"
                        }`}
                  </button>
                  <button
                    className="btn btn--secondary"
                    type="button"
                    onClick={() => {
                      setPendingStatus(null);
                      setStatusReason("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="card" aria-labelledby="admin-list-heading">
            <div
              className="form-row"
              style={{ justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}
            >
              <h3 id="admin-list-heading" style={{ margin: 0 }}>
                Administrator Accounts ({total})
              </h3>
              <div className="form-row">
                <input
                  aria-label="Search administrators"
                  placeholder="Search name or email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ padding: "0.45rem 0.65rem", borderRadius: "0.375rem", border: "1px solid #cbd5e1" }}
                />
                <select
                  aria-label="Filter by account status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as UserStatus | "")}
                  style={{ padding: "0.45rem 0.65rem", borderRadius: "0.375rem", border: "1px solid #cbd5e1" }}
                >
                  <option value="">All Statuses</option>
                  <option value="PENDING_ACTIVATION">Pending Activation</option>
                  <option value="ACTIVE">Active</option>
                  <option value="SUSPENDED">Suspended</option>
                  <option value="DEACTIVATED">Deactivated</option>
                </select>
              </div>
            </div>

            {admins.length === 0 ? (
              <EmptyState
                title="No administrator accounts found"
                description="Adjust your search filter or register a new administrator account above."
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name &amp; E-mail</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Last Status Reason</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {admins.map((admin) => (
                      <tr key={admin.id}>
                        <td>
                          <strong>{admin.full_name}</strong>
                          <div className="muted">{admin.email}</div>
                        </td>
                        <td>{formatRoleLabel(admin.role)}</td>
                        <td>
                          <StatusBadge
                            variant={getStatusVariant(admin.status)}
                            label={formatUserStatusLabel(admin.status)}
                          />
                        </td>
                        <td>
                          <div>{admin.status_reason ?? "—"}</div>
                          {admin.status_changed_at && (
                            <div className="muted">
                              {new Date(admin.status_changed_at).toLocaleString()}
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="actions-cell">
                            {admin.status === "PENDING_ACTIVATION" && (
                              <button
                                type="button"
                                className="btn btn--secondary btn--sm"
                                onClick={() => void handleRegenerate(admin)}
                              >
                                Regenerate Code
                              </button>
                            )}
                            {admin.status === "ACTIVE" && (
                              <button
                                type="button"
                                className="btn btn--secondary btn--sm"
                                onClick={() => void handleIssueReset(admin)}
                              >
                                Issue Reset Code
                              </button>
                            )}
                            {(admin.status === "ACTIVE" ||
                              admin.status === "PENDING_ACTIVATION") && (
                              <button
                                type="button"
                                className="btn btn--secondary btn--sm"
                                onClick={() => {
                                  setPendingStatus({ user: admin, action: "SUSPEND" });
                                  setStatusReason("");
                                }}
                              >
                                Suspend
                              </button>
                            )}
                            {admin.status !== "DEACTIVATED" && (
                              <button
                                type="button"
                                className="btn btn--danger btn--sm"
                                onClick={() => {
                                  setPendingStatus({ user: admin, action: "DEACTIVATE" });
                                  setStatusReason("");
                                }}
                              >
                                Deactivate
                              </button>
                            )}
                            {(admin.status === "DEACTIVATED" || admin.status === "SUSPENDED") && (
                              <button
                                type="button"
                                className="btn btn--primary btn--sm"
                                onClick={() => {
                                  setPendingStatus({ user: admin, action: "REACTIVATE" });
                                  setStatusReason("");
                                }}
                              >
                                Reactivate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
            </>
          )}
        </>
      )}
    </>
  );
}
