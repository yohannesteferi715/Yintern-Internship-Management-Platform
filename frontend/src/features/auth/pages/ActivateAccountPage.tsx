import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ErrorState } from "../../../components/ui/StateDisplay";
import { authApi } from "../api/authApi";

interface ActivateAccountPageProps {
  mode: "activate" | "reset";
}

export function ActivateAccountPage({ mode }: ActivateAccountPageProps) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isReset = mode === "reset";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (newPassword !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      if (isReset) {
        const result = await authApi.resetPasswordWithCode({
          email,
          code,
          new_password: newPassword,
        });
        setSuccessMessage(result.message);
      } else {
        await authApi.activateAccount({
          email,
          code,
          new_password: newPassword,
        });
        setSuccessMessage("Account activated successfully. You can now sign in.");
      }
      setCode("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Operation failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card auth-card" aria-labelledby="code-auth-heading">
      <h2 id="code-auth-heading" style={{ marginTop: 0 }}>
        {isReset ? "Reset Password with Code" : "Activate Account"}
      </h2>
      <p className="muted">
        {isReset
          ? "Enter your e-mail, the XXXX-XXXX reset code from your administrator, and choose a new password."
          : "Enter your registered e-mail, the XXXX-XXXX activation code from your administrator, and choose a password."}
      </p>

      {errorMessage && (
        <div style={{ marginBottom: "0.9rem" }}>
          <ErrorState message={errorMessage} />
        </div>
      )}

      {successMessage && (
        <div className="state-box state-box--success" style={{ marginBottom: "0.9rem" }} role="status">
          <p style={{ margin: 0 }}>{successMessage}</p>
          <p style={{ margin: "0.5rem 0 0" }}>
            <Link to="/login">Proceed to Sign In</Link>
          </p>
        </div>
      )}

      <form className="form-grid" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="code-email">E-mail</label>
          <input
            id="code-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="code-value">
            {isReset ? "Reset Code (XXXX-XXXX)" : "Activation Code (XXXX-XXXX)"}
          </label>
          <input
            id="code-value"
            type="text"
            placeholder="ABCD-2345"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
        </div>

        <div className="field">
          <label htmlFor="code-new-password">New Password (minimum 8 characters)</label>
          <input
            id="code-new-password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="code-confirm-password">Confirm New Password</label>
          <input
            id="code-confirm-password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>

        <button className="btn btn--primary" type="submit" disabled={submitting}>
          {submitting
            ? "Submitting..."
            : isReset
              ? "Reset Password"
              : "Activate Account"}
        </button>
      </form>

      <div style={{ marginTop: "1rem" }}>
        <Link to="/login">Back to Sign In</Link>
      </div>
    </section>
  );
}
