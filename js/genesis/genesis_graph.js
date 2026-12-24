"use strict";

(function (G) {
  const byId = id => document.getElementById(id);
  const seats = {
    merlin: [450, 54, "#fac870"], melchior: [155, 193, "#88cfff"],
    balthasar: [450, 193, "#c5a5ff"], casper: [745, 193, "#7ae1c6"],
  };
  const types = { roundtable: "円卓の茶会", structure: "構造", organism: "生物", agent: "エージェント" };
  const styles = {
    ADOPTED: ["裁定に採用", "#ffca65", ""], ALIGNED: ["一致", "#65dfb7", ""],
    CONTESTED: ["相違", "#ff9081", "6 5"], REPLICATED_FROM: ["複製元", "#c9a6ff", "3 3"],
    TRANSFERRED_TO: ["物質移動", "#7acaff", ""], TARGETED_CELL: ["セル指定", "#ff55da", "10 3"],
  };
  const disabled = new Set();
  const saved = new Map();
  let selected = null;
  let epoch;

  function svg(tag, attrs, text) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function label(x, y, text, size = 16) {
    return svg("text", { x, y, fill: "#e6f4ec", "text-anchor": "middle", "font-size": size }, text);
  }

  function controls(graph) {
    const tab = byId("graphTab");
    const [nodes, edges] = tab.querySelectorAll(".toolbar");
    const legend = tab.querySelector(".legend");
    if (!saved.size) {
      for (const el of [nodes, edges, legend, byId("graphStatsText"), byId("graphSvg"), byId("nodeInspector")]) {
        saved.set(el, [...el.childNodes]);
      }
    }
    for (const el of [nodes, edges, legend]) el.replaceChildren();
    if (!graph) return;
    function toggle(host, key, title, color) {
      const wrap = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = !disabled.has(key);
      input.addEventListener("change", () => {
        if (input.checked) disabled.delete(key);
        else disabled.add(key);
        draw();
      });
      wrap.append(input);
      if (color) {
        const dot = document.createElement("span");
        dot.className = "dot";
        dot.style.background = color;
        wrap.append(dot);
      }
      wrap.append(" " + title);
      host.append(wrap);
    }
    for (const key of new Set(["roundtable", "structure", ...graph.nodes.map(n => n.node_type)])) {
      toggle(nodes, key, types[key] || key);
    }
    for (const key of new Set([...Object.keys(styles), ...graph.edges.map(e => e.edge_type)])) {
      const [title, color] = styles[key] || [key, "#ff55da"];
      toggle(edges, key, title, color);
    }
    legend.textContent = "矢印は関係の向き · 白い輪は選択中 · 点線の輪は過去の観測対象";
  }

  function inspect(node, edges) {
    const panel = byId("nodeInspector");
    panel.replaceChildren();
    if (!node) {
      panel.textContent = epoch.graph ? "ノードを選ぶと関係と証拠を表示します。" : "";
      return;
    }
    const clear = document.createElement("button");
    clear.textContent = "選択解除";
    clear.onclick = () => choose(null);
    const info = document.createElement("div");
    info.style.whiteSpace = "pre-wrap";
    info.style.overflowWrap = "anywhere";
    const rows = [node.name, JSON.stringify(node, null, 2)];
    if (node.node_type === "roundtable") {
      const key = node.id.split(":")[1];
      const c = epoch.council || {};
      const statements = key === "merlin" ? [c.merlin, epoch.outcomes] : [c.round1?.[key], c.round2?.[key]];
      rows.push(JSON.stringify(statements, null, 2));
    } else {
      const item = G.entities.records(epoch.frame || {}).find(item => item.key === node.id);
      if (item) rows.push(G.entities.describe(item.data));
    }
    for (const edge of edges) rows.push(JSON.stringify(edge, null, 2));
    info.textContent = rows.join("\n\n");
    panel.append(clear, info);
  }

  function choose(id) {
    selected = id;
    draw();
  }

  function link(root, edge, points, bend, lit) {
    const [x, y] = points.get(edge.src);
    const [u, v] = points.get(edge.dst);
    const cross = edge.src.startsWith("roundtable:") !== edge.dst.startsWith("roundtable:");
    const [, color, dash] = styles[cross ? "TARGETED_CELL" : edge.edge_type] || ["", "#ff55da", ""];
    const angle = Math.atan2(v - y, u - x);
    const cx = (x + u) / 2 - Math.sin(angle) * bend;
    const cy = (y + v) / 2 + Math.cos(angle) * bend;
    const end = Math.atan2(v - cy, u - cx);
    const tx = u - 20 * Math.cos(end);
    const ty = v - 20 * Math.sin(end);
    const group = svg("g", { opacity: lit ? 1 : 0.13 });
    group.append(svg("title", {}, edge.edge_type), svg("path", {
      d: `M ${x} ${y} Q ${cx} ${cy} ${tx} ${ty}`, fill: "none", stroke: color,
      "stroke-width": cross ? 5 : 2, "stroke-dasharray": dash || "none",
    }));
    if (edge.directed) group.append(svg("path", {
      d: "M 3 0 L -10 -5 L -10 5 Z", fill: color,
      transform: `translate(${tx} ${ty}) rotate(${end * 180 / Math.PI})`,
    }));
    root.append(group);
  }

  function draw() {
    const root = byId("graphSvg");
    const stats = byId("graphStatsText");
    root.replaceChildren();
    const graph = epoch.graph;
    if (!graph) {
      selected = null;
      root.setAttribute("viewBox", "0 0 900 540");
      root.style.height = "";
      stats.textContent = "";
      root.append(label(450, 270, "この時点のグラフデータは未公開です", 21));
      inspect(null, []);
      return;
    }
    const nodes = graph.nodes.filter(n => !disabled.has(n.node_type));
    const world = nodes.filter(n => n.node_type !== "roundtable").sort((a, b) => a.id < b.id ? -1 : 1);
    const points = new Map();
    for (const n of nodes) {
      if (n.node_type === "roundtable") points.set(n.id, seats[n.id.split(":")[1]]);
    }
    world.forEach((node, i) => {
      const columns = Math.min(5, world.length - 5 * Math.floor(i / 5));
      points.set(node.id, [450 + (i % 5 - (columns - 1) / 2) * 172, 352 + Math.floor(i / 5) * 98, "#8cddff"]);
    });
    const height = Math.max(540, 324 + Math.ceil(world.length / 5) * 98);
    root.setAttribute("viewBox", "0 0 900 " + height);
    root.style.height = height + "px";
    const edges = graph.edges.filter(e => points.has(e.src) && points.has(e.dst) && !disabled.has(e.edge_type));
    stats.textContent = `Step ${graph.tick} · ${nodes.length} ノード · ${edges.length} 関係`;
    const focus = nodes.find(n => n.id === selected);
    if (!focus) selected = null;
    const incident = edges.filter(e => e.src === selected || e.dst === selected);
    const near = new Set(incident.flatMap(e => [e.src, e.dst]));
    inspect(focus, incident);
    root.append(label(94, 36, "円卓の茶会"), label(94, 301, "観測対象"),
      svg("line", { x1: 26, x2: 874, y1: 268, y2: 268, stroke: "#506b5f" }));
    if (!world.length) {
      const filtered = graph.nodes.some(n => n.node_type !== "roundtable");
      root.append(label(450, 400, filtered ? "フィルターで非表示" : "観測された構造・生物はまだありません（0件）", 20));
    }
    const lanes = new Map();
    for (const e of edges) {
      const pair = JSON.stringify([e.src, e.dst].sort());
      const lane = lanes.get(pair) || 0;
      lanes.set(pair, lane + 1);
      const long = Math.abs(points.get(e.src)[0] - points.get(e.dst)[0]) > 400;
      const sameRow = points.get(e.src)[1] === points.get(e.dst)[1];
      const direction = points.get(e.src)[0] < points.get(e.dst)[0] ? -1 : 1;
      const bend = sameRow && !e.directed ? direction * ((long ? 105 : 14) + lane * 18) : 18 + lane * 24;
      link(root, e, points, bend, !focus || e.src === selected || e.dst === selected);
    }
    for (const n of nodes) {
      const [x, y, color] = points.get(n.id);
      const chosen = n.id === selected;
      const group = svg("g", {
        transform: `translate(${x} ${y})`, role: "button", tabindex: 0, cursor: "pointer",
        opacity: !focus || chosen || near.has(n.id) ? 1 : 0.24,
      });
      group.append(svg("title", {}, n.id), svg("circle", {
        r: 16, fill: n.active ? color : "#293c35", stroke: chosen ? "white" : color,
        "stroke-width": chosen ? 5 : 2, "stroke-dasharray": n.active ? "none" : "3 3",
      }), label(0, 41, n.name.length > 15 ? n.name.slice(0, 14) + "…" : n.name));
      group.addEventListener("click", () => choose(n.id));
      group.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") choose(n.id);
      });
      root.append(group);
    }
  }

  function sync(ep) {
    epoch = ep;
    controls(ep.graph);
    draw();
  }

  function reset() {
    if (!saved.size) return;
    for (const [el, children] of saved) el.replaceChildren(...children);
    byId("graphSvg").setAttribute("viewBox", "0 0 900 540");
    byId("graphSvg").style.height = "";
    saved.clear();
    disabled.clear();
    epoch = selected = null;
  }

  G.graph = { sync, reset };
})(window.GenesisViewer);
