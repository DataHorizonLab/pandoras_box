"use strict";

// Plan 2 (`genesis_v2`) Split-JSON Loader & Interactive Stage Orchestrator.
(function (global) {
  const V = global.AgentpiaViewer;
  const G = (global.GenesisViewer = global.GenesisViewer || {});
  let dependencies;
  let request = 0;
  let stageEls = null;
  let scene3d = null;
  let playTimer = null;

  const ui = {
    active: false,
    worldMeta: null,
    meta: null,
    cache: new Map(),
    idx: 0,
    selectedHit: null,
  };

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error("Failed to load " + src));
      document.head.appendChild(s);
    });
  }

  async function ensureDeps() {
    for (const [id, href] of [["cosmoStyles", "styles/cosmo_view.css"],
      ["genesisAnalyticsStyles", "styles/genesis_analytics.css?v=20261225i"]]) {
      if (document.getElementById(id)) continue;
      const link = document.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      link.href = href;
      document.head.appendChild(link);
    }
    const scripts = ["genesis_pointer.js", "genesis_analytics.js", "genesis_tab_dom.js",
      "genesis_matter_card.js", "genesis_world_tab.js", "genesis_statistics_tab.js",
      "genesis_surface.js", "genesis_scene3d.js", "genesis_panel.js",
      "genesis_entities.js", "genesis_graph_inspector.js", "genesis_graph.js"];
    for (const name of scripts) {
      await loadScript("js/genesis/" + name + "?v=20261225i");
    }
    if (!global.THREE) {
      global.THREE = await import(new URL("vendor/three.module.min.js", document.baseURI).href);
    }
  }

  function jumpToTick(tick) {
    const idx = ui.meta.epochs.indexOf("E" + String(tick).padStart(4, "0"));
    if (idx < 0) return;
    if (playTimer) togglePlay();
    return showIndex(idx);
  }

  function ensureStageDom() {
    if (stageEls) return;
    const host = document.getElementById("worldMapTab");
    if (!host) return;
    const stageEl = document.createElement("div");
    stageEl.id = "genesisStage";
    stageEl.className = "cosmo-stage";
    stageEl.hidden = true;
    stageEl.innerHTML =
      '<canvas id="genesisCanvas"></canvas>' +
      '<div class="cosmo-hud"><div class="cosmo-bar">' +
      '  <button type="button" class="cosmo-btn active" id="genesisCouncilBtn">🫖 円卓の茶会</button>' +
      '<button type="button" class="cosmo-btn" data-mode="field" aria-pressed="true">連続</button>' +
      '<button type="button" class="cosmo-btn" data-mode="lattice" aria-pressed="false">空間</button>' +
      '<button type="button" class="cosmo-btn" data-mode="phase" aria-pressed="false">物性</button>' +
      '  <span class="cosmo-stat-text" id="genesisStats"></span>' +
      "</div></div>" +
      '<div class="cosmo-zoom-pad">' +
      '  <button type="button" id="genesisZoomIn" aria-label="拡大">+</button>' +
      '  <button type="button" id="genesisZoomOut" aria-label="縮小">−</button>' +
      '  <button type="button" id="genesisZoomFit" aria-label="全体表示">◎</button>' +
      "</div>" +
      '<div class="cosmo-card" id="genesisCard" hidden></div>' +
      '<div class="cosmo-bottom">' +
      '  <div class="cosmo-chronicle" id="genesisNote"></div>' +
      '  <div class="cosmo-timeline">' +
      '    <button type="button" class="cosmo-btn" id="genesisPlayBtn">▶</button>' +
      '    <input type="range" id="genesisSlider" min="0" max="0" value="0" />' +
      '    <span class="mono" id="genesisTimeBadge">E0001</span>' +
      "  </div>" +
      "</div>";
    host.prepend(stageEl);

    const canvasEl = stageEl.querySelector("#genesisCanvas");
    stageEls = {
      stageEl,
      canvasEl,
      cardEl: stageEl.querySelector("#genesisCard"),
      statsEl: stageEl.querySelector("#genesisStats"),
      noteEl: stageEl.querySelector("#genesisNote"),
      sliderEl: stageEl.querySelector("#genesisSlider"),
      timeBadgeEl: stageEl.querySelector("#genesisTimeBadge"),
      playBtnEl: stageEl.querySelector("#genesisPlayBtn"),
    };
    scene3d = new G.scene3d.GenesisScene3D(global.THREE, canvasEl);
    const modes = stageEl.querySelectorAll(".cosmo-bar [data-mode]");
    for (const button of modes) {
      button.addEventListener("click", () => {
        scene3d.setViewMode(button.dataset.mode);
        for (const item of modes) item.setAttribute("aria-pressed", String(item === button));
      });
    }
    G.bindPointer(canvasEl, scene3d, hit => {
      const ep = currentEpoch();
      if (hit && ep && stageEls) {
        ui.selectedHit = hit;
        stageEls.cardEl.dataset.kind = "inspect";
        stageEls.cardEl.hidden = false;
        G.panel.renderInspectPanel(stageEls.cardEl, hit, ep, () => { stageEls.cardEl.hidden = true; });
      }
    });

    stageEl.querySelector("#genesisZoomIn").addEventListener("click", () => scene3d.zoomBy(1.25));
    stageEl.querySelector("#genesisZoomOut").addEventListener("click", () => scene3d.zoomBy(0.8));
    stageEl.querySelector("#genesisZoomFit").addEventListener("click", () => scene3d.resetCamera());
    stageEls.sliderEl.addEventListener("input", ev => showIndex(Number(ev.target.value)));
    stageEls.playBtnEl.addEventListener("click", togglePlay);
    stageEl.querySelector("#genesisCouncilBtn").addEventListener("click", () => {
      const wasOpen = !stageEls.cardEl.hidden && stageEls.cardEl.dataset.kind === "council";
      if (wasOpen) { stageEls.cardEl.hidden = true; return; }
      stageEls.cardEl.dataset.kind = "council";
      stageEls.cardEl.hidden = false;
      G.panel.renderCouncilPanel(stageEls.cardEl, currentEpoch(), () => { stageEls.cardEl.hidden = true; });
    });
    global.addEventListener("resize", () => { if (ui.active && scene3d) scene3d.updateCamera(); });
  }

  function currentEpoch() {
    return ui.cache.get(ui.meta?.epochs?.[ui.idx]) || null;
  }

  async function fetchEpoch(key) {
    if (ui.cache.has(key)) return ui.cache.get(key);
    const cache = ui.cache;
    const dir = (ui.worldMeta.epochs_dir_rel || ("data/" + ui.worldMeta.world_id + "/epochs")).replace(/\/+$/, "");
    const res = await fetch(dir + "/" + encodeURIComponent(key) + ".json", { cache: "no-cache" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const ep = await res.json();
    cache.set(key, ep);
    return ep;
  }

  function syncMenus(ep) {
    if (!ui.active || !ep) return;
    G.graph.sync(ep);
    G.entities.sync(ep);
    if (ui.epoch !== ep) {
      if (stageEls?.cardEl.dataset.kind === "inspect") stageEls.cardEl.hidden = true;
      ui.selectedHit = null;
      ui.epoch = ep;
      ui.analytics = G.analytics.sliceAt(ui.meta, ep);
    }
    G.worldTab.sync(ui.analytics, jumpToTick, ep.frame);
    G.statisticsTab.sync(ui.analytics, ep.frame);
  }

  const slider = document.getElementById("timeSlider");
  slider.addEventListener("input", ev => {
    if (!ui.active) return;
    ev.stopImmediatePropagation();
    showIndex(Number(slider.value));
  });
  const loadBundle = V.loadBundle;
  V.loadBundle = (bundle, source) => {
    if (ui.active && bundle?.world_id) setActive(false);
    return loadBundle(bundle, source);
  };
  const legacyTab = V.renderTabIfNeeded;
  V.renderTabIfNeeded = (id, force) => {
    if (ui.active && ["graphTab", "agentsTab", "worldMapTab", "worldTab", "rewardsTab"].includes(id)) {
      syncMenus(currentEpoch());
      return;
    }
    return legacyTab(id, force);
  };
  document.addEventListener("click", ev => {
    if (ui.active && ev.target.closest('[data-drawer="info"]')) syncMenus(currentEpoch());
  });

  function renderEpoch(ep) {
    if (!ep || !stageEls) return;
    const frame = ep.frame || {};
    syncMenus(ep);
    scene3d.syncFrame(frame);
    const sites = (frame.sites || []).length;
    const edges = (frame.edges || []).length;
    const structs = (frame.structures || []).length;
    const totals = frame.totals || {};
    const tc = frame.time_concept;
    const tcTxt = tc ? " · " + tc.name + " " + (ep.tick / tc.ticks_per_unit).toFixed(2) : "";
    slider.value = stageEls.sliderEl.value = String(ui.idx);
    document.getElementById("timeLabel").textContent = "Step " + ep.tick;
    stageEls.timeBadgeEl.textContent = "Step " + ep.tick + tcTxt;
    stageEls.statsEl.textContent =
      "領域 " + sites + " · 接続 " + edges + " · 構造 " + structs + " · 自由 " + (totals.free_j || 0) + "J";
    const merlin = ep.council && ep.council.merlin;
    stageEls.noteEl.textContent = merlin
      ? "⚖ " + (merlin.purpose || merlin.statement || "")
      : (sites ? "自然更新のみ（Merlin裁定なし）" : "無（空の空間）");
    if (!stageEls.cardEl.hidden && stageEls.cardEl.dataset.kind === "council") {
      G.panel.renderCouncilPanel(stageEls.cardEl, ep, () => { stageEls.cardEl.hidden = true; });
    }
  }

  async function showIndex(idx) {
    const keys = ui.meta?.epochs || [];
    if (!keys.length) return;
    const clamped = Math.max(0, Math.min(keys.length - 1, idx));
    const cache = ui.cache;
    const seq = ++request;
    const ep = await fetchEpoch(keys[clamped]);
    if (!ui.active || cache !== ui.cache || seq !== request) return;
    ui.idx = clamped;
    renderEpoch(ep);
  }

  function togglePlay() {
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
      if (stageEls) stageEls.playBtnEl.textContent = "▶";
      return;
    }
    if (stageEls) stageEls.playBtnEl.textContent = "Ⅱ";
    playTimer = setInterval(() => {
      const n = ui.meta?.epochs?.length;
      if (n) showIndex((ui.idx + 1) % n);
    }, 520);
  }

  function setActive(on) {
    if (!on) {
      G.graph?.reset();
      G.entities?.reset();
      G.worldTab?.reset();
      G.statisticsTab?.reset();
      ui.epoch = ui.analytics = null;
      ui.selectedHit = null;
      ui.cache = new Map();
      ui.meta = null;
      if (stageEls) stageEls.cardEl.hidden = true;
    }
    ui.active = Boolean(on);
    document.body.classList.toggle("genesis-mode", ui.active);
    const back = document.querySelector("header .shell-return");
    if (back) {
      back.dataset.originalLabel ??= back.textContent;
      back.textContent = ui.active ? "← 3D観測へ" : back.dataset.originalLabel;
    }
    if (stageEls) stageEls.stageEl.hidden = !ui.active;
    if (scene3d) scene3d.setActive(ui.active);
    const mapTab = document.getElementById("worldMapTab");
    for (const child of mapTab.children) {
      if (child !== stageEls?.stageEl && !child.classList.contains("shell-panel")) {
        child.style.display = ui.active ? "none" : "";
      }
    }
    if (!ui.active && playTimer) togglePlay();
  }

  async function loadGenesisWorld(worldMeta, meta) {
    if (ui.active) setActive(false);
    dependencies ??= ensureDeps().catch(error => {
      dependencies = null;
      throw error;
    });
    await dependencies;
    if (V.state.bundle?.format !== "genesis_v2" || V.state.bundle.world_id !== worldMeta.world_id) return;
    ensureStageDom();
    ui.worldMeta = worldMeta;
    ui.meta = meta;
    ui.cache = new Map();
    const keys = meta.epochs || [];
    V.worldView?.stop();
    slider.max = stageEls.sliderEl.max = String(Math.max(0, keys.length - 1));
    setActive(true);
    ui.idx = 0;
    if (keys.length) await showIndex(keys.length - 1);
    else renderEpoch({ tick: 0, frame: { sites: [], edges: [], structures: [] } });
    if (!ui.active || ui.meta !== meta) return;
    V.setStatus("Plan 2 創世基盤 3D 読込済: <strong>" + V.esc(meta.label || meta.world_id) + "</strong>（地球プリセット 0）", false);
  }

  G.loader = { loadGenesisWorld, setActive, isActive: () => ui.active };
})(window);
