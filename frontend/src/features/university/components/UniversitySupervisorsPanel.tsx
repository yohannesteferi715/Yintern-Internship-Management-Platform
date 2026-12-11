import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CodeCopyBanner, type OneTimeCodeNotice } from "../../../components/ui/CodeCopyBanner";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
} from "../../../components/ui/StateDisplay";
import {
  formatUserStatusLabel,
  getUserStatusBadgeVariant,
  type DepartmentPublic,
  type SupervisorExportFormat,
  type SupervisorPublic,
  type UserStatus,
} from "../../../types/api";
import { enrollmentApi } from "../api/enrollmentApi";

interface UniversitySupervisorsPanelProps {
  isVerified: boolean;
  departments: DepartmentPublic[];
}

export function UniversitySupervisorsPanel({
  isVerified,
  departments,
}: UniversitySupervisorsPanelProps) {
  const activeDepartments = departments.filter((d) => d.is_active);

  const [supervisors, setSupervisors] = useState<SupervisorPublic[]>([]);
  const [total, setTotal] = useState(0);
  const [deptFilter, setDeptFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<UserStatus | "">("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);

  const [supervisorCode, setSupervisorCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [creating, setCreating] = useState(false);

  const [issuedCode, setIssuedCode] = useState<OneTimeCodeNotice | null>(null);
  const [exporting, setExporting] = useState<SupervisorExportFormat | null>(null);

  const [editing, setEditing] = useState<SupervisorPublic | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editName, setEditName] = useState("");
  const [editDeptId, setEditDeptId] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [pendingStatus, setPendingStatus] = useState<{
    sup: SupervisorPublic;
    deactivate: boolean;
  } | null>(null);
  const [statusReason, setStatusReason] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    if (!departmentId && activeDepartments.length > 0) {
      const first = activeDepartments[0];
      if (first) setDepartmentId(first.id);
    }
  }, [activeDepartments, departmentId]);

  const loadSupervisors = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await enrollmentApi.listSupervisors(
          {
            departmentId: deptFilter || undefined,
            status: statusFilter || undefined,
            search,
            pageSize: 50,
          },
          signal
        );
        setSupervisors(res.items);
        setTotal(res.total);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setErrorMessage(err instanceof Error ? err.message : "Failed to load supervisors.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [deptFilter, statusFilter, search]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadSupervisors(controller.signal);
    return () => controller.abort();
  }, [loadSupervisors]);

  async function handleCreateSupervisor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setInfoBanner(null);
    setCreating(true);
    try {
      const res = await enrollmentApi.createSupervisor({
        supervisor_code: supervisorCode,
        full_name: fullName,
        department_id: departmentId,
        email,
        phone: phone.trim() ? phone.trim() : null,
      });
      setIssuedCode({
        email: res.supervisor.email,
        purpose: "ACTIVATION",
        code: res.activation_code,
        expiresAt: res.expires_at,
      });
      setSupervisorCode("");
      setFullName("");
      setEmail("");
      setPhone("");
      await loadSupervisors();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to register supervisor.");
    } finally {
      setCreating(false);
    }
  }

  async function handleExport(format: SupervisorExportFormat) {
    setErrorMessage(null);
    setExporting(format);
    try {
      await enrollmentApi.exportSupervisors(format, deptFilter || undefined);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to export supervisor list.");
    } finally {
      setExporting(null);
    }
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setErrorMessage(null);
    setSavingEdit(true);
    try {
      await enrollmentApi.updateSupervisor(editing.id, {
        supervisor_code: editCode,
        full_name: editName,
        department_id: editDeptId,
        phone: editPhone.trim() ? editPhone.trim() : null,
      });
      setEditing(null);
      await loadSupervisors();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to update supervisor.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleIssueCode(sup: SupervisorPublic, purpose: "ACTIVATION" | "RESET") {
    setErrorMessage(null);
    try {
      const res =
        purpose === "ACTIVATION"
          ? await enrollmentApi.regenerateSupervisorCode(sup.id)
          : await enrollmentApi.issueSupervisorResetCode(sup.id);
      setIssuedCode({
        email: sup.email,
        purpose,
        code: res.code,
        expiresAt: res.expires_at,
      });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to generate code.");
    }
  }

  async function handleConfirmStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingStatus) return;
    setErrorMessage(null);
    setInfoBanner(null);
    setUpdatingStatus(true);
    try {
      const res = pendingStatus.deactivate
        ? await enrollmentApi.deactivateSupervisor(pendingStatus.sup.id, statusReason)
        : await enrollmentApi.reactivateSupervisor(pendingStatus.sup.id, statusReason);
      if (pendingStatus.deactivate) {
        setInfoBanner(
          res.closed_link_count > 0
            ? `${res.supervisor.full_name} deactivated. ${res.closed_link_count} active student link(s) were closed cleanly.`
            : `${res.supervisor.full_name} deactivated.`
        );
      } else {
        setInfoBanner(`${res.supervisor.full_name} reactivated.`);
      }
      setPendingStatus(null);
      setStatusReason("");
      await loadSupervisors();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to update supervisor status.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <>
      {issuedCode && <CodeCopyBanner notice={issuedCode} onDismiss={() => setIssuedCode(null)} />}

      <section className="card" aria-labelledby="supervisors-heading">
        <div
          className="form-row"
          style={{ justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}
        >
          <div>
            <h3 id="supervisors-heading" style={{ margin: 0 }}>
              University Supervisors ({total})
            </h3>
            <p className="muted" style={{ margin: "0.2rem 0 0" }}>
              Register academic supervisors first and export the list for departments to assign
              students offline.
            </p>
          </div>
          {isVerified && (
            <div className="actions-cell">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={exporting !== null}
                onClick={() => void handleExport("csv")}
              >
                {exporting === "csv" ? "Exporting..." : "Export CSV"}
              </button>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                disabled={exporting !== null}
                onClick={() => void handleExport("xlsx")}
              >
                {exporting === "xlsx" ? "Exporting..." : "Export Excel"}
              </button>
            </div>
          )}
        </div>

        {errorMessage && <ErrorState message={errorMessage} onRetry={() => void loadSupervisors()} />}
        {infoBanner && (
          <div className="state-box state-box--success" style={{ marginBottom: "0.9rem" }} role="status">
            {infoBanner}
          </div>
        )}

        {!isVerified ? (
          <div className="portal-banner portal-banner--warning">
            <strong>Verification Required</strong>
            <span>
              Registering or exporting supervisors unlocks once your university is verified.
            </span>
          </div>
        ) : activeDepartments.length === 0 ? (
          <div className="portal-banner portal-banner--warning">
            <strong>Create a Department First</strong>
            <span>
              Add at least one active department under Academic Departments before registering
              supervisors.
            </span>
          </div>
        ) : (
          <form className="form-row" onSubmit={handleCreateSupervisor}>
            <div className="field" style={{ maxWidth: "160px" }}>
              <label htmlFor="sup-code">Supervisor ID</label>
              <input
                id="sup-code"
                type="text"
                required
                placeholder="SUP-CS-01"
                value={supervisorCode}
                onChange={(e) => setSupervisorCode(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="sup-name">Full Name</label>
              <input
                id="sup-name"
                type="text"
                required
                minLength={2}
                placeholder="Dr. Mekdes Alemu"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="sup-dept">Department</label>
              <select
                id="sup-dept"
                required
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
              >
                {activeDepartments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="sup-email">Email</label>
              <input
                id="sup-email"
                type="email"
                required
                placeholder="supervisor@university.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="field" style={{ maxWidth: "165px" }}>
              <label htmlFor="sup-phone">Phone (optional)</label>
              <input
                id="sup-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <button className="btn btn--primary" type="submit" disabled={creating}>
              {creating ? "Registering..." : "Register Supervisor"}
            </button>
          </form>
        )}

        {editing && (
          <form
            className="portal-banner"
            style={{ marginTop: "1rem", background: "#f8fafc" }}
            onSubmit={handleSaveEdit}
          >
            <strong>Editing Supervisor: {editing.email}</strong>
            <div className="form-row">
              <div className="field" style={{ maxWidth: "160px" }}>
                <label htmlFor="edit-sup-code">Supervisor ID</label>
                <input
                  id="edit-sup-code"
                  type="text"
                  required
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-sup-name">Full Name</label>
                <input
                  id="edit-sup-name"
                  type="text"
                  required
                  minLength={2}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-sup-dept">Department</label>
                <select
                  id="edit-sup-dept"
                  value={editDeptId}
                  onChange={(e) => setEditDeptId(e.target.value)}
                >
                  {activeDepartments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ maxWidth: "160px" }}>
                <label htmlFor="edit-sup-phone">Phone</label>
                <input
                  id="edit-sup-phone"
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
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}

        {pendingStatus && (
          <form
            className="portal-banner portal-banner--warning"
            style={{ marginTop: "1rem" }}
            onSubmit={handleConfirmStatus}
          >
            <strong>
              {pendingStatus.deactivate ? "Deactivate" : "Reactivate"} Supervisor:{" "}
              {pendingStatus.sup.full_name}
            </strong>
            {pendingStatus.deactivate && (
              <span>
                Deactivating immediately ends any active student links for this supervisor so linked
                students can choose another advisor.
              </span>
            )}
            <div className="form-row">
              <div className="field">
                <label htmlFor="sup-status-reason">Reason</label>
                <input
                  id="sup-status-reason"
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
                    pendingStatus.deactivate ? "btn--danger" : "btn--primary"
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
                    setPendingStatus(null);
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
            <label htmlFor="sup-search">Search Supervisors</label>
            <input
              id="sup-search"
              type="text"
              placeholder="Search Supervisor ID, name, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="field" style={{ maxWidth: "220px" }}>
            <label htmlFor="sup-dept-filter">Department Filter (also applies to export)</label>
            <select
              id="sup-dept-filter"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ maxWidth: "200px" }}>
            <label htmlFor="sup-status-filter">Account Status</label>
            <select
              id="sup-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as UserStatus | "")}
            >
              <option value="">All Statuses</option>
              <option value="PENDING_ACTIVATION">Pending Activation</option>
              <option value="ACTIVE">Active</option>
              <option value="DEACTIVATED">Deactivated</option>
            </select>
          </div>
        </div>

        {loading && supervisors.length === 0 ? (
          <LoadingState message="Loading supervisors..." />
        ) : supervisors.length === 0 ? (
          <EmptyState
            title="No supervisors registered yet"
            description="Add academic supervisors above to issue onboarding activation codes and export rosters."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Supervisor ID</th>
                  <th>Name &amp; Email</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {supervisors.map((sup) => (
                  <tr key={sup.id}>
                    <td>
                      <strong>{sup.supervisor_code}</strong>
                    </td>
                    <td>
                      <strong>{sup.full_name}</strong>
                      <div className="muted">{sup.email}</div>
                      {sup.phone && <div className="muted">{sup.phone}</div>}
                    </td>
                    <td>{sup.department_name}</td>
                    <td>
                      <StatusBadge
                        variant={getUserStatusBadgeVariant(sup.user_status)}
                        label={formatUserStatusLabel(sup.user_status)}
                      />
                    </td>
                    <td>
                      {isVerified ? (
                        <div className="actions-cell">
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => {
                              setEditing(sup);
                              setEditCode(sup.supervisor_code);
                              setEditName(sup.full_name);
                              setEditDeptId(sup.department_id);
                              setEditPhone(sup.phone ?? "");
                            }}
                          >
                            Edit
                          </button>
                          {sup.user_status === "PENDING_ACTIVATION" && (
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              onClick={() => void handleIssueCode(sup, "ACTIVATION")}
                            >
                              Regenerate Code
                            </button>
                          )}
                          {sup.user_status === "ACTIVE" && (
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              onClick={() => void handleIssueCode(sup, "RESET")}
                            >
                              Reset Code
                            </button>
                          )}
                          {sup.user_status !== "DEACTIVATED" ? (
                            <button
                              type="button"
                              className="btn btn--danger btn--sm"
                              onClick={() => {
                                setPendingStatus({ sup, deactivate: true });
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
                                setPendingStatus({ sup, deactivate: false });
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
