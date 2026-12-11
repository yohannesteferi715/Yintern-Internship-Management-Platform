import { useCallback, useEffect, useState, type FormEvent } from "react";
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
  type SupervisorPublic,
  type UniversityPublic,
} from "../../../types/api";
import { useAuth } from "../../auth/context/AuthContext";
import {
  InstitutionProfileSection,
  type InstitutionProfileUpdateInput,
} from "../../institutions/components/InstitutionProfileSection";
import { enrollmentApi } from "../api/enrollmentApi";
import { universityApi } from "../api/universityApi";
import { UniversityStudentsPanel } from "../components/UniversityStudentsPanel";
import { UniversitySupervisorsPanel } from "../components/UniversitySupervisorsPanel";

type UniversityTab = "profile" | "departments" | "supervisors" | "students";

export function UniversityPortalPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "UNIVERSITY_ADMIN";
  const isSupervisor = user?.role === "UNIVERSITY_SUPERVISOR";

  const [activeTab, setActiveTab] = useState<UniversityTab>("profile");
  const [university, setUniversity] = useState<UniversityPublic | null>(null);
  const [departments, setDepartments] = useState<DepartmentPublic[]>([]);
  const [ownSupervisor, setOwnSupervisor] = useState<SupervisorPublic | null>(null);
  const [includeInactive, setIncludeInactive] = useState(true);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [newDeptName, setNewDeptName] = useState("");
  const [newDeptCode, setNewDeptCode] = useState("");
  const [creatingDept, setCreatingDept] = useState(false);

  const [editingDept, setEditingDept] = useState<DepartmentPublic | null>(null);
  const [editDeptName, setEditDeptName] = useState("");
  const [editDeptCode, setEditDeptCode] = useState("");
  const [savingDept, setSavingDept] = useState(false);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        if (isSupervisor) {
          const supData = await enrollmentApi.getOwnSupervisorProfile(signal);
          setOwnSupervisor(supData);
          return;
        }
        if (isAdmin) {
          const [uniData, deptData] = await Promise.all([
            universityApi.getMe(signal),
            universityApi.listDepartments({ includeInactive, search }, signal),
          ]);
          setUniversity(uniData);
          setDepartments(deptData.items);
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setErrorMessage(err instanceof Error ? err.message : "Failed to load university workspace.");
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [isAdmin, isSupervisor, includeInactive, search]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  if (!isAdmin) {
    if (loading && !ownSupervisor) {
      return <LoadingState message="Loading supervisor profile..." />;
    }
    return (
      <>
        {errorMessage && <ErrorState message={errorMessage} onRetry={() => void loadData()} />}
        <section className="card">
          <div className="form-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h2 style={{ margin: 0 }}>University Supervisor Portal</h2>
              <p className="muted" style={{ margin: "0.25rem 0 0" }}>
                Your academic advisor profile and linked student monitoring space.
              </p>
            </div>
            {ownSupervisor && (
              <StatusBadge
                variant={getUserStatusBadgeVariant(ownSupervisor.user_status)}
                label={formatUserStatusLabel(ownSupervisor.user_status)}
              />
            )}
          </div>
          {ownSupervisor && (
            <div style={{ marginTop: "1rem", display: "grid", gap: "0.4rem" }}>
              <div>
                <strong>Full Name:</strong> {ownSupervisor.full_name}
              </div>
              <div>
                <strong>Supervisor ID:</strong> {ownSupervisor.supervisor_code}
              </div>
              <div>
                <strong>University:</strong> {ownSupervisor.university_name ?? "—"}
              </div>
              <div>
                <strong>Department:</strong> {ownSupervisor.department_name}
              </div>
              <div>
                <strong>Email:</strong> {ownSupervisor.email}
              </div>
              <div>
                <strong>Phone:</strong> {ownSupervisor.phone ?? "—"}
              </div>
            </div>
          )}
        </section>
      </>
    );
  }

  async function handleSaveProfile(payload: InstitutionProfileUpdateInput) {
    const updated = await universityApi.updateMe(payload);
    setUniversity(updated);
  }

  async function handleResubmit(payload: InstitutionProfileUpdateInput) {
    const updated = await universityApi.resubmitMe(payload);
    setUniversity(updated);
  }

  async function handleCreateDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setCreatingDept(true);
    try {
      await universityApi.createDepartment({
        name: newDeptName,
        code: newDeptCode.trim() ? newDeptCode.trim() : null,
      });
      setNewDeptName("");
      setNewDeptCode("");
      await loadData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to create department.");
    } finally {
      setCreatingDept(false);
    }
  }

  async function handleSaveEditDept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingDept) {
      return;
    }
    setErrorMessage(null);
    setSavingDept(true);
    try {
      await universityApi.updateDepartment(editingDept.id, {
        name: editDeptName,
        code: editDeptCode.trim() ? editDeptCode.trim() : null,
      });
      setEditingDept(null);
      await loadData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to update department.");
    } finally {
      setSavingDept(false);
    }
  }

  async function handleToggleDepartment(dept: DepartmentPublic) {
    setErrorMessage(null);
    try {
      if (dept.is_active) {
        await universityApi.deactivateDepartment(dept.id);
      } else {
        await universityApi.reactivateDepartment(dept.id);
      }
      await loadData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to update department status.");
    }
  }

  if (loading && !university) {
    return <LoadingState message="Loading university portal..." />;
  }

  const isVerified = university?.status === "VERIFIED";

  return (
    <>
      {errorMessage && <ErrorState message={errorMessage} onRetry={() => void loadData()} />}

      <div className="portal-tabs" role="tablist" aria-label="University portal sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "profile"}
          className={`portal-tab ${activeTab === "profile" ? "is-active" : ""}`}
          onClick={() => setActiveTab("profile")}
        >
          University Profile
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "departments"}
          className={`portal-tab ${activeTab === "departments" ? "is-active" : ""}`}
          onClick={() => setActiveTab("departments")}
        >
          Departments ({departments.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "supervisors"}
          className={`portal-tab ${activeTab === "supervisors" ? "is-active" : ""}`}
          onClick={() => setActiveTab("supervisors")}
        >
          Supervisors &amp; Export
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "students"}
          className={`portal-tab ${activeTab === "students" ? "is-active" : ""}`}
          onClick={() => setActiveTab("students")}
        >
          Eligible Students
        </button>
      </div>

      {activeTab === "profile" && university && (
        <InstitutionProfileSection
          kind="university"
          institution={university}
          onSaveProfile={handleSaveProfile}
          onResubmit={handleResubmit}
        />
      )}

      {activeTab === "departments" && (
        <section className="card" aria-labelledby="departments-heading">
        <div className="form-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h3 id="departments-heading" style={{ margin: 0 }}>
              Academic Departments
            </h3>
            <p className="muted" style={{ margin: "0.2rem 0 0" }}>
              Create, update, and deactivate departments within your university.
            </p>
          </div>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontSize: "0.86rem" }}>
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
            />
            Show inactive departments
          </label>
        </div>

        {!isVerified ? (
          <div className="portal-banner portal-banner--warning" style={{ marginTop: "0.95rem" }}>
            <strong>Verification Required</strong>
            <span>
              Department setup unlocks once your university registration has been verified.
            </span>
          </div>
        ) : (
          <form className="form-row" style={{ marginTop: "1rem" }} onSubmit={handleCreateDepartment}>
            <div className="field">
              <label htmlFor="dept-name">Department Name</label>
              <input
                id="dept-name"
                type="text"
                required
                minLength={2}
                placeholder="Computer Science"
                value={newDeptName}
                onChange={(e) => setNewDeptName(e.target.value)}
              />
            </div>
            <div className="field" style={{ maxWidth: "180px" }}>
              <label htmlFor="dept-code">Code (optional)</label>
              <input
                id="dept-code"
                type="text"
                placeholder="CS"
                value={newDeptCode}
                onChange={(e) => setNewDeptCode(e.target.value)}
              />
            </div>
            <button className="btn btn--primary" type="submit" disabled={creatingDept}>
              {creatingDept ? "Adding..." : "Add Department"}
            </button>
          </form>
        )}

        {editingDept && (
          <form
            className="portal-banner"
            style={{ marginTop: "1rem", background: "#f8fafc" }}
            onSubmit={handleSaveEditDept}
          >
            <strong>Editing Department: {editingDept.name}</strong>
            <div className="form-row">
              <div className="field">
                <label htmlFor="edit-dept-name">Department Name</label>
                <input
                  id="edit-dept-name"
                  type="text"
                  required
                  minLength={2}
                  value={editDeptName}
                  onChange={(e) => setEditDeptName(e.target.value)}
                />
              </div>
              <div className="field" style={{ maxWidth: "180px" }}>
                <label htmlFor="edit-dept-code">Code</label>
                <input
                  id="edit-dept-code"
                  type="text"
                  value={editDeptCode}
                  onChange={(e) => setEditDeptCode(e.target.value)}
                />
              </div>
              <div className="actions-cell">
                <button className="btn btn--primary btn--sm" type="submit" disabled={savingDept}>
                  {savingDept ? "Saving..." : "Save"}
                </button>
                <button
                  className="btn btn--secondary btn--sm"
                  type="button"
                  onClick={() => setEditingDept(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="form-row" style={{ marginTop: "1rem", marginBottom: "0.75rem" }}>
          <div className="field" style={{ maxWidth: "320px" }}>
            <label htmlFor="dept-search">Search Departments</label>
            <input
              id="dept-search"
              type="text"
              placeholder="Filter by department name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {departments.length === 0 ? (
          <EmptyState
            title="No departments found"
            description={
              isVerified
                ? "Add your university's academic departments above."
                : "Departments can be added after your university is verified."
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Department Name</th>
                  <th>Code</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {departments.map((dept) => (
                  <tr key={dept.id}>
                    <td>
                      <strong>{dept.name}</strong>
                    </td>
                    <td>{dept.code ?? "—"}</td>
                    <td>
                      <StatusBadge
                        variant={dept.is_active ? "success" : "error"}
                        label={dept.is_active ? "Active" : "Inactive"}
                      />
                    </td>
                    <td>
                      {isVerified ? (
                        <div className="actions-cell">
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => {
                              setEditingDept(dept);
                              setEditDeptName(dept.name);
                              setEditDeptCode(dept.code ?? "");
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className={`btn btn--sm ${
                              dept.is_active ? "btn--danger" : "btn--primary"
                            }`}
                            onClick={() => void handleToggleDepartment(dept)}
                          >
                            {dept.is_active ? "Deactivate" : "Reactivate"}
                          </button>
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
      )}

      {activeTab === "supervisors" && (
        <UniversitySupervisorsPanel isVerified={Boolean(isVerified)} departments={departments} />
      )}

      {activeTab === "students" && (
        <UniversityStudentsPanel isVerified={Boolean(isVerified)} departments={departments} />
      )}
    </>
  );
}
