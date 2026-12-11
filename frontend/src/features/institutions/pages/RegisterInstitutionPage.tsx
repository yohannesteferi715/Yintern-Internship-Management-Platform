import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { getPortalPathForRole } from "../../../types/api";
import { AuthGlassLayout } from "../../auth/components/AuthGlassLayout";
import { PasswordInput } from "../../auth/components/PasswordInput";
import { useAuth } from "../../auth/context/AuthContext";
import { studentApi } from "../../student/api/studentApi";
import { institutionApi } from "../api/institutionApi";

type RegisterKind = "independent" | "university" | "organization";

function resolveKindParam(raw: string | null): RegisterKind {
  if (raw === "university") return "university";
  if (raw === "organization") return "organization";
  return "independent";
}

export function RegisterInstitutionPage() {
  const { user, isAuthenticated } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [kind, setKind] = useState<RegisterKind>(() => resolveKindParam(searchParams.get("type")));

  useEffect(() => {
    const param = searchParams.get("type");
    if (param) {
      setKind(resolveKindParam(param));
    }
  }, [searchParams]);

  const [indFullName, setIndFullName] = useState("");
  const [indEmail, setIndEmail] = useState("");
  const [indPhone, setIndPhone] = useState("");
  const [indPassword, setIndPassword] = useState("");
  const [indConfirmPassword, setIndConfirmPassword] = useState("");

  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [officialEmail, setOfficialEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [registrationNo, setRegistrationNo] = useState("");
  const [industry, setIndustry] = useState("");
  const [description, setDescription] = useState("");

  const [adminFullName, setAdminFullName] = useState("");
  const [adminPosition, setAdminPosition] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [registeredInfo, setRegisteredInfo] = useState<{
    kind: RegisterKind;
    title: string;
    email: string;
  } | null>(null);

  if (isAuthenticated && user) {
    return <Navigate to={getPortalPathForRole(user.role)} replace />;
  }

  function handleSelectKind(next: RegisterKind) {
    setKind(next);
    setErrorMessage(null);
    setSearchParams({ type: next }, { replace: true });
  }

  async function handleIndependentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    if (indPassword !== indConfirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await studentApi.registerIndependent({
        full_name: indFullName,
        email: indEmail,
        password: indPassword,
        phone: indPhone.trim() ? indPhone.trim() : null,
      });
      setRegisteredInfo({
        kind: "independent",
        title: res.user.full_name,
        email: res.user.email,
      });
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to create independent account."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    if (adminPassword !== confirmPassword) {
      setErrorMessage("Administrator passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const commonPayload = {
        name,
        country,
        city,
        official_email: officialEmail,
        phone,
        website: website.trim() ? website.trim() : null,
        registration_no: registrationNo,
        description: description.trim() ? description.trim() : null,
        admin_full_name: adminFullName,
        admin_position: adminPosition,
        admin_email: adminEmail,
        admin_password: adminPassword,
      };

      if (kind === "university") {
        const res = await institutionApi.registerUniversity(commonPayload);
        setRegisteredInfo({
          kind: "university",
          title: res.university.name,
          email: res.admin_user.email,
        });
      } else {
        const res = await institutionApi.registerOrganization({
          ...commonPayload,
          industry: industry.trim() ? industry.trim() : null,
        });
        setRegisteredInfo({
          kind: "organization",
          title: res.organization.name,
          email: res.admin_user.email,
        });
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to complete institution registration."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthGlassLayout
      title={kind === "independent" ? "Create Account" : "Institution Registration"}
      subtitle={
        kind === "independent"
          ? "Create Independent Account — for individuals who are not registered through a university"
          : "Onboard your university or host organization on Yintren"
      }
      wide
    >
      {errorMessage && (
        <div className="auth-glass-alert auth-glass-alert--error" role="alert">
          {errorMessage}
        </div>
      )}

      {registeredInfo ? (
        <div className="auth-glass-form">
          {registeredInfo.kind === "independent" ? (
            <div className="auth-glass-alert auth-glass-alert--success" role="status">
              Welcome, <strong>{registeredInfo.title}</strong>! Your independent applicant account (
              <strong>{registeredInfo.email}</strong>) is ready. Sign in using your email and
              password on the login page to open your portal.
            </div>
          ) : (
            <div className="auth-glass-alert auth-glass-alert--success" role="status">
              <strong>{registeredInfo.title}</strong> has been registered and is now{" "}
              <strong>awaiting verification</strong>. You can sign in right away as{" "}
              <strong>{registeredInfo.email}</strong> to check review updates or refine your details.
            </div>
          )}
          <Link
            className="auth-glass-submit"
            to="/login"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              textDecoration: "none",
            }}
          >
            {registeredInfo.kind === "independent"
              ? "Sign In to Student Portal"
              : "Sign In to Check Status"}
          </Link>
        </div>
      ) : (
        <>
          <div
            className="auth-type-switch auth-type-switch--three"
            role="tablist"
            aria-label="Registration account type"
          >
            <button
              type="button"
              role="tab"
              aria-selected={kind === "independent"}
              className={`auth-type-switch__btn ${kind === "independent" ? "is-active" : ""}`}
              onClick={() => handleSelectKind("independent")}
            >
              <span>Create Independent Account</span>
              <span className="auth-type-switch__sub">
                Not registered through a university
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kind === "university"}
              className={`auth-type-switch__btn ${kind === "university" ? "is-active" : ""}`}
              onClick={() => handleSelectKind("university")}
            >
              <span>University / College</span>
              <span className="auth-type-switch__sub">Campus coordinators</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kind === "organization"}
              className={`auth-type-switch__btn ${kind === "organization" ? "is-active" : ""}`}
              onClick={() => handleSelectKind("organization")}
            >
              <span>Host Employer / Company</span>
              <span className="auth-type-switch__sub">Organizations &amp; mentors</span>
            </button>
          </div>

          {kind === "independent" ? (
            <form className="auth-glass-form" onSubmit={handleIndependentSubmit}>
              <div className="auth-info-note">
                <strong>Create Independent Account</strong> — for individuals who are not registered
                through a university. After signing up, use the same Sign In page with your email
                and password.
              </div>

              <div className="auth-glass-grid">
                <div className="auth-glass-field">
                  <label htmlFor="ind-full-name">Full Name</label>
                  <input
                    id="ind-full-name"
                    type="text"
                    required
                    minLength={2}
                    placeholder="Dawit Bekele"
                    value={indFullName}
                    onChange={(e) => setIndFullName(e.target.value)}
                  />
                </div>

                <div className="auth-glass-field">
                  <label htmlFor="ind-phone">Phone (optional)</label>
                  <input
                    id="ind-phone"
                    type="text"
                    placeholder="+251 911 223344"
                    value={indPhone}
                    onChange={(e) => setIndPhone(e.target.value)}
                  />
                </div>

                <div className="auth-glass-field auth-glass-grid__full">
                  <label htmlFor="ind-email">Email</label>
                  <input
                    id="ind-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={indEmail}
                    onChange={(e) => setIndEmail(e.target.value)}
                  />
                </div>

                <PasswordInput
                  id="ind-password"
                  label="Choose Password (minimum 8 characters)"
                  value={indPassword}
                  onChange={setIndPassword}
                  autoComplete="new-password"
                />

                <PasswordInput
                  id="ind-confirm-password"
                  label="Confirm Password"
                  value={indConfirmPassword}
                  onChange={setIndConfirmPassword}
                  autoComplete="new-password"
                />
              </div>

              <button className="auth-glass-submit" type="submit" disabled={submitting}>
                {submitting ? "Creating account..." : "Create Independent Account"}
              </button>
            </form>
          ) : (
            <form className="auth-glass-form" onSubmit={handleSubmit}>
              <div className="auth-section-label">
                {kind === "university" ? "University Details" : "Employer / Organization Details"}
              </div>

            <div className="auth-glass-grid">
              <div className="auth-glass-field">
                <label htmlFor="reg-inst-name">Official Name</label>
                <input
                  id="reg-inst-name"
                  type="text"
                  required
                  minLength={2}
                  placeholder={
                    kind === "university" ? "Addis Technical University" : "Horizon Software Labs"
                  }
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="auth-glass-field">
                <label htmlFor="reg-inst-no">
                  {kind === "university"
                    ? "Accreditation / Registration Number"
                    : "Business Registration Number"}
                </label>
                <input
                  id="reg-inst-no"
                  type="text"
                  required
                  minLength={2}
                  placeholder={kind === "university" ? "EDU-2026-001" : "BUS-99402"}
                  value={registrationNo}
                  onChange={(e) => setRegistrationNo(e.target.value)}
                />
              </div>

              <div className="auth-glass-field">
                <label htmlFor="reg-inst-country">Country</label>
                <input
                  id="reg-inst-country"
                  type="text"
                  required
                  minLength={2}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                />
              </div>

              <div className="auth-glass-field">
                <label htmlFor="reg-inst-city">City</label>
                <input
                  id="reg-inst-city"
                  type="text"
                  required
                  minLength={2}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>

              <div className="auth-glass-field">
                <label htmlFor="reg-inst-email">Official Contact Email</label>
                <input
                  id="reg-inst-email"
                  type="email"
                  required
                  placeholder="office@institution.edu"
                  value={officialEmail}
                  onChange={(e) => setOfficialEmail(e.target.value)}
                />
              </div>

              <div className="auth-glass-field">
                <label htmlFor="reg-inst-phone">Phone</label>
                <input
                  id="reg-inst-phone"
                  type="text"
                  required
                  minLength={3}
                  placeholder="+251 11 000 0000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div className="auth-glass-field">
                <label htmlFor="reg-inst-website">Website (optional)</label>
                <input
                  id="reg-inst-website"
                  type="url"
                  placeholder="https://institution.edu"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              {kind === "organization" && (
                <div className="auth-glass-field">
                  <label htmlFor="reg-org-industry">Industry (optional)</label>
                  <input
                    id="reg-org-industry"
                    type="text"
                    placeholder="Technology, Engineering, Healthcare"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                  />
                </div>
              )}

              <div className="auth-glass-field auth-glass-grid__full">
                <label htmlFor="reg-inst-desc">Overview (optional)</label>
                <textarea
                  id="reg-inst-desc"
                  rows={2}
                  placeholder="Brief overview of your internship program or host teams"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </div>

            <div className="auth-section-label">First Administrator Account</div>

            <div className="auth-glass-grid">
              <div className="auth-glass-field">
                <label htmlFor="reg-admin-name">Full Name</label>
                <input
                  id="reg-admin-name"
                  type="text"
                  required
                  minLength={2}
                  placeholder="Dr. Selam Tadesse"
                  value={adminFullName}
                  onChange={(e) => setAdminFullName(e.target.value)}
                />
              </div>

              <div className="auth-glass-field">
                <label htmlFor="reg-admin-position">Position / Title</label>
                <input
                  id="reg-admin-position"
                  type="text"
                  required
                  minLength={2}
                  placeholder={
                    kind === "university" ? "Internship Coordinator" : "Engineering Director"
                  }
                  value={adminPosition}
                  onChange={(e) => setAdminPosition(e.target.value)}
                />
              </div>

              <div className="auth-glass-field auth-glass-grid__full">
                <label htmlFor="reg-admin-email">Administrator Email</label>
                <input
                  id="reg-admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="admin@institution.edu"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                />
              </div>

              <PasswordInput
                id="reg-admin-password"
                label="Choose Password (minimum 8 characters)"
                value={adminPassword}
                onChange={setAdminPassword}
                autoComplete="new-password"
              />

              <PasswordInput
                id="reg-admin-confirm"
                label="Confirm Password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                autoComplete="new-password"
              />
            </div>

              <button className="auth-glass-submit" type="submit" disabled={submitting}>
                {submitting
                  ? "Submitting registration..."
                  : `Submit ${kind === "university" ? "University" : "Employer"} Registration`}
              </button>
            </form>
          )}
        </>
      )}

      <div className="auth-glass-footer">
        <span>
          Already have an account? <Link to="/login">Sign in on the login page</Link>
        </span>
        <span>
          Invited by your university or employer? <Link to="/activate">Activate your account</Link>
        </span>
      </div>
    </AuthGlassLayout>
  );
}
