import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ErrorState } from "../../../components/ui/StateDisplay";
import { getPortalPathForRole } from "../../../types/api";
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
      const signedInUser = await signIn({ email, password });
      navigate(getPortalPathForRole(signedInUser.role), { replace: true });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card auth-card" aria-labelledby="login-heading">
      <h2 id="login-heading" style={{ marginTop: 0 }}>
        Sign In
      </h2>
      <p className="muted">Enter your registered e-mail address and password.</p>

      {errorMessage && (
        <div style={{ marginBottom: "0.9rem" }}>
          <ErrorState message={errorMessage} />
        </div>
      )}

      <form className="form-grid" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="login-email">E-mail</label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <button className="btn btn--primary" type="submit" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign In"}
        </button>
      </form>

      <div style={{ marginTop: "1rem", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
        <Link to="/activate">Activate account with an activation code</Link>
        <Link to="/reset-password">Reset password with an administrator reset code</Link>
      </div>
    </section>
  );
}
