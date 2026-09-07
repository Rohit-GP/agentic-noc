import {
  Activity,
  Server,
  Percent,
  Database
} from "lucide-react";

const icons = {
  status: Activity,
  root: Server,
  confidence: Percent,
  evidence: Database
};

export default function StatCard({
  type,
  title,
  value,
  subtitle,
  variant = "",
  status = ""
}) {
  const Icon = icons[type];

  return (
    <div className={`stat-card ${status ? `status-${status.toLowerCase()}` : ""}`}>

      <div className={`stat-icon ${variant}`}>
        <Icon size={27} strokeWidth={1.8} />
      </div>

      <div className="stat-content">

        <div className="stat-title">
          {title}
        </div>

        <div className={`stat-value ${variant}`}>
          {value}
        </div>

        <div className="stat-subtitle">
          {subtitle}
        </div>

      </div>

    </div>
  );
}
