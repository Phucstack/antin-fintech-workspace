"use client";

import React, { useMemo, useState } from "react";
import { Graph, Info } from "@phosphor-icons/react";
import type { ThreatGraphEdge, ThreatGraphNode } from "@/lib/types";

interface ThreatGraphPanelProps {
  nodes: ThreatGraphNode[];
  edges: ThreatGraphEdge[];
}

const NODE_TYPE_META: Record<
  ThreatGraphNode["nodeType"],
  { label: string; column: number; shortCode: string }
> = {
  ip: { label: "Địa chỉ IP", column: 0, shortCode: "IP" },
  device: { label: "Thiết bị", column: 0, shortCode: "DEV" },
  account: { label: "Số tài khoản", column: 1, shortCode: "STK" },
  domain: { label: "Tên miền", column: 1, shortCode: "DOM" },
  case: { label: "Vụ việc SecOps", column: 2, shortCode: "CASE" },
  rule: { label: "Luật chặn", column: 3, shortCode: "RULE" },
};

const COLUMN_TITLES = [
  "Nguồn & Thiết bị",
  "Thực thể Chỉ dấu",
  "Vụ việc Điều tra",
  "Luật Bảo vệ",
];

const COLUMN_X = [115, 345, 575, 785];

function getNodeStroke(node: ThreatGraphNode): string {
  if (node.nodeType === "rule") {
    return "var(--accent-primary)";
  }
  switch (node.risk) {
    case "critical":
    case "high":
      return "var(--risk-critical)";
    case "medium":
      return "var(--risk-caution)";
    case "low":
    default:
      return "var(--accent-primary)";
  }
}

function getNodeFill(node: ThreatGraphNode): string {
  if (node.nodeType === "rule") {
    return "var(--accent-soft)";
  }
  switch (node.risk) {
    case "critical":
    case "high":
      return "var(--risk-critical-soft)";
    case "medium":
      return "var(--risk-caution-soft)";
    case "low":
    default:
      return "var(--accent-soft)";
  }
}

function getNodeRiskLabelVi(node: ThreatGraphNode): string {
  if (node.nodeType === "rule") {
    return "Luật đang bảo vệ";
  }
  switch (node.risk) {
    case "critical":
      return "Nghiêm trọng";
    case "high":
      return "Rủi ro cao";
    case "medium":
      return "Trung bình";
    case "low":
      return "An toàn / Đang bảo vệ";
  }
}

function truncateLabel(label: string, maxLen = 20): string {
  if (label.length <= maxLen) return label;
  return `${label.slice(0, maxLen - 2)}..`;
}

