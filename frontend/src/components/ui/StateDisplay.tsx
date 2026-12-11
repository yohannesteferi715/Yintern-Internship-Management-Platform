import type { ReactNode } from "react";

interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = "Loading..." }: LoadingStateProps) {
  return (
    <div className="state-box" role="status" aria-live="polite">
      {message}
    </div>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div className="state-box state-box--error" role="alert">
      <p style={{ margin: 0 }}>{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} style={{ marginTop: "0.75rem" }}>
          Retry
        </button>
      )}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="state-box">
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      {description && <p style={{ marginBottom: action ? "0.75rem" : 0 }}>{description}</p>}
      {action}
    </div>
  );
}

interface StatusBadgeProps {
  variant: "success" | "warning" | "error";
  label: string;
}

export function StatusBadge({ variant, label }: StatusBadgeProps) {
  return <span className={`status-badge status-badge--${variant}`}>{label}</span>;
}
