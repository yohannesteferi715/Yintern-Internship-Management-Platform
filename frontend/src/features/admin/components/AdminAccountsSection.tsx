import { useEffect, useState, type FormEvent } from "react";
import type { OneTimeCodeNotice } from "../../../components/ui/CodeCopyBanner";
import { EmptyState, ErrorState, LoadingState, StatusBadge } from "../../../components/ui/StateDisplay";
import { ApiClientError } from "../../../services/apiClient";
import {
  formatRoleLabel,
  formatUserStatusLabel,
  getUserStatusBadgeVariant,
  type AdminStatusAction,
  type UserPublic,
  type UserStatus,
} from "../../../types/api";
import { adminApi } from "../api/adminApi";

interface AdminAccountsSectionProps {
  currentUserId: string | null;
  canManageAdministrators: boolean;
  admins: UserPublic[];
  total: number;
  loading: boolean;
  error: string | null;
  search: string;
  statusFilter: UserStatus | "";
  createFormOpen: boolean;
  onCreateFormOpenChange: (open: boolean) => void;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: UserStatus | "") => void;
  onRetry: () => void;
  onMutated: () => void;
  onCodeIssued: (notice: OneTimeCodeNotice) => void;
}

interface PendingStatusChange {
  user: UserPublic;
  action: AdminStatusAction;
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

function formatDateTime(value: string | null): string {
  if (!value) {
    return "Never";
  }
  return new Date(value).toLocaleString();
}

/**
 * Administrator account registration, filtering, lifecycle transitions, and code issuance panel.
 * Available strictly to SUPER_ADMIN accounts per FR-ADM-01..06 and OI-02.
 */
export function AdminAccountsSection({
  currentUserId,
  canManageAdministrators,
  admins,
  total,
  loading,
  error,
  search,
  statusFilter,
  createFormOpen,
  onCreateFormOpenChange,
  onSearchChange,
  onStatusFilterChange,
  onRetry,
  onMutated,
  onCodeIssued,
}: AdminAccountsSectionProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"PLATFORM_ADMIN" | "SUPER_ADMIN">("PLATFORM_ADMIN");
  const [creating, setCreating] = useState(false);

  const [pendingStatusChange, setPendingStatusChange] = useState<PendingStatusChange | null>(null);
  const [statusReason, setStatusReason] = useState("");
  const [submittingActionId, setSubmittingActionId] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!createFormOpen) {
      setActionError(null);
    }
  }, [createFormOpen]);

  if (!canManageAdministrators) {
    return (
      <section className="admin-card">
        <EmptyState
          title="Restricted to Super Administrators"
          description="Platform Administrators operate in read-only overview mode (OI-02) and cannot create or modify administrator accounts."
        />
      </section>
    );
  }

  async function handleCreateAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError(null);
    setActionFeedback(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    if (trimmedName.length < 2) {
      setActionError("Full name must contain at least 2 characters.");
      return;
    }
    if (!trimmedEmail) {
      setActionError("Email address is required.");
      return;
    }

    setCreating(true);
    try {
      const response = await adminApi.createAdmin({
        full_name: trimmedName,
        email: trimmedEmail,
        role,
      });
      setFullName("");
      setEmail("");
      setRole("PLATFORM_ADMIN");
      onCreateFormOpenChange(false);
      onCodeIssued({
        email: response.user.email,
        purpose: "ACTIVATION",
        code: response.activation_code,
        expiresAt: response.expires_at,
      });
      setActionFeedback(`Administrator account created for ${response.user.email}.`);
      onMutated();
    } catch (err) {
      setActionError(getErrorMessage(err, "Unable to create administrator account."));
    } finally {
      setCreating(false);
    }
  }

  async function handleRegenerateActivation(user: UserPublic) {
    setActionError(null);
    setActionFeedback(null);
    setSubmittingActionId(user.id);
    try {
      const response = await adminApi.regenerateActivationCode(user.id);
      onCodeIssued({
        email: user.email,
        purpose: response.purpose,
        code: response.code,
        expiresAt: response.expires_at,
      });
      setActionFeedback(`Generated a fresh one-time activation code for ${user.email}.`);
      onMutated();
    } catch (err) {
      setActionError(getErrorMessage(err, "Unable to regenerate activation code."));
    } finally {
      setSubmittingActionId(null);
    }
  }

  async function handleIssueReset(user: UserPublic) {
    setActionError(null);
    setActionFeedback(null);
    setSubmittingActionId(user.id);
    try {
      const response = await adminApi.issueResetCode(user.id);
      onCodeIssued({
        email: user.email,
        purpose: response.purpose,
        code: response.code,
        expiresAt: response.expires_at,
      });
      setActionFeedback(`Issued a one-time password reset code for ${user.email}.`);
      onMutated();
    } catch (err) {
      setActionError(getErrorMessage(err, "Unable to issue password reset code."));
    } finally {
      setSubmittingActionId(null);
    }
  }

  async function handleConfirmStatusChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingStatusChange) {
      return;
    }

    const cleanedReason = statusReason.trim();
    if (cleanedReason.length < 3) {
      setActionError("Please enter a reason of at least 3 characters for this status change.");
      return;
    }

    setActionError(null);
    setActionFeedback(null);
    setSubmittingActionId(pendingStatusChange.user.id);
    try {
      const updated = await adminApi.updateAdminStatus(pendingStatusChange.user.id, {
        action: pendingStatusChange.action,
        reason: cleanedReason,
      });
      setActionFeedback(
        `${updated.full_name} (${updated.email}) is now ${formatUserStatusLabel(updated.status)}.`
      );
      setPendingStatusChange(null);
      setStatusReason("");
      onMutated();
    } catch (err) {
      setActionError(getErrorMessage(err, "Unable to update administrator status."));
    } finally {
      setSubmittingActionId(null);
    }
  }

  function openStatusPrompt(user: UserPublic, action: AdminStatusAction) {
    setActionError(null);
    setActionFeedback(null);
    setPendingStatusChange({ user, action });
    setStatusReason("");
  }

  return (
    <section className="admin-card" aria-labelledby="admin-accounts-heading">
      <div className="admin-card__header">
        <div>
          <h2 id="admin-accounts-heading" style={{ margin: 0 }}>
            Administrator Accounts
          </h2>
          <p className="muted" style={{ margin: "0.25rem 0 0" }}>
            Register Super Admin or Platform Admin accounts, issue one-time codes, and manage lifecycle status.
          </p>
        </div>
        <button
          type="button"
          className="btn btn--primary btn--sm"
          onClick={() => onCreateFormOpenChange(!createFormOpen)}
        >
          {createFormOpen ? "Close Registration Form" : "+ Register Administrator"}
        </button>
      </div>

      {actionError && (
        <div className="portal-banner portal-banner--error" style={{ marginBottom: "1rem" }} role="alert">
          <strong>Action Failed</strong>
          <span>{actionError}</span>
        </div>
      )}

      {actionFeedback && (
        <div className="portal-banner portal-banner--info" style={{ marginBottom: "1rem" }} role="status">
          <strong>Updated</strong>
          <span>{actionFeedback}</span>
        </div>
      )}

      {createFormOpen && (
        <form className="admin-inline-panel" onSubmit={handleCreateAdmin}>
          <h3 style={{ marginTop: 0, marginBottom: "0.75rem" }}>Register New Administrator</h3>
          <div className="admin-form-grid">
            <label className="field-group">
              <span>Full Name</span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Hanna Mekonnen"
                minLength={2}
                maxLength={255}
                required
              />
            </label>
            <label className="field-group">
              <span>Email Address</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@yintern.edu"
                required
              />
            </label>
            <label className="field-group">
              <span>Role</span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as "PLATFORM_ADMIN" | "SUPER_ADMIN")}
              >
                <option value="PLATFORM_ADMIN">Platform Admin (Read-Only Overview)</option>
                <option value="SUPER_ADMIN">Super Admin (Full Governance)</option>
              </select>
            </label>
          </div>
          <div className="actions-cell" style={{ marginTop: "0.9rem" }}>
            <button type="submit" className="btn btn--primary btn--sm" disabled={creating}>
              {creating ? "Creating..." : "Create & Generate Activation Code"}
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={creating}
              onClick={() => onCreateFormOpenChange(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {pendingStatusChange && (
        <form className="portal-banner portal-banner--warning admin-confirm-form" onSubmit={handleConfirmStatusChange}>
          <div style={{ width: "100%" }}>
            <strong>
              Confirm {pendingStatusChange.action.toLowerCase()} for {pendingStatusChange.user.full_name} (
              {pendingStatusChange.user.email})
            </strong>
            <div className="admin-confirm-form__row">
              <input
                type="text"
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="Enter mandatory audit reason (min 3 characters)..."
                minLength={3}
                maxLength={500}
                required
                aria-label="Status change reason"
              />
              <button
                type="submit"
                className="btn btn--primary btn--sm"
                disabled={submittingActionId === pendingStatusChange.user.id}
              >
                {submittingActionId === pendingStatusChange.user.id ? "Applying..." : "Confirm"}
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => {
                  setPendingStatusChange(null);
                  setStatusReason("");
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="admin-filter-bar">
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search administrator by name or email..."
          aria-label="Search administrators"
        />
        <select
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value as UserStatus | "")}
          aria-label="Filter administrators by status"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PENDING_ACTIVATION">Pending Activation</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="DEACTIVATED">Deactivated</option>
        </select>
        <span className="muted admin-result-count">
          {admins.length} shown of {total}
        </span>
      </div>

      {loading ? (
        <LoadingState message="Loading administrator accounts..." />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : admins.length === 0 ? (
        <EmptyState
          title="No Administrator Accounts Match"
          description="Adjust your search term or status filter, or register a new administrator."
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
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {admins.map((admin) => {
                const isSelf = currentUserId === admin.id;
                const isBusy = submittingActionId === admin.id;
                return (
                  <tr key={admin.id}>
                    <td>
                      <div className="admin-person-cell">
                        <strong>{admin.full_name}</strong>
                        <span className="muted">{admin.email}</span>
                        {admin.status_reason && (
                          <span className="muted" style={{ fontSize: "0.78rem" }}>
                            Reason: {admin.status_reason}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>{formatRoleLabel(admin.role)}</td>
                    <td>
                      <StatusBadge
                        variant={getUserStatusBadgeVariant(admin.status)}
                        label={formatUserStatusLabel(admin.status)}
                      />
                    </td>
                    <td>{formatDateTime(admin.last_login_at)}</td>
                    <td>
                      <div className="actions-cell">
                        {admin.status === "PENDING_ACTIVATION" && (
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            disabled={isBusy}
                            onClick={() => handleRegenerateActivation(admin)}
                          >
                            Regenerate Code
                          </button>
                        )}
                        {admin.status === "ACTIVE" && (
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            disabled={isBusy}
                            onClick={() => handleIssueReset(admin)}
                          >
                            Reset Code
                          </button>
                        )}
                        {admin.status === "ACTIVE" && (
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            disabled={isBusy || isSelf}
                            title={isSelf ? "You cannot suspend your own active account." : undefined}
                            onClick={() => openStatusPrompt(admin, "SUSPEND")}
                          >
                            Suspend
                          </button>
                        )}
                        {(admin.status === "ACTIVE" ||
                          admin.status === "PENDING_ACTIVATION" ||
                          admin.status === "SUSPENDED") && (
                          <button
                            type="button"
                            className="btn btn--danger btn--sm"
                            disabled={isBusy || isSelf}
                            title={isSelf ? "You cannot deactivate your own active account." : undefined}
                            onClick={() => openStatusPrompt(admin, "DEACTIVATE")}
                          >
                            Deactivate
                          </button>
                        )}
                        {(admin.status === "SUSPENDED" || admin.status === "DEACTIVATED") && (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            disabled={isBusy}
                            onClick={() => openStatusPrompt(admin, "REACTIVATE")}
                          >
                            Reactivate
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
