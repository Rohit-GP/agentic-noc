import {
  LayoutDashboard,
  Activity,
  AlertTriangle,
  GitPullRequest,
  History,
  FileText,
  Bot,
  Settings,
  ChevronUp
} from "lucide-react";

const menuItems = [
  {
    label: "Dashboard",
    icon: LayoutDashboard
  },
  {
    label: "Diagnoses",
    icon: Activity,
    active: true
  },
  {
    label: "Incidents",
    icon: AlertTriangle
  },
  {
    label: "Remediation (HITL)",
    icon: GitPullRequest
  },
  {
    label: "History",
    icon: History
  },
  {
    label: "Reports",
    icon: FileText
  },
  {
    label: "Agents",
    icon: Bot
  },
  {
    label: "Settings",
    icon: Settings
  }
];

const agents = [
  "Network Agent",
  "System Agent",
  "Application Agent",
  "Evidence Analyzer",
  "Supervisor Agent",
  "Remediation Agent"
];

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
        {menuItems.map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.label}
              className={`nav-item ${
                item.active ? "active" : ""
              }`}
            >
              <Icon size={18} strokeWidth={1.8} />

              <span>{item.label}</span>
            </div>
          );
        })}
      </nav>

      <div className="agent-panel">

        <div className="agent-panel-header">
          <span>AGENTS</span>

          <div className="online-count">
            <span className="online-dot" />
            6 Online

            <ChevronUp size={15} />
          </div>
        </div>

        <div className="agent-list">
          {agents.map((agent) => (
            <div
              className="sidebar-agent"
              key={agent}
            >
              <span className="agent-online-dot" />

              <span>{agent}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="sidebar-footer">
        <div>InfraPilot v1.0</div>
        <div>© 2025 InfraPilot Team</div>
      </div>

    </aside>
  );
}