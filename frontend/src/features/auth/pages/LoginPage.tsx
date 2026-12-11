import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { getPortalPathForRole } from "../../../types/api";
import { AuthGlassLayout } from "../components/AuthGlassLayout";
import { PasswordInput } from "../components/PasswordInput";
import { useAuth } from "../context/AuthContext";

export function LoginPage() {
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
      const signedInUser = await signIn({ email, password }, "member");
      navigate(getPortalPathForRole(signedInUser.role), { replace: true });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthGlassLayout title="Login">
      {errorMessage && (
        <div className="auth-glass-alert auth-glass-alert--error" role="alert">
          {errorMessage}
        </div>
      )}

      <form className="auth-glass-form" onSubmit={handleSubmit}>
        <div className="auth-glass-field">
          <label htmlFor="login-email">Email</label>
          <input
            id="login-email"
            type="email"
            placeholder="name@example.com"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <PasswordInput
          id="login-password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />

        <div className="auth-inline-link-row">
          <Link className="auth-glass-link" to="/reset-password">
            Forgot Password?
          </Link>
        </div>

        <button className="auth-glass-submit" type="submit" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>

      <div className="auth-glass-footer">
        <span>
          Not registered through a university?{" "}
          <Link to="/register?type=independent">Create Independent Account</Link>
        </span>
        <span>
          Registered by an administrator?{" "}
          <Link to="/activate">Activate your account</Link>
        </span>
        <span>
          Onboarding a university or employer?{" "}
          <Link to="/register?type=university">Register your institution</Link>
        </span>
      </div>
    </AuthGlassLayout>
  );
}
