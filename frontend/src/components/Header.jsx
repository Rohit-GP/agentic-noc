import { useEffect, useState } from "react";
import { ArrowLeft, ChevronDown, LogOut } from "lucide-react";
import { API_URL } from "../api/api";

const HEALTH_POLL_MS = 15000;

function initials(name) {
  if (!name) return "?";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

export default function Header({ onLogout, onGoHome, user, title = "Diagnoses" }) {
  // "System Healthy" in the original design had no data behind it - this
  // polls the real GET /health endpoint instead of hardcoding the label.
  const [healthy, setHealthy] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        const res = await fetch(`${API_URL}/health`);
        const data = await res.json();
        if (!cancelled) setHealthy(res.ok && data.status === "ok");
      } catch {
        if (!cancelled) setHealthy(false);
      }
    }

    check();
    const id = setInterval(check, HEALTH_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return (
    <header className="top-header">

      <div className="breadcrumb">
        <button className="header-back-button" type="button" onClick={onGoHome} aria-label="Go to Home">
          <ArrowLeft size={20} />
        </button>
        <span>{title}</span>
      </div>

      <div className="header-right">

        <div className={`system-health ${healthy ? "" : "unhealthy"}`}>
          <span className={`health-dot ${healthy ? "" : "unhealthy"}`} />
          {healthy === null ? "Checking backend..." : healthy ? "Backend Connected" : "Backend Unreachable"}
        </div>

        <div className="profile" onClick={() => setMenuOpen((v) => !v)}>
          <div className="avatar">{initials(user?.name)}</div>
          <ChevronDown size={15} />

          {menuOpen && (
            <div className="profile-menu">
              <div className="profile-menu-info">
                <strong>{user?.name || "Signed in"}</strong>
                <span>{user?.email}</span>
                <span className="profile-role">{user?.role}</span>
              </div>
              <button
                className="profile-menu-logout"
                onClick={(e) => {
                  e.stopPropagation();
                  onLogout();
                }}
              >
                Log out
              </button>
            </div>
          )}
        </div>

        <button className="header-logout-button" type="button" onClick={onLogout} aria-label="Log out" title="Log out">
          <LogOut size={17} />
        </button>

      </div>

    </header>
  );
}
