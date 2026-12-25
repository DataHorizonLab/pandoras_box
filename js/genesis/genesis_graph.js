"use strict";

(function (G) {
  const byId = id => document.getElementById(id);
  const seats = {
    merlin: [450, 42, "#fac870"], melchior: [155, 222, "#88cfff"],
    balthasar: [450, 222, "#c5a5ff"], casper: [745, 222, "#7ae1c6"],
  };
  const { key: relation, title, types } = G.graphInspector;
  let cumulative = true;
  const period = graph => `累計（T1〜T${graph.tick}）`;
  const styles = {
    __proto__: null,
    ADOPTED: ["採用", "#ffca65", ""], ALIGNED: ["一致", "#65dfb7", ""],
    CONTESTED: ["相違", "#ff9081", "6 5"], REPLICATED_FROM: ["複製元", "#c9a6ff", "3 3"],
    TRANSFERRED_TO: ["物質移動", "#7acaff", ""], TARGETED_CELL: ["セル指定", "#ff55da", "10 3"],
    COMMUNICATED_WITH: ["信号・会話", "#7ef9a9", "4 2"],
  };
  const disabled = new Set();
  const saved = new Map();
  let selected = null;
  let epoch;
  let viewport;

  function svg(tag, attrs, text) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function label(x, y, text, size = 16) {
    return svg("text", { x, y, fill: "#e2ecff", "text-anchor": "middle", "font-size": size }, text);
  }

  function controls(graph) {
    const tab = byId("graphTab");
    const [nodes, edges] = tab.querySelectorAll(".toolbar");
    const legend = tab.querySelector(".legend");
    if (!saved.size) {
      const panel = byId("nodeInspector");
      const heading = panel.previousElementSibling;
      const root = byId("graphSvg");
      viewport = document.createElement("div");
      viewport.style.width = "100%";
      viewport.style.maxWidth = "100%";
      viewport.style.webkitOverflowScrolling = "touch";
      viewport.style.overflowX = "auto";
      root.before(viewport);
      viewport.append(root);
      root.style.minWidth = "560px";
      for (const el of [nodes, edges, legend, byId("graphStatsText"), root, panel, heading]) {
        saved.set(el, [...el.childNodes]);
      }
      heading.textContent = "ノード・関係の詳細";
    }
    for (const el of [nodes, edges, legend]) el.replaceChildren();
    if (!graph) return;
    for (const mode of [true, false]) {
      const button = document.createElement("button");
      button.textContent = mode ? period(graph) : "この1歩のみ";
      button.disabled = mode && !graph.aggregates;
      const active = mode === Boolean(cumulative && graph.aggregates);
      button.setAttribute("aria-pressed", String(active));
      button.style.fontWeight = active ? "bold" : "normal";
      button.addEventListener("click", () => {
        cumulative = mode;
        controls(graph);
        draw();
      });
      nodes.append(button);
    }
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
      toggle(nodes, key, types.get(key) ?? key);
    }
    for (const key of new Set([...Object.keys(styles), ...(graph.aggregates ?? graph.edges).map(e => e.edge_type)])) {
      toggle(edges, key, title(key), styles[key]?.[1] ?? "#ff55da");
    }
    legend.textContent = "矢印は関係の向き · 白い輪は選択中 · 点線の輪は過去の観測対象";
  }

  function selectable(group, id) {
    group.setAttribute("role", "button");
    group.setAttribute("tabindex", 0);
    group.setAttribute("cursor", "pointer");
    group.addEventListener("click", () => choose(id));
    group.addEventListener("keydown", ev => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        choose(id);
      }
    });
  }

  function relationships(graph, total) {
    if (total) return graph.aggregates;
    const rows = new Map();
    for (const edge of graph.edges) {
      const id = relation(edge);
      if (!rows.has(id)) rows.set(id, { ...edge, count: 0 });
      rows.get(id).count++;
    }
    return [...rows.values()];
  }

  function choose(id) {
    selected = id;
    draw();
  }

  function link(root, edge, points, bend, lit, total) {
    const [x, y] = points.get(edge.src);
    const [u, v] = points.get(edge.dst);
    const cross = edge.src.startsWith("roundtable:") !== edge.dst.startsWith("roundtable:");
    const [short, color, dash] = styles[edge.edge_type] ?? [edge.edge_type, "#ff55da", ""];
    const width = total ? Math.min(6, 1.5 + 0.55 * Math.log1p(edge.count)) : cross ? 5 : 2;
    const angle = Math.atan2(v - y, u - x);
    const cx = (x + u) / 2 - Math.sin(angle) * bend;
    const cy = (y + v) / 2 + Math.cos(angle) * bend;
    const end = Math.atan2(v - cy, u - cx);
    const tx = u - 20 * Math.cos(end);
    const ty = v - 20 * Math.sin(end);
    const group = svg("g", { opacity: lit ? 1 : 0.13 });
    const id = relation(edge);
    selectable(group, id);
    const d = `M ${x} ${y} Q ${cx} ${cy} ${tx} ${ty}`;
    group.append(svg("title", {}, title(edge.edge_type)),
      svg("path", { d, fill: "none", stroke: "transparent", "stroke-width": 16 }),
      svg("path", { d, fill: "none", stroke: color,
        "stroke-width": width, "stroke-dasharray": dash || "none",
      }));
    if (edge.directed) group.append(svg("path", {
      d: "M 3 0 L -10 -5 L -10 5 Z", fill: color,
      transform: `translate(${tx} ${ty}) rotate(${end * 180 / Math.PI})`,
    }));
    root.append(group);
    const text = total || edge.count > 1 ? short + " " + edge.count : short;
    const w = 20 + [...text].reduce((sum, ch) => sum + (ch.charCodeAt(0) < 128 ? 10 : 17), 0);
    const mx = (x + 2 * cx + tx) / 4;
    const my = (y + 2 * cy + ty) / 4;
    const badge = svg("g", { transform: `translate(${mx} ${my})`, opacity: lit ? 1 : 0.35 });
    selectable(badge, id);
    badge.append(svg("rect", {
      x: -w / 2, y: -14, width: w, height: 28, rx: 14, fill: "#0d182d",
      stroke: selected === id ? "white" : color, "stroke-width": selected === id ? 3 : 1.5,
    }), label(0, 6, text, 17));
    return badge;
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
      G.graphInspector.render(epoch, null);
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
      points.set(node.id, [450 + (i % 5 - (columns - 1) / 2) * 172, 423 + Math.floor(i / 5) * 98, "#8cddff"]);
    });
    const height = Math.max(540, 403 + Math.ceil(world.length / 5) * 98);
    root.setAttribute("viewBox", "0 0 900 " + height);
    root.style.height = height + "px";
    const total = Boolean(cumulative && graph.aggregates);
    const edges = relationships(graph, total).filter(e =>
      points.has(e.src) && points.has(e.dst) && !disabled.has(e.edge_type));
    const count = edges.reduce((sum, e) => sum + e.count, 0).toLocaleString("ja-JP");
    stats.textContent = `Step ${graph.tick} · ${total ? period(graph) : "この1歩のみ"} · ` +
      `${nodes.length} ノード · ${edges.length} 関係（計 ${count} 件）`;
    const focus = nodes.find(n => n.id === selected) || edges.find(e => relation(e) === selected);
    if (!focus) selected = null;
    const lit = e => !focus || relation(e) === selected || e.src === selected || e.dst === selected;
    const near = new Set(edges.filter(lit).flatMap(e => [e.src, e.dst]));
    G.graphInspector.render(epoch, focus, () => choose(null));
    root.append(label(94, 36, "円卓の茶会"), label(94, 383, "観測対象"),
      svg("line", { x1: 26, x2: 874, y1: 358, y2: 358, stroke: "#253a5c" }));
    if (!world.length) {
      const filtered = graph.nodes.some(n => n.node_type !== "roundtable");
      if (filtered) root.append(label(450, 420, "フィルターで非表示", 20));
      else {
        const sites = epoch.frame?.sites || [];
        const links = epoch.frame?.edges?.length ?? 0;
        const count = epoch.frame?.structures?.length ?? 0;
        const low = sites.every(site => site.phase?.cohesion < 0.5);
        const space = sites.length ? `現在の空間：${sites.length}領域 · ${links}接続` +
          (low ? "（低凝集状態）" : "") : "空間：0領域（無）";
        root.append(label(450, 420, `高凝集の持続構造（cohesion≥0.5・3歩維持）：${count}件`, 20),
          label(450, 457, space, 18));
      }
    }
    const lanes = new Map();
    const badges = [];
    for (const e of edges) {
      const pair = JSON.stringify([e.src, e.dst].sort());
      const lane = lanes.get(pair) || 0;
      lanes.set(pair, lane + 1);
      const [x, y] = points.get(e.src);
      const [u, v] = points.get(e.dst);
      const sign = x < u || (x === u && y < v) ? 1 : -1;
      // Route vertical cell links around the central seat.
      const cross = e.edge_type === "TARGETED_CELL";
      let offset = cross && Math.abs(x - u) < 170 ? 242 + lane * 76 : lane * 76;
      if (y === v) {
        // Outer arcs pass below the centre seat and its caption.
        if (Math.abs(x - u) > 400) offset = 156 + lane * 76;
        else if (e.edge_type === "ALIGNED") offset = -82;
        else if (e.edge_type === "CONTESTED") offset = 90;
        else offset = -42 + lane * 86;
      }
      badges.push(link(root, e, points, sign * offset, lit(e), total));
    }
    root.append(...badges);
    for (const n of nodes) {
      const [x, y, color] = points.get(n.id);
      const chosen = n.id === selected;
      const group = svg("g", {
        transform: `translate(${x} ${y})`,
        opacity: !focus || chosen || near.has(n.id) ? 1 : 0.24,
      });
      group.append(svg("title", {}, n.id), svg("circle", {
        r: 16, fill: n.active ? color : "#253a5c", stroke: chosen ? "white" : color,
        "stroke-width": chosen ? 5 : 2, "stroke-dasharray": n.active ? "none" : "3 3",
      }), label(0, 41, n.name.length > 15 ? n.name.slice(0, 14) + "…" : n.name));
      selectable(group, n.id);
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
    const root = byId("graphSvg");
    viewport.replaceWith(root);
    viewport = null;
    root.setAttribute("viewBox", "0 0 900 540");
    root.style.height = "";
    root.style.minWidth = "";
    cumulative = true;
    saved.clear();
    disabled.clear();
    epoch = selected = null;
  }

  G.graph = { sync, reset };
})(window.GenesisViewer);
