import {
  Network,
  Server,
  Flame,
  Search,
  ShieldCheck,
  Bot
} from "lucide-react";

const icons = {
  network: Network,
  system: Server,
  application: Flame,
  evidence: Search,
  supervisor: ShieldCheck
};

export default function AgentExecution({ agents }) {

  if (!agents || agents.length === 0) {
    return <div className="empty-state">No probes have reported yet.</div>;
  }

  return (
    <div className="agent-execution">

      {agents.map((agent) => {

        const Icon = icons[agent.type] || Bot;

        return (
          <div
            className={`agent-row status-${agent.status.toLowerCase().replace(/\s+/g, "-")}`}
            key={agent.name}
          >

            <div className={`agent-type-icon ${agent.type}`}>
              <Icon size={19} />
            </div>

            <div className="agent-main">

              <div className="agent-title-line">

                <strong>
                  {agent.name}
                </strong>

                <span className="completed-badge">
                  {agent.status}
                </span>

              </div>

              <div className="agent-description">
                {agent.description}
              </div>

            </div>

            <div className="agent-meta">

              <div>
                <span>Started</span>
                <strong>{agent.started}</strong>
              </div>

              <div>
                <span>Duration</span>
                <strong>{agent.duration}</strong>
              </div>

            </div>

          </div>
        );
      })}

    </div>
  );
}
