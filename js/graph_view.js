"use strict";

// Temporal Property Graph SVG renderer with edge filters, 1-hop ego-network selection, and node inspector.
(function (global) {
  const V = global.AgentpiaViewer;
  const L = V.graphLayout;

  const NODE_COLORS = {
    agent: "#3b82f6",
    location: "#10b981",
    position: "#f59e0b",
    public_event: "#a855f7",
    road: "#b59e72",
    bridge: "#0284c7",
    mineral: "#d97706",
    activity: "#ec4899",
  };

  function resolveEdgeStroke(edgeType, isNegativeAff) {
    if (isNegativeAff) return "#dc2626";
    if (edgeType === "AFFECTION") return "#fb7185";
    if (edgeType === "RESPECT") return "#eab308";
    if (edgeType === "COLLABORATED_WITH") return "#059669";
    if (edgeType === "HOLDS_POSITION") return "#f59e0b";
    if (edgeType === "OWNS_HOME") return "#34d399";
    if (edgeType === "LOCATED_AT") return "#38bdf8";
    if (edgeType === "MOVING_TO") return "#f97316";
    if (edgeType === "CONNECTED_TO") return "#94a3b8";
    return "#64748b";
  }

  function renderNodeInspector() {
    const box = document.getElementById("nodeInspector");
    if (!box) return;
    if (!V.state.selectedNodeId) {
      box.innerHTML =
        '<span class="muted">左のグラフからノードをクリックすると、そのノードに直接つながる関係（1ホップ）を強調表示します。</span>';
      return;
    }
    const g = V.currentGraph();
    const node = (g.nodes || []).find(n => n.id === V.state.selectedNodeId);
    if (!node) {
      box.innerHTML = '<span class="muted">選択されたノードはこの時点には存在しません。</span>';
      return;
    }
    const relEdges = (g.edges || []).filter(e => e.src === node.id || e.dst === node.id);
    const edgesHtml = relEdges.length
      ? relEdges
          .map(e => {
            const scoreStr =
              typeof e.score === "number"
                ? " (" + (e.score >= 0 ? "+" : "") + e.score.toFixed(2) + ")"
                : "";
            const projStr = e.project_name ? " [" + e.project_name + "]" : "";
            return (
              '<div class="pill mono">' +
              V.esc(e.src) +
              " —[" +
              V.esc(e.edge_type + scoreStr + projStr) +
              "]→ " +
              V.esc(e.dst) +
              "</div>"
            );
          })
          .join("")
      : '<span class="muted">関連エッジなし</span>';
    const displayNode =
      node.node_type === "agent" && V.resolveAgentStateAtYW
        ? { ...node, ...V.resolveAgentStateAtYW(node.name, node) }
        : node;
    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">' +
      '<h3 style="margin:0;">' +
      V.esc(node.name || node.id) +
      ' <span class="badge">' +
      V.esc(node.node_type) +
      "</span></h3>" +
      '<button type="button" id="graphClearSelBtn">選択解除</button>' +
      "</div>" +
      '<div class="pill-list" style="margin-bottom:10px;">' +
      edgesHtml +
      "</div>" +
      '<pre class="mono" style="white-space:pre-wrap;margin:0;">' +
      V.esc(JSON.stringify(displayNode, null, 2)) +
      "</pre>";
    document.getElementById("graphClearSelBtn")?.addEventListener("click", () => {
      V.state.selectedNodeId = null;
      renderGraph();
      renderNodeInspector();
    });
  }

  function buildEdgeMarkup(e, p1, p2, focusId) {
    const isNegativeAff = e.edge_type === "AFFECTION" && typeof e.score === "number" && e.score < 0;
    const isCollab = e.edge_type === "COLLABORATED_WITH";
    const isFocusEdge = !focusId || e.src === focusId || e.dst === focusId;
    const stroke = resolveEdgeStroke(e.edge_type, isNegativeAff);
    const width = isCollab ? 2.4 : isNegativeAff ? 2.0 : isFocusEdge && focusId ? 2.0 : 1.3;
    const opacity = focusId
      ? isFocusEdge
        ? 0.92
        : 0.08
      : isCollab || isNegativeAff
        ? 0.82
        : 0.45;
    const dash = isNegativeAff
      ? ' stroke-dasharray="5 3"'
      : e.edge_type === "MOVING_TO"
        ? ' stroke-dasharray="4 3"'
        : "";

    // Slight quadratic curve to prevent identical-pair overlapping edges
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const curveSign = ((L.hash32(e.src + "|" + e.edge_type + "|" + e.dst) % 3) - 1) * 0.08;
    const qx = mx - dy * curveSign;
    const qy = my + dx * curveSign;

    return (
      '<path d="M' +
      p1.x.toFixed(1) +
      " " +
      p1.y.toFixed(1) +
      " Q" +
      qx.toFixed(1) +
      " " +
      qy.toFixed(1) +
      " " +
      p2.x.toFixed(1) +
      " " +
      p2.y.toFixed(1) +
      '" fill="none" stroke="' +
      stroke +
      '" stroke-opacity="' +
      opacity +
      '" stroke-width="' +
      width +
      '"' +
      dash +
      "></path>"
    );
  }

  function buildNodeMarkup(n, p, deg, focusId, focusNeighbors) {
    const color = NODE_COLORS[n.node_type] || "#94a3b8";
    const baseR = n.node_type === "agent" ? 10 : 7.5;
    const r = Math.min(18, baseR + Math.sqrt(deg) * 1.35);
    const isSel = V.state.selectedNodeId === n.id;
    const inFocus = !focusId || focusNeighbors.has(n.id);
    const label = n.name || n.activity_name || n.event_name || n.id;
    const shortLbl = String(label).length > 15 ? String(label).slice(0, 14) + "…" : String(label);
    const nodeOpacity = inFocus ? 1 : 0.34;

    return (
      '<g class="gnode" data-nid="' +
      V.esc(n.id) +
      '" opacity="' +
      nodeOpacity +
      '" style="cursor:pointer;">' +
      '<circle cx="' +
      p.x.toFixed(1) +
      '" cy="' +
      p.y.toFixed(1) +
      '" r="' +
      r.toFixed(1) +
      '" fill="' +
      color +
      '" stroke="' +
      (isSel ? "#fef08a" : "#e2e8f0") +
      '" stroke-width="' +
      (isSel ? 3.2 : 1.5) +
      '"></circle>' +
      '<text x="' +
      p.x.toFixed(1) +
      '" y="' +
      (p.y + r + 12).toFixed(1) +
      '" text-anchor="middle" font-size="10.5" font-weight="' +
      (isSel || deg >= 4 ? "700" : "500") +
      '" fill="#f1f5f9" stroke="#0f1c17" stroke-width="3" paint-order="stroke">' +
      V.esc(shortLbl) +
      "</text></g>"
    );
  }

  function renderGraph() {
    const svg = document.getElementById("graphSvg");
    if (!svg) return;
    const g = V.currentGraph();
    const enabledNodes = new Set(
      Array.from(document.querySelectorAll(".nodeFilter:checked")).map(el => el.value)
    );
    const edgeChecks = Array.from(document.querySelectorAll(".edgeFilter"));
    const enabledEdges = edgeChecks.length
      ? new Set(edgeChecks.filter(el => el.checked).map(el => el.value))
      : null;

    const nodes = (g.nodes || []).filter(n => enabledNodes.has(n.node_type));
    const nodeIds = new Set(nodes.map(n => n.id));
    const edges = (g.edges || []).filter(
      e => nodeIds.has(e.src) && nodeIds.has(e.dst) && (!enabledEdges || enabledEdges.has(e.edge_type))
    );

    const pos = L.computeForceLayout(nodes, edges);

    const degree = {};
    for (const n of nodes) degree[n.id] = 0;
    const focusId =
      V.state.selectedNodeId && nodeIds.has(V.state.selectedNodeId) ? V.state.selectedNodeId : null;
    const focusNeighbors = new Set(focusId ? [focusId] : []);
    for (const e of edges) {
      degree[e.src] = (degree[e.src] || 0) + 1;
      degree[e.dst] = (degree[e.dst] || 0) + 1;
      if (focusId && (e.src === focusId || e.dst === focusId)) {
        focusNeighbors.add(e.src);
        focusNeighbors.add(e.dst);
      }
    }

    const parts = ['<rect class="graph-bg" x="0" y="0" width="900" height="540" fill="transparent"/>'];
    for (const e of edges) {
      const p1 = pos[e.src];
      const p2 = pos[e.dst];
      if (p1 && p2) parts.push(buildEdgeMarkup(e, p1, p2, focusId));
    }
    for (const n of nodes) {
      parts.push(buildNodeMarkup(n, pos[n.id], degree[n.id] || 0, focusId, focusNeighbors));
    }

    svg.setAttribute("viewBox", "0 0 " + L.CANVAS_WIDTH + " " + L.CANVAS_HEIGHT);
    svg.innerHTML = parts.join("");

    const statEl = document.getElementById("graphStatsText");
    if (statEl) {
      statEl.textContent =
        "表示中: " +
        nodes.length +
        " nodes / " +
        edges.length +
        " edges" +
        (focusId
          ? "（フォーカス中: " + focusId + " · 隣接 " + Math.max(0, focusNeighbors.size - 1) + "件）"
          : "（力学レイアウト）");
    }

    svg.querySelector(".graph-bg")?.addEventListener("click", () => {
      if (V.state.selectedNodeId) {
        V.state.selectedNodeId = null;
        renderGraph();
        renderNodeInspector();
      }
    });

    svg.querySelectorAll(".gnode").forEach(el => {
      el.addEventListener("click", ev => {
        ev.stopPropagation();
        V.state.selectedNodeId = el.getAttribute("data-nid");
        const node = (V.currentGraph().nodes || []).find(n => n.id === V.state.selectedNodeId);
        if (node && node.node_type === "agent") {
          V.state.selectedAgentName = node.name;
          if (V.renderAgentsTable) V.renderAgentsTable();
          if (V.renderAgentDetail) V.renderAgentDetail();
          if (V.worldView) V.worldView.syncSelection("agent", node.id);
        } else if (node && node.node_type === "location") {
          if (V.worldView) V.worldView.syncSelection("location", node.id);
        }
        renderGraph();
        renderNodeInspector();
      });
    });
    renderNodeInspector();
  }

  V.renderGraph = renderGraph;
  V.renderNodeInspector = renderNodeInspector;
  V.graphView = { render: renderGraph, renderGraph, renderNodeInspector };
})(window);
