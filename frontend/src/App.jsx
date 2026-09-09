import { useEffect, useState } from "react";

import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import Login from "./components/Login";
import DiagnosisPage from "./components/DiagnosisPage";
import HomePage from "./components/HomePage";
import HistoryPage from "./components/HistoryPage";
import SettingsPage from "./components/SettingsPage";

import { hasToken, clearToken, getMe, logout } from "./api/api";

const normalizePath = (pathname) => pathname.replace(/\/+$/, "") || "/";

function App() {
  const [authed, setAuthed] = useState(hasToken());
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(hasToken());
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));
  const [loginMessage, setLoginMessage] = useState("");

  useEffect(() => {
    const onPopState = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // On mount (or right after login), confirm the token is actually valid
  // and fetch the role, since /api/diagnosis-jobs/{id}/approval is
  // admin-only and the dashboard needs to know whether to show it.
  useEffect(() => {
    if (!authed) return;
    getMe()
      .then(setUser)
      .catch(() => {
        handleLogout();
      })
      .finally(() => setCheckingSession(false));
  }, [authed]);

  // Client-side route guard; the API independently rejects non-admin user
  // listing and role changes.
  useEffect(() => {
    if (user && user.role !== "ADMIN" && path === "/settings/users") {
      window.history.replaceState({}, "", "/settings");
      setPath("/settings");
    }
  }, [path, user]);

  function replaceRoute(nextPath) {
    const normalized = normalizePath(nextPath);
    window.history.replaceState({}, "", normalized);
    setPath(normalized);
  }

  // The one logout path for Settings, the header, and expired sessions.
  function handleLogout(message = "") {
    // The API revokes the JWT server-side; clearing immediately also makes
    // logout reliable if the backend is temporarily unreachable.
    logout().catch(() => {});
    clearToken();
    localStorage.removeItem("redirectAfterLogin");
    setUser(null);
    setAuthed(false);
    setCheckingSession(false);
    setLoginMessage(message);
    replaceRoute("/login");
  }

  function handleLogin() {
    // A fresh session always starts at Home, never at the page a previous
    // user happened to be viewing when they logged out.
    localStorage.removeItem("redirectAfterLogin");
    replaceRoute("/");
    setAuthed(true);
    setCheckingSession(true);
  }

  // A 401 from any API call (expired/invalid token) bounces back to login.
  function handleUnauthorized() {
    handleLogout();
  }

  if (!authed) {
    return <Login onLogin={handleLogin} initialMessage={loginMessage} />;
  }

  if (checkingSession) {
    return (
      <div className="login-page">
        <div className="loading-state">Signing you in...</div>
      </div>
    );
  }

  function navigate(nextPath) {
    const normalized = normalizePath(nextPath);
    if (normalized !== path) {
      window.history.pushState({}, "", normalized);
      setPath(normalized);
    }
  }

  const isAdmin = user?.role === "ADMIN";
  const settingsUsersPath = path === "/settings/users";
  const detailMatch = path.match(/^\/diagnoses\/([^/]+)$/);
  const detailJobId = detailMatch && detailMatch[1] !== "new" ? detailMatch[1] : null;
  const pageTitle = path === "/history" ? "History" : path === "/" ? "Home" : path.startsWith("/settings") ? "Settings" : "Diagnoses";
  const page = path === "/"
    ? <HomePage onStartDiagnosis={() => navigate("/diagnoses/new")} />
    : path === "/history"
      ? <HistoryPage user={user} onOpenJob={(jobId) => navigate(`/diagnoses/${jobId}`)} onStartDiagnosis={() => navigate("/diagnoses/new")} onUnauthorized={handleLogout} />
      : path === "/settings" || settingsUsersPath
        ? <SettingsPage path={isAdmin ? path : "/settings"} user={user} onNavigate={navigate} onLogout={handleLogout} onProfileUpdated={setUser} onCredentialsChanged={() => handleLogout("Your email/password was updated. Please log in again.")} onUnauthorized={handleUnauthorized} />
        : <DiagnosisPage key={path} isAdmin={isAdmin} initialJobId={detailJobId} startNew={!detailJobId} onUnauthorized={handleUnauthorized} />;

  return (
    <div className="app">
      <Sidebar path={path} onNavigate={navigate} />
      <div className="main-content">
        <Header title={pageTitle} onGoHome={() => navigate("/")} onLogout={handleLogout} user={user} />
        {page}
      </div>
    </div>
  );
}

export default App;
