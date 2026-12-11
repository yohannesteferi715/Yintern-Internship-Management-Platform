import { useEffect, useState } from "react";
import { EmptyState } from "./StateDisplay";

export interface PlannedAction {
  label: string;
  description: string;
}

export interface FutureV0ModuleSpec {
  title: string;
  stageLabel: string;
  srsRefs: string;
  summary: string;
  plannedActions: PlannedAction[];
}

interface PlannedV0ModulePanelProps {
  spec: FutureV0ModuleSpec;
  prerequisiteNotice?: string | null;
  onBackToDashboard: () => void;
}

/**
 * Displays SRS-approved V0 portal modules whose backend stages are not yet implemented.
 * Renders the planned action buttons transparently without fabricating backend data or mocking calls.
 */
export function PlannedV0ModulePanel({
  spec,
  prerequisiteNotice,
  onBackToDashboard,
}: PlannedV0ModulePanelProps) {
  const [selectedNotice, setSelectedNotice] = useState<string | null>(null);

  useEffect(() => {
    setSelectedNotice(null);
  }, [spec.title]);

  return (
    <section className="admin-card" aria-labelledby="future-module-heading">
      <div className="admin-card__header admin-card__header--wrap">
        <div>
          <h2 id="future-module-heading" style={{ margin: 0 }}>
            {spec.title}
          </h2>
          <p className="muted" style={{ margin: "0.25rem 0 0" }}>
            {spec.stageLabel} · SRS Reference: {spec.srsRefs}
          </p>
        </div>
        <div className="actions-cell">
          {spec.plannedActions.map((action) => (
            <button
              key={action.label}
              type="button"
              className="btn btn--secondary btn--sm"
              title={`${action.description} (${spec.stageLabel})`}
              onClick={() =>
                setSelectedNotice(
                  `"${action.label}" is specified in ${spec.srsRefs} (${spec.stageLabel}) and will connect to live backend endpoints once that stage is implemented.`
                )
              }
            >
              {action.label}
            </button>
          ))}
          <button type="button" className="btn btn--primary btn--sm" onClick={onBackToDashboard}>
            Back to Dashboard
          </button>
        </div>
      </div>

      <p style={{ margin: "0 0 1rem", color: "#334155" }}>{spec.summary}</p>

      {prerequisiteNotice && (
        <div className="portal-banner portal-banner--warning" style={{ marginBottom: "1rem" }}>
          <strong>Organization Verification Prerequisite (BR-02)</strong>
          <span>{prerequisiteNotice}</span>
        </div>
      )}

      {selectedNotice && (
        <div className="portal-banner portal-banner--warning" style={{ marginBottom: "1rem" }} role="status">
          <strong>Backend Not Yet Implemented ({spec.stageLabel})</strong>
          <span>{selectedNotice}</span>
        </div>
      )}

      <EmptyState
        title={`Waiting for ${spec.stageLabel} Backend`}
        description="Per V0 sequential stage rules, no placeholder or fabricated records are shown until the backend API for this module is built."
      />
    </section>
  );
}
