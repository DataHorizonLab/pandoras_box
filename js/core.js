"use strict";

// Shared viewer state, formatting utilities, bundle loading, and top-level render orchestration.
(function (global) {
  function esc(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function skillTierLabel(val) {
    const n = Number(val || 0);
    if (n >= 300) return "達人(300+)";
    if (n >= 100) return "熟練(100+)";
    if (n >= 30) return "経験あり(30+)";
    if (n >= 10) return "初級(10+)";
    return "未習得(0+)";
  }

  function parseYearWeekFromTime(timeStr) {
    const m = /^Y(\d+)-W(\d+)/.exec(String(timeStr || ""));
    if (!m) return null;
    return [Number(m[1]), Number(m[2])];
  }

  function worldStartYear(meta) {
    const src = meta || state.bundle || {};
    if (Number.isFinite(Number(src.start_year)) && src.start_year !== null && src.start_year !== undefined) {
      return Number(src.start_year);
    }
    const cfgSy = src.config && src.config.time ? src.config.time.start_year : undefined;
    return Number.isFinite(Number(cfgSy)) && cfgSy !== null && cfgSy !== undefined ? Number(cfgSy) : 2020;
  }

  function formatYearLabel(year, meta) {
    const y = Number(year);
    if (!Number.isFinite(y)) return "-";
    if (worldStartYear(meta) === 0 || y < 1000) return y + "年";
    return "Y" + y;
  }

  function formatTimeKey(key, meta) {
    const yw = parseYearWeekFromTime(key);
    if (!yw) return String(key || "-");
    const wStr = "W" + String(yw[1]).padStart(2, "0");
    if (worldStartYear(meta) === 0 || yw[0] < 1000) return yw[0] + "年 " + wStr;
    return "Y" + yw[0] + "-" + wStr;
  }

  function cmpYW(a, b) {
    if (!a || !b) return 0;
    if (a[0] !== b[0]) return a[0] - b[0];
    return a[1] - b[1];
  }

  function fmtCoord(x, y) {
    if (typeof x === "number" && Number.isFinite(x) && typeof y === "number" && Number.isFinite(y)) {
      return "(" + x.toFixed(1) + ", " + y.toFixed(1) + ")";
    }
    return "未確定";
  }

  function renderBarRows(obj, maxVal) {
    const entries = Object.entries(obj || {});
    if (!entries.length) return '<div class="muted">データなし</div>';
    return entries.map(([k, v]) => {
      const pct = Math.max(0, Math.min(100, (Number(v || 0) / maxVal) * 100));
      return (
        '<div class="bar-row">' +
        "<span>" + esc(k) + "</span>" +
        '<div class="bar-track"><div class="bar-fill" style="width:' + pct.toFixed(1) + '%"></div></div>' +
        '<span class="mono">' + esc(v) + "</span>" +
        "</div>"
      );
    }).join("");
  }

  const state = {
    bundle: null,
    worldsIndex: null,
    agentByName: new Map(),
    dirtyTabs: new Set(),
    selectedTimeIdx: 0,
    selectedAgentName: null,
    selectedNodeId: null,
    pendingQueuesByWorld: {},
    watchHandle: null,
    watchTimer: null,
    watchInFlight: false,
    lastWatchMtime: 0,
  };

  function setStatus(msg, isErr) {
    const el = document.getElementById("statusBanner");
    if (!el) return;
    el.className = isErr ? "status-msg err" : "status-msg";
    el.innerHTML = msg;
  }

  function currentTimeKey() {
    const keys = (state.bundle && state.bundle.timeline_keys) || [];
    if (!keys.length) return "";
    const idx = Math.max(0, Math.min(state.selectedTimeIdx, keys.length - 1));
    return keys[idx];
  }

  function currentYW() {
    const key = currentTimeKey();
    return parseYearWeekFromTime(key) || [
      Number(state.bundle ? state.bundle.latest_year : 0),
      Number(state.bundle ? state.bundle.latest_week : 0),
    ];
  }

  function currentGraph() {
    if (!state.bundle) return { nodes: [], edges: [] };
    const key = currentTimeKey();
    if (key && state.bundle.history_graphs && Object.hasOwn(state.bundle.history_graphs, key)) {
      return state.bundle.history_graphs[key] || { nodes: [], edges: [] };
    }
    const yw = parseYearWeekFromTime(key);
    if (key && yw && cmpYW(yw, [Number(state.bundle.latest_year), Number(state.bundle.latest_week)]) !== 0) {
      return { nodes: [], edges: [] };
    }
    return state.bundle.graph || { nodes: [], edges: [] };
  }

  function getWorldQueue() {
    const wid = state.bundle ? state.bundle.world_id : "";
    if (!wid) return [];
    if (!state.pendingQueuesByWorld[wid]) state.pendingQueuesByWorld[wid] = [];
    return state.pendingQueuesByWorld[wid];
  }

  function refreshWorldSelectorSelection() {
    const sel = document.getElementById("worldSelect");
    if (!sel) return;
    const wid = state.bundle ? state.bundle.world_id : "";
    const worlds = (state.worldsIndex && state.worldsIndex.worlds) || [];
    const opts = [];
    if (!worlds.length && wid) {
      opts.push('<option value="' + esc(wid) + '">' + esc(wid) + "</option>");
    } else {
      for (const w of worlds) {
        const label = w.format === "genesis_v2"
          ? (w.world_name || (w.world_id + " (T" + (w.latest_tick || 0) + " / " + (w.region_count || 0) + "領域)"))
          : w.format === "cosmo_split_v1"
            ? w.world_id + " (創世 T" + (w.latest_tick || 0) + " / " + (w.region_count || 0) + "領域)"
            : w.world_id + " (" + formatTimeKey("Y" + w.latest_year + "-W" + String(w.latest_week).padStart(2, "0"), w) + " / " + w.agent_count + "人)";
        opts.push(
          '<option value="' + esc(w.world_id) + '"' + (w.world_id === wid ? " selected" : "") + ">" +
          esc(label) + "</option>"
        );
      }
    }
    sel.innerHTML = opts.join("") || '<option value="">（ワールド未読込）</option>';
  }

  function resolveAgentStateAtYW(agentName, fallbackNode) {
    const rawAgent = state.agentByName.get(agentName) || (state.bundle && state.bundle.agents || []).find(a => a.name === agentName);
    const targetYW = currentYW();
    let best = null;
    for (const row of (rawAgent && rawAgent.state_history) || []) {
      const yw = parseYearWeekFromTime(row.time);
      if (yw && cmpYW(yw, targetYW) > 0) continue;
      best = (row && typeof row.content === "object" && row.content) ? row.content : row;
    }
    const assets = (best && (best.assets || best.asset)) || {};
    const dep = assets.deposit ?? fallbackNode?.deposit ?? 0;
    const vit = best?.vitality ?? fallbackNode?.vitality ?? 70;
    const ful = best?.fulfillment || fallbackNode?.fulfillment || { mood: 50, material: 50, social: 50, esteem: 50 };
    const poss = assets.possessions || fallbackNode?.possessions || [];
    const skills = best?.skills || fallbackNode?.skills || {};
    return { deposit: dep, vitality: vit, fulfillment: ful, possessions: poss, skills };
  }

  function renderKpis() {
    const b = state.bundle;
    const g = currentGraph();
    const agentNodes = (g.nodes || []).filter(n => n.node_type === "agent");
    const resolved = agentNodes.map(n => resolveAgentStateAtYW(n.name, n));
    const avgDep = resolved.length
      ? Math.round(resolved.reduce((s, r) => s + Number(r.deposit || 0), 0) / resolved.length)
      : 0;
    const avgVit = resolved.length
      ? (resolved.reduce((s, r) => s + Number(r.vitality || 0), 0) / resolved.length).toFixed(1)
      : "-";
    const limits = (b.config && b.config.profile_update_delta_limits) || { personality: 5, talents: 3 };
    const kpis = [
      { label: "ワールドID / 時点", val: esc(b.world_id) + " / " + esc(formatTimeKey(currentTimeKey() || "")) },
      { label: "住民数", val: String(agentNodes.length) + " 人" },
      { label: "グラフ規模（現時点）", val: String((g.nodes || []).length) + " nodes / " + String((g.edges || []).length) + " edges" },
      { label: "平均預金 / 平均Vitality", val: String(avgDep) + " / " + String(avgVit) },
      { label: "年次更新クリップ上限（最新）", val: "性格 ±" + esc(limits.personality) + " / 才能 ±" + esc(limits.talents) },
      { label: "使用モデル（最新 Role / God）", val: esc((b.config && b.config.role_model) || "-") + " / " + esc((b.config && b.config.god_model) || "-") },
    ];
    document.getElementById("kpiGrid").innerHTML = kpis
      .map(k => '<div class="kpi"><div class="label">' + esc(k.label) + '</div><div class="val">' + k.val + "</div></div>")
      .join("");
  }

  function activeTabId() {
    const btn = document.querySelector(".tab-btn.active");
    return btn ? btn.getAttribute("data-tab") : "worldMapTab";
  }

  function renderTabIfNeeded(tabId, force) {
    if (!state.bundle) return;
    if (!force && !state.dirtyTabs.has(tabId)) return;
    state.dirtyTabs.delete(tabId);
    const V = global.AgentpiaViewer;
    if (tabId === "worldMapTab") {
      if (V.worldView) V.worldView.render();
    } else if (tabId === "graphTab") {
      if (V.renderGraph) V.renderGraph();
    } else if (tabId === "agentsTab") {
      if (V.renderAgentsTable) V.renderAgentsTable();
      if (V.renderAgentDetail) V.renderAgentDetail();
    } else if (tabId === "worldTab") {
      if (V.renderWorldEntities) V.renderWorldEntities();
    } else if (tabId === "rewardsTab") {
      if (V.renderRewardsAndConfig) V.renderRewardsAndConfig();
    } else if (tabId === "godTab") {
      if (V.renderGodPanel) V.renderGodPanel();
    }
  }

  function renderAll() {
    if (!state.bundle) return;
    const key = currentTimeKey() || ("Y" + state.bundle.latest_year + "-W" + String(state.bundle.latest_week).padStart(2, "0"));
    document.getElementById("timeLabel").textContent = formatTimeKey(key);
    renderKpis();
    // Mark all tabs dirty, render ONLY the currently visible tab immediately (lazy-render hidden tabs on click!)
    for (const tid of ["worldMapTab", "graphTab", "agentsTab", "worldTab", "rewardsTab", "godTab"]) {
      state.dirtyTabs.add(tid);
    }
    renderTabIfNeeded(activeTabId(), true);
  }

  function loadBundle(bundle, sourceLabel) {
    if (!bundle || typeof bundle !== "object" || !bundle.world_id) {
      setStatus("無効な viewer_bundle.json 形式です。", true);
      return;
    }
    if (global.AgentpiaViewer.worldView) global.AgentpiaViewer.worldView.resetForBundle();
    state.bundle = bundle;
    state.agentByName = new Map((bundle.agents || []).map(a => [a.name, a]));
    const keys = bundle.timeline_keys || [];
    state.selectedTimeIdx = Math.max(0, keys.length - 1);
    state.selectedNodeId = null;
    state.selectedAgentName = (bundle.agents && bundle.agents[0]) ? bundle.agents[0].name : null;

    const slider = document.getElementById("timeSlider");
    slider.min = "0";
    slider.max = String(Math.max(0, keys.length - 1));
    slider.value = String(state.selectedTimeIdx);

    document.getElementById("engineStatus").textContent = "読込済: " + bundle.world_id;
    setStatus(
      "ワールド <strong>" + esc(bundle.world_id) + "</strong> を読み込みました（出典: " +
      esc(sourceLabel) + ' / Checkpoint: <span class="mono">' + esc(bundle.checkpoint_id || "-") + "</span>）。",
      false
    );
    refreshWorldSelectorSelection();
    if (global.AgentpiaViewer.populateGodTargets) global.AgentpiaViewer.populateGodTargets();
    renderAll();
  }

  global.AgentpiaViewer = Object.assign(global.AgentpiaViewer || {}, {
    state,
    esc,
    skillTierLabel,
    parseYearWeekFromTime,
    formatYearLabel,
    formatTimeKey,
    cmpYW,
    fmtCoord,
    renderBarRows,
    setStatus,
    currentTimeKey,
    currentYW,
    currentGraph,
    resolveAgentStateAtYW,
    getWorldQueue,
    refreshWorldSelectorSelection,
    renderKpis,
    renderAll,
    renderTabIfNeeded,
    loadBundle,
  });
})(window);
