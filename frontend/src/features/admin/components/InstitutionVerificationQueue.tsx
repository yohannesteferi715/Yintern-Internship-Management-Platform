import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
} from "../../../components/ui/StateDisplay";
import type {
  InstitutionStatus,
  InstitutionType,
  InstitutionVerificationItem,
  VerificationDecision,
} from "../../../types/api";
import { institutionApi } from "../../institutions/api/institutionApi";
import { getInstitutionStatusMeta } from "../../institutions/components/InstitutionProfileSection";

interface PendingReview {
  item: InstitutionVerificationItem;
  decision: VerificationDecision;
}

/**
 * Super Admin verification queue for self-registered Universities and Organizations (FR-INS-05, FR-INS-09).
 */
export function InstitutionVerificationQueue() {
  const [items, setItems] = useState<InstitutionVerificationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [typeFilter, setTypeFilter] = useState<InstitutionType | "">("");
  const [statusFilter, setStatusFilter] = useState<InstitutionStatus | "">("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [pendingReview, setPendingReview] = useState<PendingReview | null>(null);
  const [reviewReason, setReviewReason] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadQueue = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await institutionApi.listVerificationQueue(
          {
            institutionType: typeFilter || undefined,
            status: statusFilter || undefined,
            search,
            pageSize: 50,
          },
          signal
        );
        setItems(res.items);
        setTotal(res.total);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load institution verification queue."
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [typeFilter, statusFilter, search]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadQueue(controller.signal);
    return () => controller.abort();
  }, [loadQueue]);

  async function handleConfirmReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingReview) {
      return;
    }
    setErrorMessage(null);
    setSubmittingReview(true);
    try {
      await institutionApi.reviewInstitution(
        pendingReview.item.institution_type,
        pendingReview.item.id,
        {
          decision: pendingReview.decision,
          reason: reviewReason.trim() ? reviewReason.trim() : null,
        }
      );
      setPendingReview(null);
      setReviewReason("");
      await loadQueue();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to submit review decision.");
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <section className="card" aria-labelledby="inst-queue-heading">
      <div
        className="form-row"
        style={{ justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}
      >
        <div>
          <h3 id="inst-queue-heading" style={{ margin: 0 }}>
            Institution Verification Queue ({total})
          </h3>
          <p className="muted" style={{ margin: "0.2rem 0 0" }}>
            Review submitted universities and host organizations before granting operational access.
          </p>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="inst-search">Search</label>
            <input
              id="inst-search"
              type="text"
              placeholder="Name, registration #, city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="field" style={{ maxWidth: "175px" }}>
            <label htmlFor="inst-type-filter">Type</label>
            <select
              id="inst-type-filter"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as InstitutionType | "")}
            >
              <option value="">All Types</option>
              <option value="UNIVERSITY">Universities</option>
              <option value="ORGANIZATION">Organizations</option>
            </select>
          </div>
          <div className="field" style={{ maxWidth: "195px" }}>
            <label htmlFor="inst-status-filter">Status</label>
            <select
              id="inst-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as InstitutionStatus | "")}
            >
              <option value="">All Statuses</option>
              <option value="PENDING_VERIFICATION">Pending Verification</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
        </div>
      </div>

      {errorMessage && <ErrorState message={errorMessage} onRetry={() => void loadQueue()} />}

      {pendingReview && (
        <form
          className={`portal-banner ${
            pendingReview.decision === "REJECT" ? "portal-banner--error" : "portal-banner--success"
          }`}
          style={{ marginBottom: "1rem" }}
          onSubmit={handleConfirmReview}
        >
          <strong>
            {pendingReview.decision === "APPROVE" ? "Approve" : "Reject"}{" "}
            {pendingReview.item.name} ({pendingReview.item.registration_no})
          </strong>
          {pendingReview.item.duplicate_warnings.length > 0 && (
            <span>
              Warning: Matches existing record(s) — verify carefully before approving.
            </span>
          )}
          <div className="form-row" style={{ marginTop: "0.35rem" }}>
            <div className="field">
              <label htmlFor="review-reason-input">
                {pendingReview.decision === "REJECT"
                  ? "Rejection Reason (required)"
                  : "Verification Note (optional)"}
              </label>
              <input
                id="review-reason-input"
                type="text"
                required={pendingReview.decision === "REJECT"}
                minLength={pendingReview.decision === "REJECT" ? 3 : undefined}
                placeholder={
                  pendingReview.decision === "REJECT"
                    ? "Explain what must be corrected before resubmission..."
                    : "Optional approval note..."
                }
                value={reviewReason}
                onChange={(e) => setReviewReason(e.target.value)}
              />
            </div>
            <div className="actions-cell">
              <button
                className={`btn ${
                  pendingReview.decision === "APPROVE" ? "btn--primary" : "btn--danger"
                }`}
                type="submit"
                disabled={submittingReview}
              >
                {submittingReview
                  ? "Submitting..."
                  : pendingReview.decision === "APPROVE"
                    ? "Confirm Approval"
                    : "Confirm Rejection"}
              </button>
              <button
                className="btn btn--secondary"
                type="button"
                onClick={() => {
                  setPendingReview(null);
                  setReviewReason("");
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {loading && items.length === 0 ? (
        <LoadingState message="Loading verification queue..." />
      ) : items.length === 0 ? (
        <EmptyState
          title="No institution submissions match your filters"
          description="Registered universities and organizations awaiting review will appear here."
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Institution</th>
                <th>Registration &amp; Contact</th>
                <th>First Administrator</th>
                <th>Status &amp; Review</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const statusMeta = getInstitutionStatusMeta(item.status);
                return (
                  <tr key={`${item.institution_type}-${item.id}`}>
                    <td>
                      <strong>{item.name}</strong>
                      <div className="muted">
                        {item.institution_type === "UNIVERSITY" ? "University" : "Host Organization"}
                        {item.industry ? ` · ${item.industry}` : ""} · {item.city}, {item.country}
                      </div>
                      {item.duplicate_warnings.length > 0 && (
                        <div className="warning-pill">
                          Duplicate match warning:{" "}
                          {item.duplicate_warnings
                            .map(
                              (w) =>
                                `${w.name} (${w.registration_no} — matched ${w.matched_on.join(" & ")})`
                            )
                            .join("; ")}
                        </div>
                      )}
                    </td>
                    <td>
                      <div>
                        <strong>{item.registration_no}</strong>
                      </div>
                      <div className="muted">{item.official_email}</div>
                      <div className="muted">{item.phone}</div>
                      {item.website && (
                        <div>
                          <a href={item.website} target="_blank" rel="noreferrer">
                            {item.website}
                          </a>
                        </div>
                      )}
                    </td>
                    <td>
                      {item.primary_admin ? (
                        <>
                          <div>
                            <strong>{item.primary_admin.full_name}</strong>
                          </div>
                          {item.primary_admin.position && (
                            <div className="muted">{item.primary_admin.position}</div>
                          )}
                          <div className="muted">{item.primary_admin.email}</div>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
                      <div className="muted" style={{ marginTop: "0.3rem" }}>
                        Submitted {new Date(item.submitted_at).toLocaleDateString()}
                      </div>
                      {item.review_reason && (
                        <div className="muted" style={{ marginTop: "0.2rem" }}>
                          Note: {item.review_reason}
                        </div>
                      )}
                    </td>
                    <td>
                      {item.status === "PENDING_VERIFICATION" ? (
                        <div className="actions-cell">
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() => {
                              setPendingReview({ item, decision: "APPROVE" });
                              setReviewReason("");
                            }}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn--danger btn--sm"
                            onClick={() => {
                              setPendingReview({ item, decision: "REJECT" });
                              setReviewReason("");
                            }}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="muted">Reviewed</span>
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
