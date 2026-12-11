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
  type EnrolledStudentPublic,
  type UserStatus,
} from "../../../types/api";
import { enrollmentApi } from "../api/enrollmentApi";
import { BulkStudentUploadBox } from "./BulkStudentUploadBox";

interface UniversityStudentsPanelProps {
  isVerified: boolean;
  departments: DepartmentPublic[];
}

export function UniversityStudentsPanel({
  isVerified,
  departments,
}: UniversityStudentsPanelProps) {
  const activeDepartments = departments.filter((d) => d.is_active);

  const [students, setStudents] = useState<EnrolledStudentPublic[]>([]);
  const [total, setTotal] = useState(0);
  const [deptFilter, setDeptFilter] = useState("");
  const [batchFilter, setBatchFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<UserStatus | "">("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [studentCode, setStudentCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [batch, setBatch] = useState("");
  const [phone, setPhone] = useState("");
  const [creating, setCreating] = useState(false);

  const [issuedCode, setIssuedCode] = useState<OneTimeCodeNotice | null>(null);

  const [editing, setEditing] = useState<EnrolledStudentPublic | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editName, setEditName] = useState("");
  const [editDeptId, setEditDeptId] = useState("");
  const [editBatch, setEditBatch] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [pendingStatus, setPendingStatus] = useState<{
    student: EnrolledStudentPublic;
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

  const loadStudents = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await enrollmentApi.listStudents(
          {
            departmentId: deptFilter || undefined,
            batch: batchFilter || undefined,
            status: statusFilter || undefined,
            search,
            pageSize: 50,
          },
          signal
        );
        setStudents(res.items);
        setTotal(res.total);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setErrorMessage(err instanceof Error ? err.message : "Failed to load enrolled students.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [deptFilter, batchFilter, statusFilter, search]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadStudents(controller.signal);
    return () => controller.abort();
  }, [loadStudents]);

  async function handleCreateStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setCreating(true);
    try {
      const res = await enrollmentApi.createStudent({
        student_code: studentCode,
        full_name: fullName,
        email,
        department_id: departmentId,
        batch,
        phone: phone.trim() ? phone.trim() : null,
      });
      setIssuedCode({
        email: res.student.email,
        purpose: "ACTIVATION",
        code: res.activation_code,
        expiresAt: res.expires_at,
      });
      setStudentCode("");
      setFullName("");
      setEmail("");
      setBatch("");
      setPhone("");
      await loadStudents();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to register student.");
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setErrorMessage(null);
    setSavingEdit(true);
    try {
      await enrollmentApi.updateStudent(editing.id, {
        student_code: editCode,
        full_name: editName,
        department_id: editDeptId,
        batch: editBatch,
        phone: editPhone.trim() ? editPhone.trim() : null,
      });
      setEditing(null);
      await loadStudents();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to update student record.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleIssueCode(student: EnrolledStudentPublic, purpose: "ACTIVATION" | "RESET") {
    setErrorMessage(null);
    try {
      const res =
        purpose === "ACTIVATION"
          ? await enrollmentApi.regenerateStudentCode(student.id)
          : await enrollmentApi.issueStudentResetCode(student.id);
      setIssuedCode({
        email: student.email,
        purpose,
        code: res.code,
        expiresAt: res.expires_at,
      });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to issue code.");
    }
  }

  async function handleConfirmStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingStatus) return;
    setErrorMessage(null);
    setUpdatingStatus(true);
    try {
      if (pendingStatus.deactivate) {
        await enrollmentApi.deactivateStudent(pendingStatus.student.id, statusReason);
      } else {
        await enrollmentApi.reactivateStudent(pendingStatus.student.id, statusReason);
      }
      setPendingStatus(null);
      setStatusReason("");
      await loadStudents();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to update student status.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <>
      {issuedCode && <CodeCopyBanner notice={issuedCode} onDismiss={() => setIssuedCode(null)} />}

      <section className="card" aria-labelledby="students-heading">
        <h3 id="students-heading" style={{ marginTop: 0, marginBottom: "0.25rem" }}>
          Eligible Internship Students ({total})
        </h3>
        <p className="muted" style={{ marginTop: 0 }}>
          Register students eligible for internships. Academic departments assign supervisors
          offline, and students select their assigned supervisor inside the Student Portal.
        </p>

        {errorMessage && <ErrorState message={errorMessage} onRetry={() => void loadStudents()} />}

        {!isVerified ? (
          <div className="portal-banner portal-banner--warning">
            <strong>Verification Required</strong>
            <span>Student enrollment unlocks automatically once your university is verified.</span>
          </div>
        ) : activeDepartments.length === 0 ? (
          <div className="portal-banner portal-banner--warning">
            <strong>Create a Department First</strong>
            <span>Add at least one active department before enrolling eligible students.</span>
          </div>
        ) : (
          <form className="form-row" onSubmit={handleCreateStudent}>
            <div className="field" style={{ maxWidth: "160px" }}>
              <label htmlFor="stu-code">Student ID</label>
              <input
                id="stu-code"
                type="text"
                required
                placeholder="UGR/1001/16"
                value={studentCode}
                onChange={(e) => setStudentCode(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="stu-name">Full Name</label>
              <input
                id="stu-name"
                type="text"
                required
                minLength={2}
                placeholder="Abel Tesfaye"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="stu-email">Email</label>
              <input
                id="stu-email"
                type="email"
                required
                placeholder="student@university.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="stu-dept">Department</label>
              <select
                id="stu-dept"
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
            <div className="field" style={{ maxWidth: "150px" }}>
              <label htmlFor="stu-batch">Academic Year / Batch</label>
              <input
                id="stu-batch"
                type="text"
                required
                placeholder="2026"
                value={batch}
                onChange={(e) => setBatch(e.target.value)}
              />
            </div>
            <div className="field" style={{ maxWidth: "155px" }}>
              <label htmlFor="stu-phone">Phone (optional)</label>
              <input
                id="stu-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <button className="btn btn--primary" type="submit" disabled={creating}>
              {creating ? "Registering..." : "Register Student"}
            </button>
          </form>
        )}

        {isVerified && activeDepartments.length > 0 && (
          <BulkStudentUploadBox onUploaded={loadStudents} onError={setErrorMessage} />
        )}

        {editing && (
          <form
            className="portal-banner"
            style={{ marginTop: "1rem", background: "#f8fafc" }}
            onSubmit={handleSaveEdit}
          >
            <strong>Editing Student: {editing.email}</strong>
            <div className="form-row">
              <div className="field" style={{ maxWidth: "160px" }}>
                <label htmlFor="edit-stu-code">Student ID</label>
                <input
                  id="edit-stu-code"
                  type="text"
                  required
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-stu-name">Full Name</label>
                <input
                  id="edit-stu-name"
                  type="text"
                  required
                  minLength={2}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-stu-dept">Department</label>
                <select
                  id="edit-stu-dept"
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
              <div className="field" style={{ maxWidth: "140px" }}>
                <label htmlFor="edit-stu-batch">Batch</label>
                <input
                  id="edit-stu-batch"
                  type="text"
                  required
                  value={editBatch}
                  onChange={(e) => setEditBatch(e.target.value)}
                />
              </div>
              <div className="field" style={{ maxWidth: "150px" }}>
                <label htmlFor="edit-stu-phone">Phone</label>
                <input
                  id="edit-stu-phone"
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
              {pendingStatus.deactivate ? "Deactivate" : "Reactivate"} Student:{" "}
              {pendingStatus.student.full_name}
            </strong>
            <div className="form-row">
              <div className="field">
                <label htmlFor="stu-status-reason">Reason</label>
                <input
                  id="stu-status-reason"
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
            <label htmlFor="stu-search">Search Students</label>
            <input
              id="stu-search"
              type="text"
              placeholder="Search Student ID, name, email, or batch..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="field" style={{ maxWidth: "200px" }}>
            <label htmlFor="stu-dept-filter">Department</label>
            <select
              id="stu-dept-filter"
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
          <div className="field" style={{ maxWidth: "150px" }}>
            <label htmlFor="stu-batch-filter">Batch</label>
            <input
              id="stu-batch-filter"
              type="text"
              placeholder="e.g. 2026"
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
            />
          </div>
          <div className="field" style={{ maxWidth: "190px" }}>
            <label htmlFor="stu-status-filter">Account Status</label>
            <select
              id="stu-status-filter"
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

        {loading && students.length === 0 ? (
          <LoadingState message="Loading enrolled students..." />
        ) : students.length === 0 ? (
          <EmptyState
            title="No eligible students registered yet"
            description="Register eligible students above to issue their onboarding activation codes."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student ID</th>
                  <th>Name &amp; Email</th>
                  <th>Department &amp; Batch</th>
                  <th>Current Supervisor</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => (
                  <tr key={student.id}>
                    <td>
                      <strong>{student.student_code}</strong>
                    </td>
                    <td>
                      <strong>{student.full_name}</strong>
                      <div className="muted">{student.email}</div>
                      {student.phone && <div className="muted">{student.phone}</div>}
                    </td>
                    <td>
                      <div>{student.department_name}</div>
                      <div className="muted">Batch {student.batch}</div>
                    </td>
                    <td>
                      {student.linked_supervisor_name ? (
                        <>
                          <div>{student.linked_supervisor_name}</div>
                          <div className="muted">{student.linked_supervisor_code}</div>
                        </>
                      ) : (
                        <span className="muted">Not linked yet</span>
                      )}
                    </td>
                    <td>
                      <StatusBadge
                        variant={getUserStatusBadgeVariant(student.user_status)}
                        label={formatUserStatusLabel(student.user_status)}
                      />
                    </td>
                    <td>
                      {isVerified ? (
                        <div className="actions-cell">
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => {
                              setEditing(student);
                              setEditCode(student.student_code);
                              setEditName(student.full_name);
                              setEditDeptId(student.department_id);
                              setEditBatch(student.batch);
                              setEditPhone(student.phone ?? "");
                            }}
                          >
                            Edit
                          </button>
                          {student.user_status === "PENDING_ACTIVATION" && (
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              onClick={() => void handleIssueCode(student, "ACTIVATION")}
                            >
                              Regenerate Code
                            </button>
                          )}
                          {student.user_status === "ACTIVE" && (
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              onClick={() => void handleIssueCode(student, "RESET")}
                            >
                              Reset Code
                            </button>
                          )}
                          {student.user_status !== "DEACTIVATED" ? (
                            <button
                              type="button"
                              className="btn btn--danger btn--sm"
                              onClick={() => {
                                setPendingStatus({ student, deactivate: true });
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
                                setPendingStatus({ student, deactivate: false });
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
