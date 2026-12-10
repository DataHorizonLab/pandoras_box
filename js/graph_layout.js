"use strict";

// Force-directed physics layout for Temporal Property Graph (Hooke springs, repulsion, bounds normalization).
(function (global) {
  const V = global.AgentpiaViewer;

  const CANVAS_WIDTH = 900;
  const CANVAS_HEIGHT = 540;
  const MIN_SEPARATION = 54;
  const MAX_CACHE_ENTRIES = 30;
  const layoutCache = new Map();

  function hash32(str) {
    let h = 2166136261;
    for (const ch of String(str)) {
      h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    }
    return h >>> 0;
  }

  function initNodePositions(nodes, cx, cy) {
    const pos = {};
    const disp = {};
    for (const node of nodes) {
      const h1 = hash32(node.id + ":x") / 4294967295;
      const h2 = hash32(node.id + ":y") / 4294967295;
      const spreadX = node.node_type === "agent" ? 260 : 360;
      const spreadY = node.node_type === "agent" ? 180 : 220;
      pos[node.id] = {
        x: cx + (h1 - 0.5) * spreadX * 2,
        y: cy + (h2 - 0.5) * spreadY * 2,
      };
      disp[node.id] = { x: 0, y: 0 };
    }
    return { pos, disp };
  }

  function applyPairwiseRepulsion(nodes, pos, disp, k) {
    const n = nodes.length;
    for (let i = 0; i < n; i++) {
      const u = nodes[i].id;
      const pu = pos[u];
      for (let j = i + 1; j < n; j++) {
        const v = nodes[j].id;
        const pv = pos[v];
        let dx = pu.x - pv.x;
        let dy = pu.y - pv.y;
        let dist = Math.hypot(dx, dy);
        if (dist < 0.01) {
          dx = (i % 2 ? 1 : -1) * 0.7;
          dy = (j % 2 ? 1 : -1) * 0.7;
          dist = Math.hypot(dx, dy);
        }
        let force = (k * k) / (dist * 1.15);
        if (dist < MIN_SEPARATION) {
          force += (MIN_SEPARATION - dist) * 6.5;
        }
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        disp[u].x += fx;
        disp[u].y += fy;
        disp[v].x -= fx;
        disp[v].y -= fy;
      }
    }
  }

  function buildPairForces(edges, pos) {
    const pairForce = new Map();
    for (const e of edges) {
      if (e.src === e.dst || !pos[e.src] || !pos[e.dst]) continue;
      const a = e.src < e.dst ? e.src : e.dst;
      const b = e.src < e.dst ? e.dst : e.src;
      const pk = a + "\0" + b;
      const score = typeof e.score === "number" ? e.score : null;
      let w = 0.5;
      let repel = false;
      if (e.edge_type === "COLLABORATED_WITH") {
        w = 1.2;
      } else if (e.edge_type === "AFFECTION") {
        if (score !== null && score < 0) {
          repel = true;
          w = 0.9;
        } else {
          w = 0.85;
        }
      } else if (e.edge_type === "RESPECT") {
        w = 0.75;
      }
      const cur = pairForce.get(pk) || { a, b, w: 0, repel: false };
      cur.w = Math.min(2.0, cur.w + w);
      if (repel && cur.w <= 1.0) cur.repel = true;
      pairForce.set(pk, cur);
    }
    return pairForce;
  }

  function applyEdgeForces(pairForce, pos, disp, restLen) {
    for (const pf of pairForce.values()) {
      const pu = pos[pf.a];
      const pv = pos[pf.b];
      const dx = pu.x - pv.x;
      const dy = pu.y - pv.y;
      const dist = Math.max(0.5, Math.hypot(dx, dy));
      if (pf.repel) {
        const targetSep = restLen * 1.65;
        if (dist < targetSep) {
          const rf = (targetSep - dist) * 0.45 * pf.w;
          disp[pf.a].x += (dx / dist) * rf;
          disp[pf.a].y += (dy / dist) * rf;
          disp[pf.b].x -= (dx / dist) * rf;
          disp[pf.b].y -= (dy / dist) * rf;
        }
      } else {
        // Rest-length Hooke spring: pulls distant neighbors together while keeping labels readable
        const stretch = dist - restLen;
        const af = stretch * 0.24 * pf.w;
        disp[pf.a].x -= (dx / dist) * af;
        disp[pf.a].y -= (dy / dist) * af;
        disp[pf.b].x += (dx / dist) * af;
        disp[pf.b].y += (dy / dist) * af;
      }
    }
  }

  function normalizeToBounds(nodes, pos, cx, cy) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const node of nodes) {
      const p = pos[node.id];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const padX = 68;
    const padY = 46;
    const scale = Math.min((CANVAS_WIDTH - 2 * padX) / spanX, (CANVAS_HEIGHT - 2 * padY) / spanY);
    const out = {};
    for (const node of nodes) {
      const p = pos[node.id];
      out[node.id] = {
        x: cx + (p.x - (minX + maxX) / 2) * scale,
        y: cy + (p.y - (minY + maxY) / 2) * scale,
      };
    }
    return out;
  }

  function computeForceLayout(nodes, edges) {
    const cx = CANVAS_WIDTH / 2;
    const cy = CANVAS_HEIGHT / 2;
    const key =
      (V.currentTimeKey ? V.currentTimeKey() : "") +
      "|" +
      nodes.map(n => n.id).join(",") +
      "|" +
      edges.length;
    if (layoutCache.has(key)) return layoutCache.get(key);

    const n = nodes.length;
    if (!n) return {};
    if (n === 1) {
      const single = { [nodes[0].id]: { x: cx, y: cy } };
      layoutCache.set(key, single);
      return single;
    }

    const { pos, disp } = initNodePositions(nodes, cx, cy);
    const area = CANVAS_WIDTH * CANVAS_HEIGHT * 0.85;
    const k = Math.max(78, Math.sqrt(area / Math.max(1, n)));
    const restLen = Math.max(82, Math.min(130, k * 0.85));
    const iters = n > 120 ? 90 : 180;
    const pairForce = buildPairForces(edges, pos);

    for (let it = 0; it < iters; it++) {
      const temp = (1 - it / iters) * 26 + 1.2;
      for (const node of nodes) {
        disp[node.id].x = 0;
        disp[node.id].y = 0;
      }
      applyPairwiseRepulsion(nodes, pos, disp, k);
      applyEdgeForces(pairForce, pos, disp, restLen);

      for (const node of nodes) {
        const p = pos[node.id];
        const d = disp[node.id];
        d.x += (cx - p.x) * 0.08;
        d.y += (cy - p.y) * 0.10;
        const mag = Math.hypot(d.x, d.y);
        if (mag > 0) {
          const step = Math.min(mag, temp);
          p.x += (d.x / mag) * step;
          p.y += (d.y / mag) * step;
        }
      }
    }

    const out = normalizeToBounds(nodes, pos, cx, cy);
    if (layoutCache.size > MAX_CACHE_ENTRIES) layoutCache.clear();
    layoutCache.set(key, out);
    return out;
  }

  V.graphLayout = {
    CANVAS_WIDTH,
    CANVAS_HEIGHT,
    hash32,
    computeForceLayout,
  };
})(window);
