import { useEffect, useState } from "react";

import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import Login from "./components/Login";
import DiagnosisPage from "./components/DiagnosisPage";

import { hasToken, clearToken, getMe } from "./api/api";

function App() {
  const [authed, setAuthed] = useState(hasToken());
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(hasToken());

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
  }

  function handleLogout() {
    clearToken();
    setUser(null);
    setAuthed(false);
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

  return (
    <div className="app">
      <Sidebar />
      <div className="main-content">
        <Header onLogout={handleLogout} user={user} />
        <DiagnosisPage isAdmin={user?.role === "ADMIN"} onUnauthorized={handleUnauthorized} />
      </div>
    </div>
  );
}

export default App;
