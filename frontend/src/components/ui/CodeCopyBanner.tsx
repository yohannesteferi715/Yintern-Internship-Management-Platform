import { useState } from "react";
import type { CodePurpose } from "../../types/api";

export interface OneTimeCodeNotice {
  email: string;
  purpose: CodePurpose;
  code: string;
  expiresAt: string;
}

interface CodeCopyBannerProps {
  notice: OneTimeCodeNotice;
  onDismiss: () => void;
}

/**
 * Shared one-time activation or password-reset code banner with Copy control.
 */
export function CodeCopyBanner({ notice, onDismiss }: CodeCopyBannerProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(notice.code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="code-banner" role="status" aria-live="polite">
      <strong>
        One-Time {notice.purpose === "ACTIVATION" ? "Activation" : "Password Reset"} Code for{" "}
        {notice.email}
      </strong>
      <div className="form-row" style={{ alignItems: "center" }}>
        <span className="code-banner__value">{notice.code}</span>
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => void handleCopy()}>
          {copied ? "Copied!" : "Copy Code"}
        </button>
        <button type="button" className="btn btn--secondary btn--sm" onClick={onDismiss}>
          Dismiss
        </button>
      </div>
      <span className="muted">
        Shown once for security. Share this code directly with the member. Expires:{" "}
        {new Date(notice.expiresAt).toLocaleString()}
      </span>
    </section>
  );
}
