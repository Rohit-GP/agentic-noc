export const diagnosisData = {
  id: "diag_8f3e2a7c",

  target: "example.com",

  status: "Completed",

  startedAt: "10 Aug 2025, 10:15:22 AM",

  duration: "2m 26s",

  overallStatus: {
    value: "Degraded",
    confidence: 87
  },

  rootCause: {
    title: "DNS Resolution Failure",
    confidence: 87,
    impact: "High",
    description:
      "DNS resolution failure for example.com causing increased response time. Multiple DNS queries are timing out."
  },

  mttr: "12 min",

  agentsInvolved: 4,

  agents: [
    {
      name: "Network Agent",
      type: "network",
      status: "Completed",
      description: "Network connectivity to example.com is OK.",
      started: "10:15:23 AM",
      duration: "18s"
    },
    {
      name: "System Agent",
      type: "system",
      status: "Completed",
      description: "System resources are healthy.",
      started: "10:15:23 AM",
      duration: "16s"
    },
    {
      name: "Application Agent",
      type: "application",
      status: "Completed",
      description:
        "Application reachable but experiencing slow response.",
      started: "10:15:23 AM",
      duration: "22s"
    },
    {
      name: "Evidence Analyzer",
      type: "evidence",
      status: "Completed",
      description:
        "Correlated evidence points to DNS resolution failure.",
      started: "10:16:30 AM",
      duration: "40s"
    },
    {
      name: "Supervisor Agent",
      type: "supervisor",
      status: "Completed",
      description:
        "Aggregated results and generated final diagnosis.",
      started: "10:16:30 AM",
      duration: "15s"
    }
  ],

  timeline: [
    {
      title: "Diagnosis Started",
      time: "10:15:22 AM",
      completed: true
    },
    {
      title: "Network Agent Started",
      time: "10:15:23 AM",
      completed: true
    },
    {
      title: "System Agent Started",
      time: "10:15:23 AM",
      completed: true
    },
    {
      title: "Application Agent Started",
      time: "10:15:23 AM",
      completed: true
    },
    {
      title: "Evidence Analysis Started",
      time: "10:16:30 AM",
      completed: true
    },
    {
      title: "Analysis Completed",
      time: "10:17:10 AM",
      completed: true
    },
    {
      title: "Diagnosis Completed",
      time: "10:17:48 AM",
      completed: false
    }
  ],

  nextSteps: [
    "Verify DNS server health and connectivity.",
    "Check for DNS server overload or timeout.",
    "Flush DNS cache on affected systems.",
    "Monitor DNS response time."
  ]
};