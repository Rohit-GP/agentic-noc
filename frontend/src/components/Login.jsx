import { useState } from "react";
import { login, register, setToken } from "../api/api";

// Every protected endpoint on the real backend requires a Bearer JWT
// (see api/deps.py::get_current_user) - only /health is open - so there's
// no meaningful "skip login" mode against this backend. Registration is
// included here since /api/auth/register is a real, working endpoint that
// was otherwise unused by the frontend.
export default function Login({ onLogin, initialMessage }) {
  const [mode, setMode] = useState("login"); // "login" | "register"

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("USER");

  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await login(email, password);
      const token = res?.access_token;
      if (!token) throw new Error("Login succeeded but no access token was returned.");
      setToken(token);
      onLogin(token);
    } catch (err) {
      setError(err.message || "Login failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      await register(name, email, password, role);
      setInfo("Account created. Sign in below.");
      setMode("login");
    } catch (err) {
      setError(err.message || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="brand" style={{ padding: 0, marginBottom: 22 }}>
          <div className="brand-logo">
            <span>✦</span>
          </div>
          <div>
            <div className="brand-name">InfraPilot</div>
            <div className="brand-subtitle">Agentic NOC</div>
          </div>
        </div>

        {mode === "login" ? (
          <form onSubmit={handleLogin} className="login-form">
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@infrapilot.dev"
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </label>

            {(info || initialMessage) && <div className="login-info">{info || initialMessage}</div>}
            {error && <div className="login-error">{error}</div>}

            <button type="submit" className="primary-button login-submit" disabled={submitting}>
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="login-form">
            <label>
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} required />
            </label>

            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
            </label>

            <label>
              Role
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="USER">User</option>
                <option value="ADMIN">Admin (can approve remediations)</option>
              </select>
            </label>

            {error && <div className="login-error">{error}</div>}

            <button type="submit" className="primary-button login-submit" disabled={submitting}>
              {submitting ? "Creating account..." : "Create account"}
            </button>
          </form>
        )}

        <button
          type="button"
          className="link-button"
          onClick={() => {
            setError(null);
            setMode(mode === "login" ? "register" : "login");
          }}
        >
          {mode === "login" ? "Need an account? Register" : "Already have an account? Sign in"}
        </button>
      </div>
    </div>
  );
}
