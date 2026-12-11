import { useEffect, useState, type FormEvent } from "react";
import { StatusBadge } from "../../../components/ui/StateDisplay";
import type {
  InstitutionProfileFields,
  InstitutionStatus,
  OrganizationPublic,
  UniversityPublic,
} from "../../../types/api";

export interface InstitutionProfileUpdateInput extends InstitutionProfileFields {
  industry?: string | null;
}

interface InstitutionProfileSectionProps {
  kind: "university" | "organization";
  institution: UniversityPublic | OrganizationPublic;
  onSaveProfile: (payload: InstitutionProfileUpdateInput) => Promise<void>;
  onResubmit: (payload: InstitutionProfileUpdateInput) => Promise<void>;
}

export function getInstitutionStatusMeta(status: InstitutionStatus): {
  label: string;
  variant: "success" | "warning" | "error";
} {
  switch (status) {
    case "VERIFIED":
      return { label: "Verified", variant: "success" };
    case "PENDING_VERIFICATION":
      return { label: "Pending Verification", variant: "warning" };
    case "REJECTED":
      return { label: "Rejected", variant: "error" };
  }
}

/**
 * Shared profile editor and verification status panel used by both University and Organization Admins.
 */
export function InstitutionProfileSection({
  kind,
  institution,
  onSaveProfile,
  onResubmit,
}: InstitutionProfileSectionProps) {
  const isOrganization = kind === "organization";
  const orgRecord = isOrganization ? (institution as OrganizationPublic) : null;

  const [name, setName] = useState(institution.name);
  const [country, setCountry] = useState(institution.country);
  const [city, setCity] = useState(institution.city);
  const [officialEmail, setOfficialEmail] = useState(institution.official_email);
  const [phone, setPhone] = useState(institution.phone);
  const [website, setWebsite] = useState(institution.website ?? "");
  const [registrationNo, setRegistrationNo] = useState(institution.registration_no);
  const [industry, setIndustry] = useState(orgRecord?.industry ?? "");
  const [description, setDescription] = useState(institution.description ?? "");

  const [saving, setSaving] = useState(false);
  const [resubmitting, setResubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setName(institution.name);
    setCountry(institution.country);
    setCity(institution.city);
    setOfficialEmail(institution.official_email);
    setPhone(institution.phone);
    setWebsite(institution.website ?? "");
    setRegistrationNo(institution.registration_no);
    setIndustry(isOrganization ? ((institution as OrganizationPublic).industry ?? "") : "");
    setDescription(institution.description ?? "");
  }, [institution, isOrganization]);

  function buildPayload(): InstitutionProfileUpdateInput {
    return {
      name,
      country,
      city,
      official_email: officialEmail,
      phone,
      website: website.trim() ? website.trim() : null,
      registration_no: registrationNo,
      description: description.trim() ? description.trim() : null,
      ...(isOrganization ? { industry: industry.trim() ? industry.trim() : null } : {}),
    };
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFeedback(null);
    setSaving(true);
    try {
      await onSaveProfile(buildPayload());
      setFeedback("Institution profile details updated.");
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to save profile details.");
    } finally {
      setSaving(false);
    }
  }

  async function handleResubmitClick() {
    setFormError(null);
    setFeedback(null);
    setResubmitting(true);
    try {
      await onResubmit(buildPayload());
      setFeedback("Your updated details have been resubmitted for verification.");
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to resubmit registration.");
    } finally {
      setResubmitting(false);
    }
  }

  const statusMeta = getInstitutionStatusMeta(institution.status);
  const entityLabel = isOrganization ? "Organization" : "University";
  const regLabel = isOrganization
    ? "Business Registration Number"
    : "Accreditation / Registration Number";

  return (
    <section className="card" aria-labelledby="institution-profile-heading">
      <div className="form-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 id="institution-profile-heading" style={{ margin: 0 }}>
            {institution.name}
          </h2>
          <p className="muted" style={{ margin: "0.25rem 0 0" }}>
            {entityLabel} Profile &amp; Verification Status
          </p>
        </div>
        <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
      </div>

      {institution.status === "PENDING_VERIFICATION" && (
        <div className="portal-banner portal-banner--warning" style={{ marginTop: "0.95rem" }}>
          <strong>Awaiting Platform Verification</strong>
          <span>
            Your {entityLabel.toLowerCase()} registration is under review. You can refine your
            official profile details below while verification completes.
          </span>
        </div>
      )}

      {institution.status === "REJECTED" && (
        <div className="portal-banner portal-banner--error" style={{ marginTop: "0.95rem" }}>
          <strong>Verification Declined</strong>
          <span>
            Review note: {institution.review_reason ?? "Please review your submitted details."}
          </span>
          <span>
            Update the fields below and click <strong>Save &amp; Resubmit for Review</strong>.
          </span>
        </div>
      )}

      {institution.status === "VERIFIED" && (
        <div className="portal-banner portal-banner--success" style={{ marginTop: "0.95rem" }}>
          <strong>Verified {entityLabel}</strong>
          <span>
            Approved
            {institution.reviewed_at
              ? ` on ${new Date(institution.reviewed_at).toLocaleDateString()}`
              : ""}
            . Full {isOrganization ? "mentor and employer" : "department and academic"} workspace
            tools are unlocked.
          </span>
        </div>
      )}

      {formError && (
        <div className="state-box state-box--error" style={{ marginTop: "0.95rem" }} role="alert">
          {formError}
        </div>
      )}
      {feedback && (
        <div className="state-box state-box--success" style={{ marginTop: "0.95rem" }} role="status">
          {feedback}
        </div>
      )}

      <form className="form-grid" style={{ marginTop: "1rem" }} onSubmit={handleSave}>
        <div className="form-row">
          <div className="field">
            <label htmlFor="inst-edit-name">Official Name</label>
            <input
              id="inst-edit-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inst-edit-reg">{regLabel}</label>
            <input
              id="inst-edit-reg"
              type="text"
              required
              minLength={2}
              value={registrationNo}
              onChange={(e) => setRegistrationNo(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="inst-edit-country">Country</label>
            <input
              id="inst-edit-country"
              type="text"
              required
              minLength={2}
              value={country}
              onChange={(e) => setCountry(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inst-edit-city">City</label>
            <input
              id="inst-edit-city"
              type="text"
              required
              minLength={2}
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="inst-edit-email">Official Email</label>
            <input
              id="inst-edit-email"
              type="email"
              required
              value={officialEmail}
              onChange={(e) => setOfficialEmail(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inst-edit-phone">Phone</label>
            <input
              id="inst-edit-phone"
              type="text"
              required
              minLength={3}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="inst-edit-website">Website (optional)</label>
            <input
              id="inst-edit-website"
              type="url"
              placeholder="https://example.org"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>
          {isOrganization && (
            <div className="field">
              <label htmlFor="inst-edit-industry">Industry (optional)</label>
              <input
                id="inst-edit-industry"
                type="text"
                placeholder="Software, Finance, Healthcare..."
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
              />
            </div>
          )}
        </div>

        <div className="field">
          <label htmlFor="inst-edit-desc">Overview / Description (optional)</label>
          <textarea
            id="inst-edit-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="actions-cell">
          <button
            className="btn btn--primary"
            type="submit"
            disabled={saving || resubmitting}
          >
            {saving ? "Saving..." : "Save Profile Changes"}
          </button>

          {institution.status === "REJECTED" && (
            <button
              className="btn btn--secondary"
              type="button"
              disabled={saving || resubmitting}
              onClick={() => void handleResubmitClick()}
            >
              {resubmitting ? "Resubmitting..." : "Save & Resubmit for Review"}
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
