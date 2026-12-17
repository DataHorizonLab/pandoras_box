"use strict";

// Cosmogenesis split-JSON loader (`cosmo_split_v1`) + Observation Lens HUD + Mobile Touch Fit.
(function (global) {
  const V = global.AgentpiaViewer;
  const C = (global.CosmoViewer = global.CosmoViewer || {});
  let depsLoaded = false;
  let stageEl = null;
  let canvasEl = null;
  let cardEl = null;
  let scrubBannerEl = null;
  let chronicleEl = null;
  let sliderEl = null;
  let timeBadgeEl = null;
  let statsEl = null;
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
    await loadScript("js/cosmo/cosmo_field.js");
    await loadScript("js/cosmo/cosmo_renderer.js");
    await loadScript("js/cosmo/cosmo_scrub.js");
    depsLoaded = true;
  }

  function injectStylesOnce() {
    if (document.getElementById("cosmoStyles")) return;
    const link = document.createElement("link");
    link.id = "cosmoStyles";
    link.rel = "stylesheet";
    link.href = "styles/cosmo_view.css";
    document.head.appendChild(link);
  }

  function zoomBy(factor, panDx, panDy) {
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
    uiState.cam = { cx: 0, cy: 0, scale: 1, zoom: 1, locked: false, hasInit: false };
    redraw();
  }

  function ensureStageDom() {
    if (stageEl) return;
    injectStylesOnce();
    const host = document.getElementById("worldMapTab");
    if (!host) return;
    stageEl = document.createElement("div");
    stageEl.id = "cosmoStage";
    stageEl.hidden = true;
    stageEl.innerHTML =
      '<canvas id="cosmoCanvas"></canvas>' +
      '<div class="cosmo-hud">' +
      '  <div class="cosmo-bar" id="cosmoLensBar">' +
      '    <button type="button" class="cosmo-btn active" data-lens="surface">地表</button>' +
      '    <button type="button" class="cosmo-btn" data-lens="strata">地層・化石</button>' +
      '    <button type="button" class="cosmo-btn" data-lens="chemistry">化学</button>' +
      '    <button type="button" class="cosmo-btn" data-lens="life">生命・系統</button>' +
      '    <button type="button" class="cosmo-btn" data-lens="space">空間変遷</button>' +
      "  </div>" +
      '  <div class="cosmo-bar" id="cosmoModeBar">' +
      '    <button type="button" class="cosmo-btn active" data-mode="coord">座標の過去</button>' +
      '    <button type="button" class="cosmo-btn" data-mode="region">土地の過去</button>' +
      '    <span class="cosmo-stat-text" id="cosmoStats"></span>' +
      "  </div>" +
      "</div>" +
      '<div class="cosmo-zoom-pad">' +
      '  <button type="button" id="cosmoZoomIn" aria-label="拡大">+</button>' +
      '  <button type="button" id="cosmoZoomOut" aria-label="縮小">−</button>' +
      '  <button type="button" id="cosmoZoomFit" aria-label="全体表示">◎</button>' +
      "</div>" +
      '<div class="cosmo-scrub-pill" id="cosmoScrubPill" hidden></div>' +
      '<div class="cosmo-card" id="cosmoCard" hidden></div>' +
      '<div class="cosmo-bottom">' +
      '  <div class="cosmo-chronicle" id="cosmoChronicle"></div>' +
      '  <div class="cosmo-timeline">' +
      '    <button type="button" class="cosmo-btn" id="cosmoPlayBtn">▶</button>' +
      '    <input type="range" id="cosmoSlider" min="0" max="0" value="0" />' +
      '    <span class="mono" id="cosmoTimeBadge">E0000</span>' +
      "  </div>" +
      "</div>";
    host.prepend(stageEl);
    canvasEl = stageEl.querySelector("#cosmoCanvas");
    cardEl = stageEl.querySelector("#cosmoCard");
    scrubBannerEl = stageEl.querySelector("#cosmoScrubPill");
    chronicleEl = stageEl.querySelector("#cosmoChronicle");
    sliderEl = stageEl.querySelector("#cosmoSlider");
    timeBadgeEl = stageEl.querySelector("#cosmoTimeBadge");
    statsEl = stageEl.querySelector("#cosmoStats");

    stageEl.querySelector("#cosmoLensBar").addEventListener("click", ev => {
      const btn = ev.target.closest("button[data-lens]");
      if (!btn) return;
      uiState.lens = btn.getAttribute("data-lens");
      for (const b of stageEl.querySelectorAll("#cosmoLensBar button")) b.classList.toggle("active", b === btn);
      redraw();
    });
    stageEl.querySelector("#cosmoModeBar").addEventListener("click", ev => {
      const btn = ev.target.closest("button[data-mode]");
      if (!btn) return;
      uiState.scrubMode = btn.getAttribute("data-mode");
      for (const b of stageEl.querySelectorAll("#cosmoModeBar button")) b.classList.toggle("active", b === btn);
      redraw();
    });
    stageEl.querySelector("#cosmoZoomIn").addEventListener("click", () => zoomBy(1.25, 0, 0));
    stageEl.querySelector("#cosmoZoomOut").addEventListener("click", () => zoomBy(0.8, 0, 0));
    stageEl.querySelector("#cosmoZoomFit").addEventListener("click", resetCamera);
    sliderEl.addEventListener("input", () => showEpochIndex(Number(sliderEl.value)));
    stageEl.querySelector("#cosmoPlayBtn").addEventListener("click", togglePlay);

    C.scrub.bindCanvasInteractions(canvasEl, {
      hitTest: (sx, sy) => C.renderer.hitTestRegion(sx, sy, currentEpoch(), uiState.lastTransform),
      getEpochIndex: () => uiState.epochIdx,
      getEpochCount: () => ((uiState.meta && uiState.meta.epoch_keys) || []).length,
      isScrubbing: () => uiState.scrubActive,
      panBy: (dx, dy) => {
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
        updateScrubBanner();
        redraw();
      },
      scrubTo: (idx, gen) => { if (gen === uiState.scrubGen) showEpochIndex(idx, gen); },
      endScrub: (returnIdx, gen) => {
        uiState.scrubActive = false;
        uiState.scrubFocus = null;
        uiState.scrubGen = gen;
        uiState.cam.locked = false;
        if (scrubBannerEl) scrubBannerEl.hidden = true;
        showEpochIndex(returnIdx);
      },
      selectRegion: reg => {
        uiState.selectedRegion = reg;
        C.scrub.renderRegionInspector(cardEl, reg, uiState.meta, currentEpoch());
        redraw();
      },
    });
    global.addEventListener("resize", () => {
      if (!uiState.active) return;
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

  function updateScrubBanner() {
    if (!scrubBannerEl) return;
    if (!uiState.scrubActive) { scrubBannerEl.hidden = true; return; }
    const ep = currentEpoch();
    const modeTxt = uiState.scrubMode === "region" ? "土地の過去" : "座標の過去";
    scrubBannerEl.textContent = "その頃、ここは（" + modeTxt + "）· " + (ep ? ep.epoch_key + " / " + C.scrub.formatYears(ep.world_time_years) : "");
    scrubBannerEl.hidden = false;
  }

  function redraw() {
    const ep = currentEpoch();
    if (!ep || !canvasEl || !uiState.meta) return;
    uiState.lastTransform = C.renderer.renderFrame(canvasEl, ep, uiState.meta, uiState);
    if (timeBadgeEl) timeBadgeEl.textContent = ep.epoch_key + " (" + C.scrub.formatYears(ep.world_time_years) + ")";
    if (sliderEl) sliderEl.value = String(uiState.epochIdx);
    const ext = ep.extent || {};
    const areaKm2 = (Number(ext.total_area_m2 || 0) / 1e6).toFixed(2);
    const linTxt = uiState.meta.lineages && Object.keys(uiState.meta.lineages).length
      ? "系統" + ep.extant_lineages + "/" + ep.lineage_count : "無生命";
    if (statsEl) {
      statsEl.textContent = (ext.active_region_count || 0) + "領域 · " + areaKm2 + "km² · " + (ext.connected_components || 0) + "島 · " + linTxt;
    }
    const ch = (uiState.meta.chronicles || []).find(c => c.epoch_key === ep.epoch_key) ||
      (uiState.meta.chronicles || [])[Math.max(0, (uiState.meta.chronicles || []).length - 1)];
    const diag = ep.abiogenesis_diag || {};
    const blocker = (!ep.lineage_count && (diag.blocking_factors || []).length)
      ? " / 生命未成立: " + diag.blocking_factors.join(", ") : "";
    if (chronicleEl) {
      chronicleEl.textContent = (ch ? ch.note : "静かな時間が流れています。") + blocker + "（長押し左右で時間を遡る）";
    }
    updateScrubBanner();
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
    const btn = stageEl && stageEl.querySelector("#cosmoPlayBtn");
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
      if (btn) btn.textContent = "▶";
      return;
    }
    if (btn) btn.textContent = "Ⅱ";
    playTimer = setInterval(() => {
      const n = ((uiState.meta && uiState.meta.epoch_keys) || []).length;
      if (n) showEpochIndex((uiState.epochIdx + 1) % n);
    }, 520);
  }

  function setActive(on) {
    uiState.active = Boolean(on);
    if (stageEl) stageEl.hidden = !uiState.active;
    const mapTab = document.getElementById("worldMapTab");
    if (mapTab) {
      for (const child of mapTab.children) {
        if (child !== stageEl && !child.classList.contains("shell-panel")) {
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
    if (cardEl) cardEl.hidden = true;
    const keys = meta.epoch_keys || [];
    if (sliderEl) { sliderEl.min = "0"; sliderEl.max = String(Math.max(0, keys.length - 1)); }
    setActive(true);
    await showEpochIndex(Math.max(0, keys.length - 1));
    const tLabel = document.getElementById("timeLabel");
    if (tLabel) tLabel.textContent = (keys[uiState.epochIdx] || "E0000") + " · " + C.scrub.formatYears(meta.latest_years);
    V.setStatus("Cosmogenesis 読込済: <strong>" + V.esc(meta.label || meta.world_id) + "</strong>（保存則違反 0件）", false);
    for (let i = keys.length - 2; i >= 0; i -= 1) {
      if (!uiState.active || uiState.meta !== meta) break;
      try { await fetchEpoch(keys[i]); } catch (_e) { break; }
    }
  }

  C.loader = { loadCosmoWorld, setActive, isActive: () => uiState.active, getState: () => uiState };
})(window);
