import { useEffect, useState, type FormEvent } from "react";
import type { OneTimeCodeNotice } from "../../../components/ui/CodeCopyBanner";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
} from "../../../components/ui/StateDisplay";
import { getApiErrorMessage } from "../../../services/apiClient";
import {
  formatUserStatusLabel,
  getUserStatusBadgeVariant,
  type MentorPublic,
  type OrganizationPublic,
  type UserStatus,
} from "../../../types/api";
import { organizationApi } from "../api/organizationApi";

interface OrgMentorsSectionProps {
  organization: OrganizationPublic | null;
  mentors: MentorPublic[];
  totalMentors: number;
  loading: boolean;
  error: string | null;
  search: string;
  statusFilter: UserStatus | "";
  createFormOpen: boolean;
  onCreateFormOpenChange: (open: boolean) => void;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: UserStatus | "") => void;
  onGoToProfile: () => void;
  onRetry: () => void;
  onMutated: () => void;
  onCodeIssued: (notice: OneTimeCodeNotice) => void;
}

/**
 * Full Workplace Mentor onboarding, editing, code issuance, and lifecycle management panel.
 * Creating, editing, code issuance, and status transitions require VERIFIED organization status (BR-02).
 */
export function OrgMentorsSection({
  organization,
  mentors,
  totalMentors,
  loading,
  error,
  search,
  statusFilter,
  createFormOpen,
  onCreateFormOpenChange,
  onSearchChange,
  onStatusFilterChange,
  onGoToProfile,
  onRetry,
  onMutated,
  onCodeIssued,
}: OrgMentorsSectionProps) {
  const isVerified = organization?.status === "VERIFIED";

  const [newFullName, setNewFullName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newJobTitle, setNewJobTitle] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [creatingMentor, setCreatingMentor] = useState(false);

  const [editingMentor, setEditingMentor] = useState<MentorPublic | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editJobTitle, setEditJobTitle] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [pendingStatusMentor, setPendingStatusMentor] = useState<{
    mentor: MentorPublic;
    deactivate: boolean;
  } | null>(null);
  const [statusReason, setStatusReason] = useState("");
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!createFormOpen) {
      setActionError(null);
    }
  }, [createFormOpen]);

  async function handleCreateMentor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError(null);
    setActionFeedback(null);

    if (newFullName.trim().length < 2) {
      setActionError("Mentor full name must contain at least 2 characters.");
      return;
    }

    setCreatingMentor(true);
    try {
      const created = await organizationApi.createMentor({
        full_name: newFullName.trim(),
        email: newEmail.trim(),
        job_title: newJobTitle.trim() ? newJobTitle.trim() : null,
        phone: newPhone.trim() ? newPhone.trim() : null,
      });
      onCodeIssued({
        email: created.mentor.email,
        purpose: "ACTIVATION",
        code: created.activation_code,
        expiresAt: created.expires_at,
      });
      setNewFullName("");
      setNewEmail("");
      setNewJobTitle("");
      setNewPhone("");
      onCreateFormOpenChange(false);
      setActionFeedback(`Added workplace mentor ${created.mentor.full_name} (${created.mentor.email}).`);
      onMutated();
    } catch (err) {
      setActionError(getApiErrorMessage(err, "Failed to add workplace mentor."));
    } finally {
      setCreatingMentor(false);
    }
  }

  async function handleSaveMentorEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingMentor) {
      return;
    }
    setActionError(null);
    setActionFeedback(null);
    setSavingEdit(true);
    try {
      const updated = await organizationApi.updateMentor(editingMentor.id, {
        full_name: editFullName.trim(),
        job_title: editJobTitle.trim() ? editJobTitle.trim() : null,
        phone: editPhone.trim() ? editPhone.trim() : null,
      });
      setEditingMentor(null);
      setActionFeedback(`Updated profile details for ${updated.full_name}.`);
      onMutated();
    } catch (err) {
      setActionError(getApiErrorMessage(err, "Failed to update mentor details."));
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleIssueCode(mentor: MentorPublic, purpose: "ACTIVATION" | "RESET") {
    setActionError(null);
    setActionFeedback(null);
    setSubmittingId(mentor.id);
    try {
      const res =
        purpose === "ACTIVATION"
          ? await organizationApi.regenerateActivationCode(mentor.id)
          : await organizationApi.issueResetCode(mentor.id);
      onCodeIssued({
        email: mentor.email,
        purpose: res.purpose,
        code: res.code,
        expiresAt: res.expires_at,
      });
      setActionFeedback(
        purpose === "ACTIVATION"
          ? `Regenerated activation code for ${mentor.email}.`
          : `Issued password reset code for ${mentor.email}.`
      );
      onMutated();
    } catch (err) {
      setActionError(getApiErrorMessage(err, "Failed to generate one-time code."));
    } finally {
      setSubmittingId(null);
    }
  }

  async function handleConfirmStatusChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingStatusMentor) {
      return;
    }
    const cleanedReason = statusReason.trim();
    if (cleanedReason.length < 3) {
      setActionError("Please enter a reason of at least 3 characters.");
      return;
    }

    setActionError(null);
    setActionFeedback(null);
    setSubmittingId(pendingStatusMentor.mentor.id);
    try {
      if (pendingStatusMentor.deactivate) {
        await organizationApi.deactivateMentor(pendingStatusMentor.mentor.id, cleanedReason);
      } else {
        await organizationApi.reactivateMentor(pendingStatusMentor.mentor.id, cleanedReason);
      }
      setActionFeedback(
        `${pendingStatusMentor.mentor.full_name} has been ${
          pendingStatusMentor.deactivate ? "deactivated" : "reactivated"
        }.`
      );
      setPendingStatusMentor(null);
      setStatusReason("");
      onMutated();
    } catch (err) {
      setActionError(getApiErrorMessage(err, "Failed to update mentor status."));
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <section className="admin-card" aria-labelledby="org-mentors-heading">
      <div className="admin-card__header admin-card__header--wrap">
        <div>
          <h2 id="org-mentors-heading" style={{ margin: 0 }}>
            Workplace Mentors ({totalMentors})
          </h2>
          <p className="muted" style={{ margin: "0.25rem 0 0" }}>
            Register and manage workplace mentors who supervise interns in your teams (FR-ORG-02).
          </p>
        </div>
        {isVerified ? (
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => onCreateFormOpenChange(!createFormOpen)}
          >
            {createFormOpen ? "Close Mentor Form" : "+ Add Workplace Mentor"}
          </button>
        ) : (
          <button type="button" className="btn btn--secondary btn--sm" onClick={onGoToProfile}>
            Review Company Profile
          </button>
        )}
      </div>

      {!isVerified && (
        <div className="portal-banner portal-banner--warning" style={{ marginBottom: "1rem" }}>
          <strong>Verification Required (BR-02)</strong>
          <span>
            Adding, editing, or managing workplace mentors unlocks automatically once your organization is
            verified by a Super Admin.
          </span>
        </div>
      )}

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

      {isVerified && createFormOpen && (
        <form className="admin-inline-panel" onSubmit={handleCreateMentor}>
          <h3 style={{ marginTop: 0, marginBottom: "0.75rem" }}>Register Workplace Mentor</h3>
          <div className="org-mentor-form-grid">
            <label className="field-group">
              <span>Full Name</span>
              <input
                type="text"
                required
                minLength={2}
                placeholder="e.g. Hana Girma"
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
              />
            </label>
            <label className="field-group">
              <span>Email Address</span>
              <input
                type="email"
                required
                placeholder="mentor@company.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </label>
            <label className="field-group">
              <span>Job Title (optional)</span>
              <input
                type="text"
                placeholder="Senior Engineer"
                value={newJobTitle}
                onChange={(e) => setNewJobTitle(e.target.value)}
              />
            </label>
            <label className="field-group">
              <span>Phone (optional)</span>
              <input
                type="text"
                placeholder="+2519..."
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
              />
            </label>
          </div>
          <div className="actions-cell" style={{ marginTop: "0.9rem" }}>
            <button type="submit" className="btn btn--primary btn--sm" disabled={creatingMentor}>
              {creatingMentor ? "Creating..." : "Add Mentor & Issue Activation Code"}
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={creatingMentor}
              onClick={() => onCreateFormOpenChange(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {editingMentor && (
        <form className="admin-inline-panel" onSubmit={handleSaveMentorEdit}>
          <h3 style={{ marginTop: 0, marginBottom: "0.75rem" }}>
            Edit Mentor: {editingMentor.email}
          </h3>
          <div className="admin-form-grid">
            <label className="field-group">
              <span>Full Name</span>
              <input
                type="text"
                required
                minLength={2}
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
              />
            </label>
            <label className="field-group">
              <span>Job Title</span>
              <input
                type="text"
                value={editJobTitle}
                onChange={(e) => setEditJobTitle(e.target.value)}
              />
            </label>
            <label className="field-group">
              <span>Phone</span>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
              />
            </label>
          </div>
          <div className="actions-cell" style={{ marginTop: "0.9rem" }}>
            <button type="submit" className="btn btn--primary btn--sm" disabled={savingEdit}>
              {savingEdit ? "Saving..." : "Save Changes"}
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={savingEdit}
              onClick={() => setEditingMentor(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {pendingStatusMentor && (
        <form className="portal-banner portal-banner--warning admin-confirm-form" onSubmit={handleConfirmStatusChange}>
          <div style={{ width: "100%" }}>
            <strong>
              Confirm {pendingStatusMentor.deactivate ? "deactivation" : "reactivation"} for{" "}
              {pendingStatusMentor.mentor.full_name}
            </strong>
            <div className="admin-confirm-form__row">
              <input
                type="text"
                required
                minLength={3}
                maxLength={500}
                placeholder="Enter reason (min 3 characters)..."
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                aria-label="Mentor status change reason"
              />
              <button
                type="submit"
                className={`btn btn--sm ${pendingStatusMentor.deactivate ? "btn--danger" : "btn--primary"}`}
                disabled={submittingId === pendingStatusMentor.mentor.id}
              >
                {submittingId === pendingStatusMentor.mentor.id ? "Updating..." : "Confirm"}
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => {
                  setPendingStatusMentor(null);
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
          placeholder="Search mentor name, email, or job title..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label="Search workplace mentors"
        />
        <select
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value as UserStatus | "")}
          aria-label="Filter mentors by status"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PENDING_ACTIVATION">Pending Activation</option>
          <option value="DEACTIVATED">Deactivated</option>
        </select>
        <span className="muted admin-result-count">
          {mentors.length} shown of {totalMentors}
        </span>
      </div>

      {loading ? (
        <LoadingState message="Loading workplace mentors..." />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : mentors.length === 0 ? (
        <EmptyState
          title="No Workplace Mentors Yet"
          description={
            isVerified
              ? "Click '+ Add Workplace Mentor' above to onboard supervisors and generate activation codes."
              : "Mentor accounts can be added once your organization completes platform verification."
          }
        />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mentor</th>
                <th>Job Title</th>
                <th>Phone</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {mentors.map((mentor) => {
                const isBusy = submittingId === mentor.id;
                return (
                  <tr key={mentor.id}>
                    <td>
                      <div className="admin-person-cell">
                        <strong>{mentor.full_name}</strong>
                        <span className="muted">{mentor.email}</span>
                      </div>
                    </td>
                    <td>{mentor.job_title ?? "—"}</td>
                    <td>{mentor.phone ?? "—"}</td>
                    <td>
                      <StatusBadge
                        variant={getUserStatusBadgeVariant(mentor.user_status)}
                        label={formatUserStatusLabel(mentor.user_status)}
                      />
                    </td>
                    <td>
                      {isVerified ? (
                        <div className="actions-cell">
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            disabled={isBusy}
                            onClick={() => {
                              setEditingMentor(mentor);
                              setEditFullName(mentor.full_name);
                              setEditJobTitle(mentor.job_title ?? "");
                              setEditPhone(mentor.phone ?? "");
                            }}
                          >
                            Edit
                          </button>
                          {mentor.user_status === "PENDING_ACTIVATION" && (
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              disabled={isBusy}
                              onClick={() => void handleIssueCode(mentor, "ACTIVATION")}
                            >
                              Regenerate Code
                            </button>
                          )}
                          {mentor.user_status === "ACTIVE" && (
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              disabled={isBusy}
                              onClick={() => void handleIssueCode(mentor, "RESET")}
                            >
                              Reset Code
                            </button>
                          )}
                          {mentor.user_status !== "DEACTIVATED" ? (
                            <button
                              type="button"
                              className="btn btn--danger btn--sm"
                              disabled={isBusy}
                              onClick={() => {
                                setPendingStatusMentor({ mentor, deactivate: true });
                                setStatusReason("");
                              }}
                            >
                              Deactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              disabled={isBusy}
                              onClick={() => {
                                setPendingStatusMentor({ mentor, deactivate: false });
                                setStatusReason("");
                              }}
                            >
                              Reactivate
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="muted">Locked until verified</span>
                      )}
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
