import { useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { getPortalPathForRole } from "../../../types/api";
import { AuthGlassLayout } from "../../auth/components/AuthGlassLayout";
import { PasswordInput } from "../../auth/components/PasswordInput";
import { useAuth } from "../../auth/context/AuthContext";
import { institutionApi } from "../api/institutionApi";

type RegisterKind = "university" | "organization";

export function RegisterInstitutionPage() {
  const { user, isAuthenticated } = useAuth();
  const [searchParams] = useSearchParams();
  const initialKind: RegisterKind =
    searchParams.get("type") === "organization" ? "organization" : "university";

  const [kind, setKind] = useState<RegisterKind>(initialKind);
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
    institutionName: string;
    adminEmail: string;
  } | null>(null);

  if (isAuthenticated && user) {
    return <Navigate to={getPortalPathForRole(user.role)} replace />;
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
          institutionName: res.university.name,
          adminEmail: res.admin_user.email,
        });
      } else {
        const res = await institutionApi.registerOrganization({
          ...commonPayload,
          industry: industry.trim() ? industry.trim() : null,
        });
        setRegisteredInfo({
          institutionName: res.organization.name,
          adminEmail: res.admin_user.email,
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
      title="Institution Registration"
      subtitle="Onboard your university or host organization on Yintren"
      wide
    >
      {errorMessage && (
        <div className="auth-glass-alert auth-glass-alert--error" role="alert">
          {errorMessage}
        </div>
      )}

      {registeredInfo ? (
        <div className="auth-glass-form">
          <div className="auth-glass-alert auth-glass-alert--success" role="status">
            <strong>{registeredInfo.institutionName}</strong> has been registered and is now{" "}
            <strong>awaiting verification</strong>. You can sign in right away as{" "}
            <strong>{registeredInfo.adminEmail}</strong> to check review updates or refine your
            organization details.
          </div>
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
            Sign In to Check Status
          </Link>
        </div>
      ) : (
        <>
          <div className="auth-type-switch" role="tablist" aria-label="Institution type">
            <button
              type="button"
              role="tab"
              aria-selected={kind === "university"}
              className={`auth-type-switch__btn ${kind === "university" ? "is-active" : ""}`}
              onClick={() => {
                setKind("university");
                setErrorMessage(null);
              }}
            >
              University / College
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kind === "organization"}
              className={`auth-type-switch__btn ${kind === "organization" ? "is-active" : ""}`}
              onClick={() => {
                setKind("organization");
                setErrorMessage(null);
              }}
            >
              Host Employer / Company
            </button>
          </div>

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
        </>
      )}

      <div className="auth-glass-footer">
        <span>
          Already registered or verified? <Link to="/login">Sign in to your portal</Link>
        </span>
      </div>
    </AuthGlassLayout>
  );
}
