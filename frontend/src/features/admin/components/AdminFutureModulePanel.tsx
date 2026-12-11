import { useState } from "react";
import { EmptyState } from "../../../components/ui/StateDisplay";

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

interface AdminFutureModulePanelProps {
  spec: FutureV0ModuleSpec;
  onBackToDashboard: () => void;
}

/**
 * Displays SRS-approved V0 Super Admin views whose backend stages are not yet implemented.
 * Places the corresponding action buttons transparently without mocking backend data.
 */
export function AdminFutureModulePanel({
  spec,
  onBackToDashboard,
}: AdminFutureModulePanelProps) {
  const [selectedNotice, setSelectedNotice] = useState<string | null>(null);

  return (
    <section className="admin-card" aria-labelledby="future-module-heading">
      <div className="admin-card__header">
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
                  `"${action.label}" is defined in ${spec.srsRefs} (${spec.stageLabel}) and will be wired once that backend stage is implemented.`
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

      {selectedNotice && (
        <div className="portal-banner portal-banner--warning" style={{ marginBottom: "1rem" }} role="status">
          <strong>Backend Not Yet Implemented ({spec.stageLabel})</strong>
          <span>{selectedNotice}</span>
        </div>
      )}

      <EmptyState
        title={`Waiting for ${spec.stageLabel} Backend`}
        description="Per V0 sequential stage rules, no placeholder or fabricated records are displayed before the backend endpoints are built."
      />
    </section>
  );
}
