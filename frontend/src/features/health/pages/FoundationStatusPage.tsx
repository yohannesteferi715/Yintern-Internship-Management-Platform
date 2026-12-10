import { useCallback, useEffect, useState } from "react";
import { ErrorState, LoadingState, StatusBadge } from "../../../components/ui/StateDisplay";
import type { HealthResponse } from "../../../types/api";
import { healthApi } from "../api/healthApi";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; data: HealthResponse };

export function FoundationStatusPage() {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  const loadHealth = useCallback((signal?: AbortSignal) => {
    setState({ status: "loading" });
    healthApi
      .getHealth(signal)
      .then((data) => setState({ status: "success", data }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const message = err instanceof Error ? err.message : "Failed to reach backend API";
        setState({ status: "error", message });
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadHealth(controller.signal);
    return () => controller.abort();
  }, [loadHealth]);

  return (
    <section className="card" aria-labelledby="foundation-heading">
      <h2 id="foundation-heading" style={{ marginTop: 0 }}>
        Platform Foundation Status (V0)
      </h2>
      <p style={{ color: "#475569" }}>
        Verifies connectivity between the React frontend, FastAPI backend, and PostgreSQL database.
      </p>

      {state.status === "loading" && (
        <LoadingState message="Checking API and database health (initial free-tier wake-up may take a moment)..." />
      )}

      {state.status === "error" && (
        <ErrorState message={state.message} onRetry={() => loadHealth()} />
      )}

      {state.status === "success" && (
        <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "0.5rem 1rem", margin: 0 }}>
          <dt style={{ fontWeight: 600 }}>API Status</dt>
          <dd style={{ margin: 0 }}>
            <StatusBadge
              variant={state.data.status === "ok" ? "success" : "warning"}
              label={state.data.status.toUpperCase()}
            />
          </dd>
          <dt style={{ fontWeight: 600 }}>Database</dt>
          <dd style={{ margin: 0 }}>
            <StatusBadge
              variant={state.data.database === "connected" ? "success" : "error"}
              label={state.data.database.toUpperCase()}
            />
          </dd>
          <dt style={{ fontWeight: 600 }}>Environment</dt>
          <dd style={{ margin: 0 }}>{state.data.environment}</dd>
        </dl>
      )}
    </section>
  );
}