export function ThreatGraphPanel({ nodes, edges }: ThreatGraphPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const activeFocusId = hoveredId ?? selectedId;

  const layout = useMemo(() => {
    const columns: ThreatGraphNode[][] = [[], [], [], []];
    for (const node of nodes) {
      const colIdx = NODE_TYPE_META[node.nodeType]?.column ?? 1;
      columns[colIdx].push(node);
    }

    const maxItems = Math.max(1, ...columns.map((c) => c.length));
    const height = Math.max(360, maxItems * 78 + 86);
    const positions = new Map<string, { x: number; y: number }>();

    columns.forEach((colNodes, colIdx) => {
      const usableHeight = height - 96;
      const step = usableHeight / (colNodes.length + 1);
      colNodes.forEach((node, idx) => {
        positions.set(node.id, {
          x: COLUMN_X[colIdx],
          y: 62 + step * (idx + 1),
        });
      });
    });

    return { height, positions };
  }, [nodes]);

  const connectedSet = useMemo(() => {
    if (!activeFocusId) return null;
    const set = new Set<string>([activeFocusId]);
    for (const edge of edges) {
      if (edge.from === activeFocusId) set.add(edge.to);
      if (edge.to === activeFocusId) set.add(edge.from);
    }
    return set;
  }, [activeFocusId, edges]);

  const inspectedNode = useMemo(() => {
    const targetId = selectedId ?? hoveredId ?? nodes[0]?.id ?? null;
    return nodes.find((n) => n.id === targetId) ?? null;
  }, [hoveredId, nodes, selectedId]);

  const inspectedEdges = useMemo(() => {
    if (!inspectedNode) return [];
    return edges.filter(
      (edge) => edge.from === inspectedNode.id || edge.to === inspectedNode.id
    );
  }, [edges, inspectedNode]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, ThreatGraphNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
            <Graph size={20} weight="duotone" />
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight text-ink">
              Đồ thị Truy vết Liên đới Thực thể
            </h2>
            <p className="mt-0.5 text-xs text-slate-muted">
              Di chuột hoặc chạm vào từng nút để soi chuỗi kết nối giữa IP,
              thiết bị, tài khoản, tên miền, vụ việc và luật chặn.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-risk-critical" />
            <span>Cao / Nghiêm trọng</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-risk-caution" />
            <span>Trung bình</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-brand" />
            <span>Luật đang bảo vệ</span>
          </span>
        </div>
      </div>

      {nodes.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-muted">
          Chưa có thực thể nào để hiển thị trên đồ thị truy vết.
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="overflow-x-auto rounded-2xl border border-hairline bg-subtle/45 p-3 lg:col-span-8">
            <svg
              viewBox={`0 0 900 ${layout.height}`}
              className="h-auto w-full min-w-[680px]"
              role="img"
              aria-label="Đồ thị truy vết liên đới thực thể an ninh Fintech"
            >
              {COLUMN_TITLES.map((title, idx) => (
                <g key={title}>
                  <line
                    x1={COLUMN_X[idx]}
                    y1={36}
                    x2={COLUMN_X[idx]}
                    y2={layout.height - 16}
                    stroke="var(--border-hairline)"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                  <text
                    x={COLUMN_X[idx]}
                    y={22}
                    textAnchor="middle"
                    fill="var(--text-secondary)"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {title}
                  </text>
                </g>
              ))}

              {edges.map((edge, idx) => {
                const start = layout.positions.get(edge.from);
                const end = layout.positions.get(edge.to);
                if (!start || !end) return null;

                const isHighlighted =
                  !activeFocusId ||
                  edge.from === activeFocusId ||
                  edge.to === activeFocusId;

                const midX = (start.x + end.x) / 2;
                const pathD = `M ${start.x} ${start.y} C ${midX} ${start.y}, ${midX} ${end.y}, ${end.x} ${end.y}`;

                return (
                  <g key={`${edge.from}-${edge.to}-${idx}`}>
                    <path
                      d={pathD}
                      fill="none"
                      stroke={
                        isHighlighted && activeFocusId
                          ? "var(--accent-primary)"
                          : "var(--border-hairline)"
                      }
                      strokeWidth={isHighlighted && activeFocusId ? 2.4 : 1.5}
                      opacity={isHighlighted ? 0.95 : 0.22}
                    />
                    {isHighlighted && activeFocusId && (
                      <text
                        x={midX}
                        y={(start.y + end.y) / 2 - 5}
                        textAnchor="middle"
                        fill="var(--text-secondary)"
                        fontSize="10"
                        fontFamily="var(--font-jetbrains-mono), monospace"
                      >
                        {edge.relation}
                      </text>
                    )}
                  </g>
                );
              })}

              {nodes.map((node) => {
                const pos = layout.positions.get(node.id);
                if (!pos) return null;
                const isSelected = selectedId === node.id;
                const isConnected =
                  !connectedSet || connectedSet.has(node.id);
                const meta = NODE_TYPE_META[node.nodeType];

                return (
                  <g
                    key={node.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onMouseEnter={() => setHoveredId(node.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() =>
                      setSelectedId((prev) =>
                        prev === node.id ? null : node.id
                      )
                    }
                    style={{ cursor: "pointer" }}
                    opacity={isConnected ? 1 : 0.25}
                  >
                    {isSelected && (
                      <circle
                        r={26}
                        fill="none"
                        stroke={getNodeStroke(node)}
                        strokeWidth={2}
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      r={20}
                      fill={getNodeFill(node)}
                      stroke={getNodeStroke(node)}
                      strokeWidth={isSelected ? 2.6 : 2}
                    />
                    <text
                      y={4}
                      textAnchor="middle"
                      fill={getNodeStroke(node)}
                      fontSize="10"
                      fontWeight="700"
                      fontFamily="var(--font-jetbrains-mono), monospace"
                    >
                      {meta.shortCode}
                    </text>
                    <text
                      y={34}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="var(--font-jetbrains-mono), monospace"
                    >
                      {truncateLabel(node.label, 22)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-hairline bg-subtle/50 p-4 lg:col-span-4">
            {inspectedNode ? (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-lg border border-hairline bg-surface px-2.5 py-1 font-mono text-[11px] font-bold text-ink">
                    {NODE_TYPE_META[inspectedNode.nodeType].label}
                  </span>
                  <span
                    className="rounded-lg px-2 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: getNodeFill(inspectedNode),
                      color: getNodeStroke(inspectedNode),
                    }}
                  >
                    {getNodeRiskLabelVi(inspectedNode)}
                  </span>
                </div>

                <h3 className="mt-3 break-all font-mono text-sm font-bold text-ink">
                  {inspectedNode.label}
                </h3>
                <p className="mt-1 font-mono text-[11px] text-slate-muted">
                  ID: {inspectedNode.id}
                </p>

                <div className="mt-4 border-t border-hairline pt-3">
                  <p className="text-xs font-bold text-ink">
                    Liên kết trực tiếp ({inspectedEdges.length})
                  </p>
                  {inspectedEdges.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-muted">
                      Chưa ghi nhận liên kết với nút khác.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {inspectedEdges.map((edge, idx) => {
                        const peerId =
                          edge.from === inspectedNode.id ? edge.to : edge.from;
                        const peer = nodeMap.get(peerId);
                        return (
                          <li
                            key={`${peerId}-${idx}`}
                            className="rounded-xl border border-hairline bg-surface px-3 py-2 text-xs"
                          >
                            <span className="font-mono text-[10px] font-semibold uppercase text-emerald-brand">
                              {edge.relation}
                            </span>
                            <p className="mt-0.5 truncate font-mono font-semibold text-ink">
                              {peer?.label || peerId}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-slate-muted">
                <Info size={16} />
                <span>Chọn một nút trên đồ thị để xem chi tiết liên đới.</span>
              </div>
            )}

            <div className="mt-4 border-t border-hairline pt-3 font-mono text-[11px] text-slate-muted">
              Tổng cộng: {nodes.length} thực thể | {edges.length} cạnh liên đới
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
