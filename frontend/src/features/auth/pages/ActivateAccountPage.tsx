import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { authApi } from "../api/authApi";
import { AuthGlassLayout } from "../components/AuthGlassLayout";
import { PasswordInput } from "../components/PasswordInput";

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
    <AuthGlassLayout
      title={isReset ? "Reset Password" : "Activate Account"}
      subtitle={
        isReset
          ? "Enter your e-mail and the XXXX-XXXX reset code issued by your administrator."
          : "Enter your registered e-mail, the XXXX-XXXX activation code from your administrator, and choose a password."
      }
    >
      {errorMessage && (
        <div className="auth-glass-alert auth-glass-alert--error" role="alert">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="auth-glass-alert auth-glass-alert--success" role="status">
          <p style={{ margin: 0 }}>{successMessage}</p>
          <p style={{ margin: "0.45rem 0 0" }}>
            <Link to="/login">Proceed to Sign in</Link>
          </p>
        </div>
      )}

      <form className="auth-glass-form" onSubmit={handleSubmit}>
        <div className="auth-glass-field">
          <label htmlFor="code-email">Email</label>
          <input
            id="code-email"
            type="email"
            placeholder="name@institution.edu"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="auth-glass-field">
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

        <PasswordInput
          id="code-new-password"
          label="New Password (minimum 8 characters)"
          value={newPassword}
          onChange={setNewPassword}
          autoComplete="new-password"
          minLength={8}
        />

        <PasswordInput
          id="code-confirm-password"
          label="Confirm New Password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          autoComplete="new-password"
          minLength={8}
        />

        <button className="auth-glass-submit" type="submit" disabled={submitting}>
          {submitting
            ? "Submitting..."
            : isReset
              ? "Reset Password"
              : "Activate Account"}
        </button>
      </form>

      <div className="auth-glass-footer">
        <Link to="/login">Back to Sign in</Link>
        {!isReset && (
          <span>
            Already active and forgot password?{" "}
            <Link to="/reset-password">Use a reset code</Link>
          </span>
        )}
      </div>
    </AuthGlassLayout>
  );
}
