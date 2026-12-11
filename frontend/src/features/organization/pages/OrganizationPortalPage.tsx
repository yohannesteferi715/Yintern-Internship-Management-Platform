import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CodeCopyBanner, type OneTimeCodeNotice } from "../../../components/ui/CodeCopyBanner";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
} from "../../../components/ui/StateDisplay";
import type { MentorPublic, OrganizationPublic, UserStatus } from "../../../types/api";
import { formatUserStatusLabel } from "../../../types/api";
import { useAuth } from "../../auth/context/AuthContext";
import {
  InstitutionProfileSection,
  type InstitutionProfileUpdateInput,
} from "../../institutions/components/InstitutionProfileSection";
import { organizationApi } from "../api/organizationApi";

function getUserStatusMeta(status: UserStatus): {
  label: string;
  variant: "success" | "warning" | "error";
} {
  const label = formatUserStatusLabel(status);
  switch (status) {
    case "ACTIVE":
      return { label, variant: "success" };
    case "PENDING_ACTIVATION":
    case "SUSPENDED":
      return { label, variant: "warning" };
    case "DEACTIVATED":
      return { label, variant: "error" };
  }
}

export function OrganizationPortalPage() {
  const { user } = useAuth();
  const isOrgAdmin = user?.role === "ORGANIZATION_ADMIN";
  const isMentor = user?.role === "WORKPLACE_MENTOR";

  const [organization, setOrganization] = useState<OrganizationPublic | null>(null);
  const [mentors, setMentors] = useState<MentorPublic[]>([]);
  const [totalMentors, setTotalMentors] = useState(0);
  const [statusFilter, setStatusFilter] = useState<UserStatus | "">("");
  const [search, setSearch] = useState("");
  const [myMentorProfile, setMyMentorProfile] = useState<MentorPublic | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [newFullName, setNewFullName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newJobTitle, setNewJobTitle] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [creatingMentor, setCreatingMentor] = useState(false);

  const [issuedCode, setIssuedCode] = useState<OneTimeCodeNotice | null>(null);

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
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        if (isMentor) {
          const profile = await organizationApi.getMyMentorProfile(signal);
          setMyMentorProfile(profile);
          return;
        }
        if (isOrgAdmin) {
          const [orgData, mentorList] = await Promise.all([
            organizationApi.getMe(signal),
            organizationApi.listMentors(
              { status: statusFilter || undefined, search, pageSize: 50 },
              signal
            ),
          ]);
          setOrganization(orgData);
          setMentors(mentorList.items);
          setTotalMentors(mentorList.total);
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setErrorMessage(err instanceof Error ? err.message : "Failed to load organization workspace.");
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [isMentor, isOrgAdmin, statusFilter, search]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  if (loading && !organization && !myMentorProfile) {
    return <LoadingState message="Loading organization workspace..." />;
  }

  if (isMentor) {
    const statusMeta = myMentorProfile
      ? getUserStatusMeta(myMentorProfile.user_status)
      : { label: "Active", variant: "success" as const };
    return (
      <>
        {errorMessage && <ErrorState message={errorMessage} onRetry={() => void loadData()} />}
        <section className="card">
          <div className="form-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h2 style={{ margin: 0 }}>Workplace Mentor Portal</h2>
              <p className="muted" style={{ margin: "0.25rem 0 0" }}>
                Your mentor profile and upcoming placement supervision workspace.
              </p>
            </div>
            <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
          </div>
          {myMentorProfile && (
            <div style={{ marginTop: "1rem", display: "grid", gap: "0.4rem" }}>
              <div>
                <strong>Full Name:</strong> {myMentorProfile.full_name}
              </div>
              <div>
                <strong>Email:</strong> {myMentorProfile.email}
              </div>
              <div>
                <strong>Job Title:</strong> {myMentorProfile.job_title ?? "—"}
              </div>
              <div>
                <strong>Phone:</strong> {myMentorProfile.phone ?? "—"}
              </div>
            </div>
          )}
        </section>
      </>
    );
  }

  async function handleSaveProfile(payload: InstitutionProfileUpdateInput) {
    const updated = await organizationApi.updateMe(payload);
    setOrganization(updated);
  }

  async function handleResubmit(payload: InstitutionProfileUpdateInput) {
    const updated = await organizationApi.resubmitMe(payload);
    setOrganization(updated);
  }

  async function handleCreateMentor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setCreatingMentor(true);
    try {
      const created = await organizationApi.createMentor({
        full_name: newFullName,
        email: newEmail,
        job_title: newJobTitle.trim() ? newJobTitle.trim() : null,
        phone: newPhone.trim() ? newPhone.trim() : null,
      });
      setIssuedCode({
        email: created.mentor.email,
        purpose: "ACTIVATION",
        code: created.activation_code,
        expiresAt: created.expires_at,
      });
      setNewFullName("");
      setNewEmail("");
      setNewJobTitle("");
      setNewPhone("");
      await loadData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to add workplace mentor.");
    } finally {
      setCreatingMentor(false);
    }
  }

  async function handleSaveMentorEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingMentor) {
      return;
    }
    setErrorMessage(null);
    setSavingEdit(true);
    try {
      await organizationApi.updateMentor(editingMentor.id, {
        full_name: editFullName,
        job_title: editJobTitle.trim() ? editJobTitle.trim() : null,
        phone: editPhone.trim() ? editPhone.trim() : null,
      });
      setEditingMentor(null);
      await loadData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to update mentor details.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleIssueCode(mentor: MentorPublic, purpose: "ACTIVATION" | "RESET") {
    setErrorMessage(null);
    try {
      const res =
        purpose === "ACTIVATION"
          ? await organizationApi.regenerateActivationCode(mentor.id)
          : await organizationApi.issueResetCode(mentor.id);
      setIssuedCode({
        email: mentor.email,
        purpose,
        code: res.code,
        expiresAt: res.expires_at,
      });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to generate code.");
    }
  }

  async function handleConfirmStatusChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingStatusMentor) {
      return;
    }
    setErrorMessage(null);
    setUpdatingStatus(true);
    try {
      if (pendingStatusMentor.deactivate) {
        await organizationApi.deactivateMentor(pendingStatusMentor.mentor.id, statusReason);
      } else {
        await organizationApi.reactivateMentor(pendingStatusMentor.mentor.id, statusReason);
      }
      setPendingStatusMentor(null);
      setStatusReason("");
      await loadData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to update mentor status.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  const isVerified = organization?.status === "VERIFIED";

  return (
    <>
      {errorMessage && <ErrorState message={errorMessage} onRetry={() => void loadData()} />}

      {organization && (
        <InstitutionProfileSection
          kind="organization"
          institution={organization}
          onSaveProfile={handleSaveProfile}
          onResubmit={handleResubmit}
        />
      )}

      {issuedCode && <CodeCopyBanner notice={issuedCode} onDismiss={() => setIssuedCode(null)} />}

      <section className="card" aria-labelledby="mentors-heading">
        <h3 id="mentors-heading" style={{ marginTop: 0, marginBottom: "0.25rem" }}>
          Workplace Mentors ({totalMentors})
        </h3>
        <p className="muted" style={{ marginTop: 0 }}>
          Add mentors who supervise student interns in your teams and share their onboarding code.
        </p>

        {!isVerified ? (
          <div className="portal-banner portal-banner--warning">
            <strong>Verification Required</strong>
            <span>
              Adding workplace mentors unlocks automatically once your organization is verified.
            </span>
          </div>
        ) : (
          <form className="form-row" onSubmit={handleCreateMentor}>
            <div className="field">
              <label htmlFor="mentor-name">Full Name</label>
              <input
                id="mentor-name"
                type="text"
                required
                minLength={2}
                placeholder="Hana Girma"
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="mentor-email">Email</label>
              <input
                id="mentor-email"
                type="email"
                required
                placeholder="mentor@company.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="mentor-title">Job Title (optional)</label>
              <input
                id="mentor-title"
                type="text"
                placeholder="Senior Engineer"
                value={newJobTitle}
                onChange={(e) => setNewJobTitle(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="mentor-phone">Phone (optional)</label>
              <input
                id="mentor-phone"
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
              />
            </div>
            <button className="btn btn--primary" type="submit" disabled={creatingMentor}>
              {creatingMentor ? "Creating..." : "Add Mentor"}
            </button>
          </form>
        )}

        {editingMentor && (
          <form
            className="portal-banner"
            style={{ marginTop: "1rem", background: "#f8fafc" }}
            onSubmit={handleSaveMentorEdit}
          >
            <strong>Editing Mentor: {editingMentor.email}</strong>
            <div className="form-row">
              <div className="field">
                <label htmlFor="edit-mentor-name">Full Name</label>
                <input
                  id="edit-mentor-name"
                  type="text"
                  required
                  minLength={2}
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-mentor-title">Job Title</label>
                <input
                  id="edit-mentor-title"
                  type="text"
                  value={editJobTitle}
                  onChange={(e) => setEditJobTitle(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-mentor-phone">Phone</label>
                <input
                  id="edit-mentor-phone"
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                />
              </div>
              <div className="actions-cell">
                <button className="btn btn--primary btn--sm" type="submit" disabled={savingEdit}>
                  {savingEdit ? "Saving..." : "Save"}
                </button>
                <button
                  className="btn btn--secondary btn--sm"
                  type="button"
                  onClick={() => setEditingMentor(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}

        {pendingStatusMentor && (
          <form
            className="portal-banner portal-banner--warning"
            style={{ marginTop: "1rem" }}
            onSubmit={handleConfirmStatusChange}
          >
            <strong>
              {pendingStatusMentor.deactivate ? "Deactivate" : "Reactivate"} Mentor:{" "}
              {pendingStatusMentor.mentor.full_name}
            </strong>
            <div className="form-row">
              <div className="field">
                <label htmlFor="mentor-status-reason">Reason</label>
                <input
                  id="mentor-status-reason"
                  type="text"
                  required
                  minLength={3}
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                />
              </div>
              <div className="actions-cell">
                <button
                  className={`btn btn--sm ${
                    pendingStatusMentor.deactivate ? "btn--danger" : "btn--primary"
                  }`}
                  type="submit"
                  disabled={updatingStatus}
                >
                  {updatingStatus ? "Updating..." : "Confirm"}
                </button>
                <button
                  className="btn btn--secondary btn--sm"
                  type="button"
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

        <div className="form-row" style={{ marginTop: "1rem", marginBottom: "0.75rem" }}>
          <div className="field">
            <label htmlFor="mentor-search">Search Mentors</label>
            <input
              id="mentor-search"
              type="text"
              placeholder="Search name, email, or job title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="field" style={{ maxWidth: "220px" }}>
            <label htmlFor="mentor-status-filter">Account Status</label>
            <select
              id="mentor-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as UserStatus | "")}
            >
              <option value="">All statuses</option>
              <option value="PENDING_ACTIVATION">Pending Activation</option>
              <option value="ACTIVE">Active</option>
              <option value="DEACTIVATED">Deactivated</option>
            </select>
          </div>
        </div>

        {mentors.length === 0 ? (
          <EmptyState
            title="No workplace mentors yet"
            description={
              isVerified
                ? "Register workplace mentors above to generate onboarding activation codes."
                : "Mentor accounts can be added once your organization is verified."
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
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
                  const statusMeta = getUserStatusMeta(mentor.user_status);
                  return (
                    <tr key={mentor.id}>
                      <td>
                        <strong>{mentor.full_name}</strong>
                        <div className="muted">{mentor.email}</div>
                      </td>
                      <td>{mentor.job_title ?? "—"}</td>
                      <td>{mentor.phone ?? "—"}</td>
                      <td>
                        <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
                      </td>
                      <td>
                        {isVerified ? (
                          <div className="actions-cell">
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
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
                                onClick={() => void handleIssueCode(mentor, "ACTIVATION")}
                              >
                                Regenerate Code
                              </button>
                            )}
                            {mentor.user_status === "ACTIVE" && (
                              <button
                                type="button"
                                className="btn btn--secondary btn--sm"
                                onClick={() => void handleIssueCode(mentor, "RESET")}
                              >
                                Reset Code
                              </button>
                            )}
                            {mentor.user_status !== "DEACTIVATED" ? (
                              <button
                                type="button"
                                className="btn btn--danger btn--sm"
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
    </>
  );
}
