import type {
  SecOpsCase,
  SecurityEvent,
  ThreatGraphEdge,
  ThreatGraphNode,
  ThreatRule,
} from "@/lib/types";

function severityToGraphRisk(
  severity: string
): "low" | "medium" | "high" | "critical" {
  switch (severity) {
    case "CRITICAL":
      return "critical";
    case "HIGH":
      return "high";
    case "MEDIUM":
      return "medium";
    default:
      return "low";
  }
}

export function buildThreatGraph(
  cases: SecOpsCase[],
  rules: ThreatRule[],
  events: SecurityEvent[]
): { nodes: ThreatGraphNode[]; edges: ThreatGraphEdge[] } {
  const nodeMap = new Map<string, ThreatGraphNode>();
  const edgeSet = new Set<string>();
  const edges: ThreatGraphEdge[] = [];

  const upsertNode = (node: ThreatGraphNode) => {
    const existing = nodeMap.get(node.id);
    if (!existing) {
      nodeMap.set(node.id, node);
      return;
    }
    const rank = { low: 1, medium: 2, high: 3, critical: 4 };
    if (rank[node.risk] > rank[existing.risk]) {
      nodeMap.set(node.id, { ...existing, risk: node.risk });
    }
  };

  const addEdge = (from: string, to: string, relation: string) => {
    if (from === to) return;
    const key = `${from}|${to}|${relation}`;
    if (edgeSet.has(key)) return;
    edgeSet.add(key);
    edges.push({ from, to, relation });
  };

  // 1. Add cases & linked entities (indicator, source IP, device, linked accounts)
  for (const c of cases.slice(0, 8)) {
    const caseNodeId = `case:${c.id}`;
    upsertNode({
      id: caseNodeId,
      label: c.id.replace(/^case_/, "Case "),
      nodeType: "case",
      risk: severityToGraphRisk(c.severity),
    });

    if (c.indicatorValue) {
      const indType: ThreatGraphNode["nodeType"] =
        c.indicatorType === "domain"
          ? "domain"
          : c.indicatorType === "ip"
            ? "ip"
            : "account";
      const indNodeId = `${indType}:${c.indicatorValue}`;
      upsertNode({
        id: indNodeId,
        label: c.indicatorValue,
        nodeType: indType,
        risk: severityToGraphRisk(c.severity),
      });
      addEdge(caseNodeId, indNodeId, "chỉ dấu chính");
    }

    if (c.sourceIp) {
      const ipId = `ip:${c.sourceIp}`;
      upsertNode({
        id: ipId,
        label: c.sourceIp,
        nodeType: "ip",
        risk: c.severity === "CRITICAL" ? "high" : "medium",
      });
      addEdge(caseNodeId, ipId, "nguồn IP");
    }

    if (c.deviceFingerprint) {
      const devId = `device:${c.deviceFingerprint}`;
      upsertNode({
        id: devId,
        label: c.deviceFingerprint,
        nodeType: "device",
        risk: "medium",
      });
      addEdge(caseNodeId, devId, "thiết bị");
    }

    for (const acc of c.linkedAccounts.slice(0, 4)) {
      const accId = `account:${acc}`;
      upsertNode({
        id: accId,
        label: acc,
        nodeType: "account",
        risk: acc.includes("@") ? "low" : severityToGraphRisk(c.severity),
      });
      addEdge(caseNodeId, accId, acc.includes("@") ? "nạn nhân/báo cáo" : "tài khoản liên đới");
    }
  }

  // 2. Add rules and link them to source cases and blocked indicators
  for (const r of rules.slice(0, 10)) {
    const ruleNodeId = `rule:${r.id}`;
    upsertNode({
      id: ruleNodeId,
      label: `Luật: ${r.pattern.slice(0, 26)}`,
      nodeType: "rule",
      risk: r.status === "ACTIVE" ? severityToGraphRisk(r.severity) : "low",
    });

    const targetType: ThreatGraphNode["nodeType"] =
      r.ruleType === "domain"
        ? "domain"
        : r.ruleType === "ip"
          ? "ip"
          : "account";
    const targetNodeId = `${targetType}:${r.pattern}`;
    upsertNode({
      id: targetNodeId,
      label: r.pattern,
      nodeType: targetType,
      risk: severityToGraphRisk(r.severity),
    });
    addEdge(ruleNodeId, targetNodeId, r.status === "ACTIVE" ? "đang chặn" : "đang tắt");

    if (r.sourceCaseId) {
      const sourceCaseNodeId = `case:${r.sourceCaseId}`;
      if (nodeMap.has(sourceCaseNodeId)) {
        addEdge(sourceCaseNodeId, ruleNodeId, "phát hành luật");
      }
    }
  }

  // 3. Connect recent high/critical security events' source IPs if linked to existing nodes
  for (const evt of events.slice(0, 12)) {
    if (evt.severity === "INFO") continue;
    const ipId = `ip:${evt.sourceIp}`;
    if (nodeMap.has(ipId) && evt.actorEmail) {
      const actorId = `account:${evt.actorEmail}`;
      upsertNode({
        id: actorId,
        label: evt.actorEmail,
        nodeType: "account",
        risk: "low",
      });
      addEdge(ipId, actorId, evt.blocked ? "bị chặn truy cập" : "tương tác");
    }
  }

  return {
    nodes: Array.from(nodeMap.values()),
    edges,
  };
}
