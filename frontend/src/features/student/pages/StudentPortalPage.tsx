import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
} from "../../../components/ui/StateDisplay";
import type { EligibleSupervisorOption, StudentPortalProfile } from "../../../types/api";
import { studentApi } from "../api/studentApi";

export function StudentPortalPage() {
  const [profile, setProfile] = useState<StudentPortalProfile | null>(null);
  const [supervisors, setSupervisors] = useState<EligibleSupervisorOption[]>([]);
  const [supSearch, setSupSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");
  const [skills, setSkills] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  const [selectedSupervisorId, setSelectedSupervisorId] = useState("");
  const [manualSupervisorCode, setManualSupervisorCode] = useState("");
  const [privacyAck, setPrivacyAck] = useState(false);
  const [linkingSupervisor, setLinkingSupervisor] = useState(false);
  const [linkNotice, setLinkNotice] = useState<string | null>(null);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const profileData = await studentApi.getMyProfile(signal);
        setProfile(profileData);
        setFullName(profileData.full_name);
        setPhone(profileData.phone ?? "");
        setBio(profileData.bio ?? "");
        setSkills(profileData.skills ?? "");
        setGithubUrl(profileData.github_url ?? "");
        setLinkedinUrl(profileData.linkedin_url ?? "");

        if (profileData.account_type === "INSTITUTIONAL") {
          const supData = await studentApi.listEligibleSupervisors(supSearch, signal);
          setSupervisors(supData.items);
        } else {
          setSupervisors([]);
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setErrorMessage(err instanceof Error ? err.message : "Failed to load student workspace.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [supSearch]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setProfileNotice(null);
    setSavingProfile(true);
    try {
      const updated = await studentApi.updateMyProfile({
        full_name: fullName,
        phone: phone.trim() ? phone.trim() : null,
        bio: bio.trim() ? bio.trim() : null,
        skills: skills.trim() ? skills.trim() : null,
        github_url: githubUrl.trim() ? githubUrl.trim() : null,
        linkedin_url: linkedinUrl.trim() ? linkedinUrl.trim() : null,
      });
      setProfile(updated);
      setProfileNotice("Your internship profile has been saved.");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveSupervisorLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setLinkNotice(null);
    setLinkingSupervisor(true);
    try {
      const updated = await studentApi.linkSupervisor({
        supervisor_id: manualSupervisorCode.trim() ? null : selectedSupervisorId || null,
        supervisor_code: manualSupervisorCode.trim() ? manualSupervisorCode.trim() : null,
        acknowledge_privacy_notice: privacyAck,
      });
      setProfile(updated);
      setManualSupervisorCode("");
      setPrivacyAck(false);
      setLinkNotice(
        updated.current_supervisor_link
          ? `Linked cleanly with ${updated.current_supervisor_link.supervisor_name}.`
          : "Supervisor link updated."
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to record supervisor link.");
    } finally {
      setLinkingSupervisor(false);
    }
  }

  if (loading && !profile) {
    return <LoadingState message="Loading student portal..." />;
  }

  return (
    <>
      {errorMessage && <ErrorState message={errorMessage} onRetry={() => void loadData()} />}

      {profile && (
        <>
          <section className="card" aria-labelledby="student-profile-heading">
            <div
              className="form-row"
              style={{ justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}
            >
              <div>
                <h2 id="student-profile-heading" style={{ margin: 0 }}>
                  {profile.full_name}
                </h2>
                {profile.account_type === "INSTITUTIONAL" ? (
                  <p className="muted" style={{ margin: "0.2rem 0 0" }}>
                    {profile.university_name} · {profile.department_name} · Student ID{" "}
                    <strong>{profile.student_code}</strong> · Batch {profile.batch}
                  </p>
                ) : (
                  <p className="muted" style={{ margin: "0.2rem 0 0" }}>
                    Independent Applicant · Direct Registration · {profile.email}
                  </p>
                )}
              </div>
              <StatusBadge
                variant="success"
                label={
                  profile.account_type === "INSTITUTIONAL"
                    ? "Active Student"
                    : "Independent Account"
                }
              />
            </div>

            {profileNotice && (
              <div className="state-box state-box--success" style={{ marginBottom: "0.9rem" }} role="status">
                {profileNotice}
              </div>
            )}

            <form className="form-grid" onSubmit={handleSaveProfile}>
              <div className="form-row">
                <div className="field">
                  <label htmlFor="stu-me-name">Full Name</label>
                  <input
                    id="stu-me-name"
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="stu-me-phone">Phone (optional)</label>
                  <input
                    id="stu-me-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="stu-me-bio">Biography &amp; Career Interests</label>
                <textarea
                  id="stu-me-bio"
                  rows={3}
                  placeholder="Share your academic focus, project background, and internship goals..."
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="stu-me-skills">Skills</label>
                <input
                  id="stu-me-skills"
                  type="text"
                  placeholder="Python, TypeScript, SQL, CAD, Financial Modeling..."
                  value={skills}
                  onChange={(e) => setSkills(e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="field">
                  <label htmlFor="stu-me-github">GitHub URL (optional)</label>
                  <input
                    id="stu-me-github"
                    type="url"
                    placeholder="https://github.com/username"
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="stu-me-linkedin">LinkedIn URL (optional)</label>
                  <input
                    id="stu-me-linkedin"
                    type="url"
                    placeholder="https://linkedin.com/in/username"
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <button className="btn btn--primary" type="submit" disabled={savingProfile}>
                  {savingProfile ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </form>
          </section>

          {profile.account_type === "INSTITUTIONAL" ? (
            <section className="card" aria-labelledby="supervisor-link-heading">
              <h3 id="supervisor-link-heading" style={{ marginTop: 0, marginBottom: "0.25rem" }}>
                University Supervisor Link
              </h3>
              <p className="muted" style={{ marginTop: 0 }}>
                Record the academic supervisor assigned to you by your department. Changing your
                supervisor keeps past records intact.
              </p>

            {linkNotice && (
              <div className="state-box state-box--success" style={{ marginBottom: "0.9rem" }} role="status">
                {linkNotice}
              </div>
            )}

            {profile.current_supervisor_link ? (
              <div className="portal-banner portal-banner--success" style={{ marginBottom: "1rem" }}>
                <strong>
                  Current Supervisor: {profile.current_supervisor_link.supervisor_name} (
                  {profile.current_supervisor_link.supervisor_code})
                </strong>
                <span>
                  {profile.current_supervisor_link.department_name} ·{" "}
                  {profile.current_supervisor_link.supervisor_email} · Linked on{" "}
                  {new Date(profile.current_supervisor_link.linked_at).toLocaleDateString()}
                </span>
              </div>
            ) : (
              <div className="portal-banner portal-banner--warning" style={{ marginBottom: "1rem" }}>
                <strong>No Current Supervisor Recorded</strong>
                <span>
                  Select your supervisor below before submitting an institutional internship
                  application.
                </span>
              </div>
            )}

            <form className="form-grid" onSubmit={handleSaveSupervisorLink}>
              <div className="form-row">
                <div className="field">
                  <label htmlFor="stu-sup-search">Filter Supervisors</label>
                  <input
                    id="stu-sup-search"
                    type="text"
                    placeholder="Search supervisor name, ID, or department..."
                    value={supSearch}
                    onChange={(e) => setSupSearch(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="stu-sup-select">
                    Choose Supervisor (Your department listed first)
                  </label>
                  <select
                    id="stu-sup-select"
                    value={selectedSupervisorId}
                    onChange={(e) => {
                      setSelectedSupervisorId(e.target.value);
                      if (e.target.value) setManualSupervisorCode("");
                    }}
                  >
                    <option value="">-- Select an active supervisor --</option>
                    {supervisors.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.full_name} ({sup.supervisor_code}) — {sup.department_name}
                        {sup.is_own_department ? " [Your Department]" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ maxWidth: "220px" }}>
                  <label htmlFor="stu-sup-manual-code">Or Enter Supervisor ID</label>
                  <input
                    id="stu-sup-manual-code"
                    type="text"
                    placeholder="e.g. SUP-CS-01"
                    value={manualSupervisorCode}
                    onChange={(e) => {
                      setManualSupervisorCode(e.target.value);
                      if (e.target.value.trim()) setSelectedSupervisorId("");
                    }}
                  />
                </div>
              </div>

              <div className="portal-banner" style={{ background: "#f8fafc" }}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "0.55rem",
                    fontSize: "0.88rem",
                    color: "#0f172a",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    required
                    checked={privacyAck}
                    onChange={(e) => setPrivacyAck(e.target.checked)}
                    style={{ marginTop: "0.2rem" }}
                  />
                  <span>
                    I understand that saving this link allows my selected university supervisor to
                    view my institutional internship applications, placement details, and mentor
                    assessments.
                  </span>
                </label>
              </div>

              <div>
                <button
                  className="btn btn--primary"
                  type="submit"
                  disabled={
                    linkingSupervisor ||
                    !privacyAck ||
                    (!selectedSupervisorId && !manualSupervisorCode.trim())
                  }
                >
                  {linkingSupervisor
                    ? "Saving Link..."
                    : profile.current_supervisor_link
                      ? "Update Supervisor Link"
                      : "Save Supervisor Link"}
                </button>
              </div>
            </form>

            <div style={{ marginTop: "1.25rem" }}>
              <h4 style={{ margin: "0 0 0.6rem" }}>Supervisor Link History</h4>
              {profile.supervisor_link_history.length === 0 ? (
                <EmptyState
                  title="No supervisor links recorded yet"
                  description="Your recorded and historical supervisor links will appear here."
                />
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Supervisor</th>
                        <th>Department</th>
                        <th>Linked On</th>
                        <th>Ended On</th>
                        <th>Status / Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profile.supervisor_link_history.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <strong>{item.supervisor_name}</strong>
                            <div className="muted">{item.supervisor_code}</div>
                          </td>
                          <td>{item.department_name}</td>
                          <td>{new Date(item.linked_at).toLocaleString()}</td>
                          <td>
                            {item.ended_at ? new Date(item.ended_at).toLocaleString() : "Current"}
                          </td>
                          <td>
                            {item.ended_at ? (
                              <span>{item.end_reason ?? "Closed"}</span>
                            ) : (
                              <StatusBadge variant="success" label="Active Link" />
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            </section>
          ) : (
            <section className="card" aria-labelledby="independent-pathway-heading">
              <h3 id="independent-pathway-heading" style={{ marginTop: 0, marginBottom: "0.35rem" }}>
                Direct Independent Application Pathway
              </h3>
              <p className="muted" style={{ marginTop: 0 }}>
                Your account was registered independently rather than through a university, so no
                academic supervisor link is needed.
              </p>
              <div className="portal-banner portal-banner--success">
                <strong>Profile Ready for Employer Opportunities</strong>
                <span>
                  Keep your biography, skills, GitHub, and LinkedIn up to date above so host
                  employers can review your profile when you apply directly for internships.
                </span>
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
