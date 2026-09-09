import { Activity, Clock3, Home, Settings } from "lucide-react";

// Only nav item kept: this SPA has exactly one real view (the diagnosis
// job dashboard). The other items in the original design (Incidents,
// Remediation, History, Reports, Agents, Settings) had no backing route
// or API endpoint, so they've been removed rather than left as dead links.
export default function Sidebar({ path, onNavigate }) {
  const items = [
    { label: "Home", icon: Home, href: "/" },
    { label: "History", icon: Clock3, href: "/history" },
    { label: "Diagnoses", icon: Activity, href: "/diagnoses" },
    { label: "Settings", icon: Settings, href: "/settings" },
  ];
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

      <nav className="main-navigation" aria-label="Primary navigation">
        {items.map(({ label, icon: Icon, href }) => {
          const active = href === "/diagnoses" ? path === "/diagnoses" || /^\/diagnoses\/[^/]+$/.test(path) : href === "/settings" ? path === "/settings" || path.startsWith("/settings/") : path === href;
          return <a className={`nav-item ${active ? "active" : ""}`} href={href} key={href} onClick={(event) => { event.preventDefault(); onNavigate(href); }}><Icon size={18} strokeWidth={1.8} /><span>{label}</span></a>;
        })}
      </nav>

      <div className="sidebar-footer">
        <div>InfraPilot v1.0</div>
        <div>© 2026 InfraPilot Team</div>
      </div>

    </aside>
  );
}
