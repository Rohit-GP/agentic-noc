import { Activity } from "lucide-react";

// Only nav item kept: this SPA has exactly one real view (the diagnosis
// job dashboard). The other items in the original design (Incidents,
// Remediation, History, Reports, Agents, Settings) had no backing route
// or API endpoint, so they've been removed rather than left as dead links.
export default function Sidebar() {
  return (
    <aside className="sidebar">

      <div className="brand">
        <div className="brand-logo">
          <span>✦</span>
        </div>

        <div>
          <div className="brand-name">
            InfraPilot
          </div>

          <div className="brand-subtitle">
            Agentic NOC
          </div>
        </div>
      </div>

      <nav className="main-navigation">
        <div className="nav-item active">
          <Activity size={18} strokeWidth={1.8} />
          <span>Diagnoses</span>
        </div>
      </nav>

      <div className="sidebar-footer">
        <div>InfraPilot v1.0</div>
        <div>© 2025 InfraPilot Team</div>
      </div>

    </aside>
  );
}
