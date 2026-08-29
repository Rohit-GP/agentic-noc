import {
  Network,
  Server,
  Flame,
  Search,
  ShieldCheck,
  ArrowRight
} from "lucide-react";

const nodes = [
  {
    title: "START",
    subtitle: "",
    type: "start"
  },
  {
    title: "Supervisor Agent",
    subtitle: "Orchestrator",
    icon: ShieldCheck
  },
  {
    title: "Network Agent",
    subtitle: "Connectivity",
    icon: Network
  },
  {
    title: "System Agent",
    subtitle: "System Health",
    icon: Server
  },
  {
    title: "Application Agent",
    subtitle: "App Performance",
    icon: Flame
  },
  {
    title: "Evidence Analyzer",
    subtitle: "Correlation",
    icon: Search
  },
  {
    title: "Supervisor Agent",
    subtitle: "Synthesis",
    icon: ShieldCheck
  },
  {
    title: "END",
    subtitle: "",
    type: "end"
  }
];

export default function LangGraphFlow() {
  return (
    <div className="graph-wrapper">

      <div className="graph-flow">

        {nodes.map((node, index) => {

          const Icon = node.icon;

          return (
            <div
              className="graph-node-wrapper"
              key={`${node.title}-${index}`}
            >

              <div
                className={`graph-node ${
                  node.type || ""
                }`}
              >

                {Icon && (
                  <div className="graph-icon">
                    <Icon size={17} />
                  </div>
                )}

                <div>
                  <strong>{node.title}</strong>

                  {node.subtitle && (
                    <span>
                      {node.subtitle}
                    </span>
                  )}
                </div>

              </div>

              {index < nodes.length - 1 && (
                <ArrowRight
                  className="graph-arrow"
                  size={18}
                />
              )}

            </div>
          );
        })}

      </div>

      <button className="graph-button">
        View Full Graph ↗
      </button>

    </div>
  );
}