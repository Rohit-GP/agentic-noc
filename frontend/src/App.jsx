import { useEffect, useState } from "react";

import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import Login from "./components/Login";
import DiagnosisPage from "./components/DiagnosisPage";
import HomePage from "./components/HomePage";
import HistoryPage from "./components/HistoryPage";

import { hasToken, clearToken, getMe } from "./api/api";

const normalizePath = (pathname) => pathname.replace(/\/+$/, "") || "/";

function App() {
  const [authed, setAuthed] = useState(hasToken());
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(hasToken());
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));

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
        clearToken();
        setAuthed(false);
      })
      .finally(() => setCheckingSession(false));
  }, [authed]);

  function handleLogin() {
    setAuthed(true);
    setCheckingSession(true);
  }

  function handleLogout() {
    clearToken();
    setUser(null);
    setAuthed(false);
    setCheckingSession(false);
  }

  // A 401 from any API call (expired/invalid token) bounces back to login.
  function handleUnauthorized() {
    handleLogout();
  }

  if (!authed) {
    return <Login onLogin={handleLogin} />;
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
  const detailMatch = path.match(/^\/diagnoses\/([^/]+)$/);
  const detailJobId = detailMatch && detailMatch[1] !== "new" ? detailMatch[1] : null;
  const pageTitle = path === "/history" ? "History" : path === "/" ? "Home" : "Diagnoses";
  const page = path === "/"
    ? <HomePage onStartDiagnosis={() => navigate("/diagnoses/new")} />
    : path === "/history"
      ? <HistoryPage user={user} onOpenJob={(jobId) => navigate(`/diagnoses/${jobId}`)} onStartDiagnosis={() => navigate("/diagnoses/new")} onUnauthorized={handleLogout} />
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
