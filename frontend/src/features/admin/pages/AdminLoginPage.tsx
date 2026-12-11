import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { getPortalPathForRole } from "../../../types/api";
import { AuthGlassLayout } from "../../auth/components/AuthGlassLayout";
import { PasswordInput } from "../../auth/components/PasswordInput";
import { useAuth } from "../../auth/context/AuthContext";

export function AdminLoginPage() {
  const { user, isAuthenticated, signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated && user) {
    return <Navigate to={getPortalPathForRole(user.role)} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const signedInUser = await signIn({ email, password }, "admin");
      navigate(getPortalPathForRole(signedInUser.role), { replace: true });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Administrator login failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthGlassLayout
      title="Administrator Sign-In"
      subtitle="Dedicated portal for verifying universities, host organizations, and governing platform access."
      hidePublicNav
    >
      {errorMessage && (
        <div className="auth-glass-alert auth-glass-alert--error" role="alert">
          {errorMessage}
        </div>
      )}

      <form className="auth-glass-form" onSubmit={handleSubmit}>
        <div className="auth-glass-field">
          <label htmlFor="admin-login-email">Administrator Email</label>
          <input
            id="admin-login-email"
            type="email"
            placeholder="admin@platform.org"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <PasswordInput
          id="admin-login-password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />

        <div className="auth-inline-link-row">
          <Link className="auth-glass-link" to="/reset-password">
            Have a reset code?
          </Link>
        </div>

        <button className="auth-glass-submit" type="submit" disabled={submitting}>
          {submitting ? "Verifying access..." : "Sign In to Admin Portal"}
        </button>
      </form>

      <div className="auth-glass-footer">
        <span>
          Students, universities, and host employers? <Link to="/login">Use Member Login</Link>
        </span>
      </div>
    </AuthGlassLayout>
  );
}
