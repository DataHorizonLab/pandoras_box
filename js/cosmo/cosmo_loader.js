"use strict";

// Cosmogenesis split-JSON loader (`cosmo_split_v1`) + Lightweight 3D Diorama orchestrator.
(function (global) {
  const V = global.AgentpiaViewer;
  const C = (global.CosmoViewer = global.CosmoViewer || {});
  let depsLoaded = false;
  let hudEls = null;
  let scene3d = null;
  let playTimer = null;

  const uiState = {
    active: false, worldMeta: null, meta: null, epochsCache: new Map(), epochIdx: 0,
    lens: "surface", scrubMode: "coord", scrubActive: false, scrubFocus: null, scrubGen: 0,
    selectedRegion: null, lastTransform: null,
    cam: { cx: 0, cy: 0, scale: 1, zoom: 1, locked: false, hasInit: false },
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
    if (depsLoaded) return;
    const files = [
      "js/cosmo/cosmo_field.js",
      "js/cosmo/cosmo_renderer.js",
      "js/cosmo/cosmo_terrain_data.js",
      "js/cosmo/cosmo_mesh_builder.js",
      "js/cosmo/cosmo_water_accents.js",
      "js/cosmo/cosmo_lighting.js",
      "js/cosmo/cosmo_scene3d.js",
      "js/cosmo/cosmo_hud.js",
      "js/cosmo/cosmo_magi_panel.js",
      "js/cosmo/cosmo_scrub.js",
    ];
    const ver = "?v=20261223a";
    for (const f of files) await loadScript(f + ver);
    if (!global.THREE) {
      try {
        global.THREE = await import(new URL("vendor/three.module.min.js", document.baseURI).href);
      } catch (_e) { /* 2D Canvas fallback */ }
    }
    depsLoaded = true;
  }

  function zoomBy(factor, panDx, panDy) {
    if (scene3d) { scene3d.zoomBy(factor, panDx, panDy); return; }
    const prev = uiState.cam.zoom;
    const next = Math.max(0.45, Math.min(4.0, prev * factor));
    const ratio = next / Math.max(0.001, prev);
    uiState.cam.zoom = next;
    if ((uiState.lastTransform && uiState.cam.locked) || panDx || panDy) {
      uiState.cam.locked = true;
      uiState.cam.scale = Math.max(0.001, uiState.cam.scale * ratio);
      uiState.cam.cx -= (panDx || 0) / uiState.cam.scale;
      uiState.cam.cy -= (panDy || 0) / uiState.cam.scale;
    }
    redraw();
  }

  function resetCamera() {
    if (scene3d) { scene3d.setCameraMode(scene3d.camMode); return; }
    uiState.cam = { cx: 0, cy: 0, scale: 1, zoom: 1, locked: false, hasInit: false };
    redraw();
  }

  function ensureStageDom() {
    if (hudEls) return;
    const host = document.getElementById("worldMapTab");
    if (!host) return;
    hudEls = C.hud.createStageHud(host, {
      onLens: l => { uiState.lens = l; redraw(); },
      onCam: c => { if (scene3d) scene3d.setCameraMode(c); },
      onMood: m => { if (scene3d) scene3d.setMood(m); },
      onMode: md => { uiState.scrubMode = md; redraw(); },
      onZoom: f => zoomBy(f, 0, 0),
      onReset: resetCamera,
      onSlide: idx => showEpochIndex(idx),
      onTogglePlay: togglePlay,
      onToggleMagi: () => {
        if (!hudEls || !C.magiPanel) return;
        const wasOpen = !hudEls.cardEl.hidden && hudEls.cardEl.dataset.kind === "magi";
        if (wasOpen) { hudEls.cardEl.hidden = true; return; }
        hudEls.cardEl.dataset.kind = "magi";
        hudEls.cardEl.hidden = false;
        C.magiPanel.renderMagiPanel(hudEls.cardEl, uiState.meta, currentEpoch());
      },
    });
    if (global.THREE && C.scene3d) {
      try { scene3d = new C.scene3d.CosmoScene3D(global.THREE, hudEls.canvasEl); }
      catch (_e) { scene3d = null; }
    }
    C.scrub.bindCanvasInteractions(hudEls.canvasEl, {
      hitTest: (sx, sy) => scene3d ? scene3d.pickRegion(sx, sy) : C.renderer.hitTestRegion(sx, sy, currentEpoch(), uiState.lastTransform),
      getEpochIndex: () => uiState.epochIdx,
      getEpochCount: () => ((uiState.meta && uiState.meta.epoch_keys) || []).length,
      isScrubbing: () => uiState.scrubActive,
      panBy: (dx, dy) => {
        if (scene3d) { scene3d.dragBy(dx, dy); return; }
        if (!uiState.lastTransform) return;
        uiState.cam.locked = true;
        uiState.cam.cx -= dx / uiState.lastTransform.scale;
        uiState.cam.cy -= dy / uiState.lastTransform.scale;
        redraw();
      },
      zoomAt: (factor, panDx, panDy) => zoomBy(factor, panDx, panDy),
      beginScrub: (reg, gen) => {
        uiState.scrubActive = true;
        uiState.scrubFocus = reg;
        uiState.scrubGen = gen;
        uiState.cam.locked = true;
        redraw();
      },
      scrubTo: (idx, gen) => { if (gen === uiState.scrubGen) showEpochIndex(idx, gen); },
      endScrub: (returnIdx, gen) => {
        uiState.scrubActive = false;
        uiState.scrubFocus = null;
        uiState.scrubGen = gen;
        uiState.cam.locked = false;
        if (hudEls) hudEls.scrubBannerEl.hidden = true;
        showEpochIndex(returnIdx);
      },
      selectRegion: reg => {
        uiState.selectedRegion = reg;
        hudEls.cardEl.dataset.kind = "region";
        C.scrub.renderRegionInspector(hudEls.cardEl, reg, uiState.meta, currentEpoch());
        redraw();
      },
    });
    global.addEventListener("resize", () => {
      if (!uiState.active) return;
      if (scene3d) { scene3d.updateCamera(); return; }
      uiState.cam.locked = false;
      uiState.cam.hasInit = false;
      redraw();
    });
  }

  function currentEpoch() {
    const keys = (uiState.meta && uiState.meta.epoch_keys) || [];
    return uiState.epochsCache.get(keys[uiState.epochIdx]) || null;
  }

  async function fetchEpoch(ekey) {
    if (uiState.epochsCache.has(ekey)) return uiState.epochsCache.get(ekey);
    const dir = (uiState.worldMeta.epochs_dir_rel || ("data/" + uiState.worldMeta.world_id + "/epochs")).replace(/\/+$/, "");
    const res = await fetch(dir + "/" + encodeURIComponent(ekey) + ".json", { cache: "no-cache" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const ep = await res.json();
    uiState.epochsCache.set(ekey, ep);
    return ep;
  }

  function redraw() {
    const ep = currentEpoch();
    if (!ep || !hudEls || !uiState.meta) return;
    if (scene3d) scene3d.syncWorld(ep, uiState.meta, uiState);
    else uiState.lastTransform = C.renderer.renderFrame(hudEls.canvasEl, ep, uiState.meta, uiState);
    C.hud.updateHudTelemetry(hudEls, ep, uiState.meta, uiState);
    if (!hudEls.cardEl.hidden && hudEls.cardEl.dataset.kind === "magi" && C.magiPanel) {
      C.magiPanel.renderMagiPanel(hudEls.cardEl, uiState.meta, ep);
    }
  }

  async function showEpochIndex(idx, expectedGen) {
    const keys = (uiState.meta && uiState.meta.epoch_keys) || [];
    if (!keys.length) return;
    const clamped = Math.max(0, Math.min(keys.length - 1, idx));
    const ep = await fetchEpoch(keys[clamped]);
    if (expectedGen !== undefined && expectedGen !== uiState.scrubGen) return;
    if (!ep) return;
    uiState.epochIdx = clamped;
    redraw();
  }

  function togglePlay() {
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
      if (hudEls) hudEls.playBtnEl.textContent = "▶";
      return;
    }
    if (hudEls) hudEls.playBtnEl.textContent = "Ⅱ";
    playTimer = setInterval(() => {
      const n = ((uiState.meta && uiState.meta.epoch_keys) || []).length;
      if (n) showEpochIndex((uiState.epochIdx + 1) % n);
    }, 520);
  }

  function setActive(on) {
    uiState.active = Boolean(on);
    if (hudEls) hudEls.stageEl.hidden = !uiState.active;
    if (scene3d) scene3d.setActive(uiState.active);
    const mapTab = document.getElementById("worldMapTab");
    if (mapTab) {
      for (const child of mapTab.children) {
        if ((!hudEls || child !== hudEls.stageEl) && !child.classList.contains("shell-panel")) {
          child.style.display = uiState.active ? "none" : "";
        }
      }
    }
    if (!uiState.active && playTimer) togglePlay();
  }

  async function loadCosmoWorld(worldMeta, meta) {
    await ensureDeps();
    ensureStageDom();
    uiState.worldMeta = worldMeta;
    uiState.meta = meta;
    uiState.epochsCache = new Map();
    uiState.selectedRegion = null;
    uiState.cam = { cx: 0, cy: 0, scale: 1, zoom: 1, locked: false, hasInit: false };
    if (scene3d) scene3d.cacheKey = "";
    if (hudEls) hudEls.cardEl.hidden = true;
    const keys = meta.epoch_keys || [];
    if (hudEls) { hudEls.sliderEl.min = "0"; hudEls.sliderEl.max = String(Math.max(0, keys.length - 1)); }
    setActive(true);
    await showEpochIndex(Math.max(0, keys.length - 1));
    const tLabel = document.getElementById("timeLabel");
    if (tLabel) tLabel.textContent = (keys[uiState.epochIdx] || "E0000") + " · " + C.scrub.formatYears(meta.latest_years);
    V.setStatus("Cosmogenesis 3D 読込済: <strong>" + V.esc(meta.label || meta.world_id) + "</strong>（保存則違反 0件）", false);
    for (let i = keys.length - 2; i >= 0; i -= 1) {
      if (!uiState.active || uiState.meta !== meta) break;
      try { await fetchEpoch(keys[i]); } catch (_e) { break; }
    }
  }

  C.loader = { loadCosmoWorld, setActive, isActive: () => uiState.active, getState: () => uiState, getScene3D: () => scene3d };
})(window);
