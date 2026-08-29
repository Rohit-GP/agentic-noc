import {
  ArrowLeft,
  Bell,
  ChevronDown
} from "lucide-react";

export default function Header() {
  return (
    <header className="top-header">

      <div className="breadcrumb">

        <ArrowLeft size={20} />

        <span>Diagnoses</span>

        <span className="breadcrumb-slash">
          /
        </span>

        <strong>example.com</strong>

      </div>

      <div className="header-right">

        <div className="system-health">
          <span className="health-dot" />
          System Healthy
        </div>

        <div className="notification">

          <Bell size={20} />

          <span className="notification-count">
            2
          </span>

        </div>

        <div className="profile">

          <div className="avatar">
            AD
          </div>

          <ChevronDown size={15} />

        </div>

      </div>

    </header>
  );
}