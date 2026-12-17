"use strict";

// Cosmogenesis HUD Builder & Telemetry Updater (camera presets, lighting moods, lenses & timeline).
(function (global) {
  const C = (global.CosmoViewer = global.CosmoViewer || {});

  function injectStylesOnce() {
    if (document.getElementById("cosmoStyles")) return;
    const link = document.createElement("link");
    link.id = "cosmoStyles";
    link.rel = "stylesheet";
    link.href = "styles/cosmo_view.css";
    document.head.appendChild(link);
  }

  function createStageHud(host, callbacks) {
    injectStylesOnce();
    const stageEl = document.createElement("div");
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
      '    <span class="cosmo-sep">|</span>' +
      '    <button type="button" class="cosmo-btn" id="cosmoMagiBtn">🏛 合議</button>' +
      "  </div>" +
      '  <div class="cosmo-bar" id="cosmoViewBar">' +
      '    <button type="button" class="cosmo-btn active" data-cam="diorama">立体</button>' +
      '    <button type="button" class="cosmo-btn" data-cam="map">真上</button>' +
      '    <button type="button" class="cosmo-btn" data-cam="section">断面</button>' +
      '    <span class="cosmo-sep">|</span>' +
      '    <button type="button" class="cosmo-btn active" data-mood="auto" title="惑星時刻連動">自動</button>' +
      '    <button type="button" class="cosmo-btn" data-mood="day" title="昼">☀</button>' +
      '    <button type="button" class="cosmo-btn" data-mood="sunset" title="夕">🌇</button>' +
      '    <button type="button" class="cosmo-btn" data-mood="night" title="夜">🌙</button>' +
      '    <span class="cosmo-sep">|</span>' +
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

    stageEl.querySelector("#cosmoLensBar").addEventListener("click", ev => {
      const btn = ev.target.closest("button[data-lens]");
      if (!btn) return;
      for (const b of stageEl.querySelectorAll("#cosmoLensBar button")) b.classList.toggle("active", b === btn);
      callbacks.onLens(btn.getAttribute("data-lens"));
    });
    stageEl.querySelector("#cosmoViewBar").addEventListener("click", ev => {
      const camBtn = ev.target.closest("button[data-cam]");
      if (camBtn) {
        for (const b of stageEl.querySelectorAll("button[data-cam]")) b.classList.toggle("active", b === camBtn);
        callbacks.onCam(camBtn.getAttribute("data-cam"));
        return;
      }
      const moodBtn = ev.target.closest("button[data-mood]");
      if (moodBtn) {
        for (const b of stageEl.querySelectorAll("button[data-mood]")) b.classList.toggle("active", b === moodBtn);
        callbacks.onMood(moodBtn.getAttribute("data-mood"));
        return;
      }
      const modeBtn = ev.target.closest("button[data-mode]");
      if (modeBtn) {
        for (const b of stageEl.querySelectorAll("button[data-mode]")) b.classList.toggle("active", b === modeBtn);
        callbacks.onMode(modeBtn.getAttribute("data-mode"));
      }
    });
    stageEl.querySelector("#cosmoZoomIn").addEventListener("click", () => callbacks.onZoom(1.25));
    stageEl.querySelector("#cosmoZoomOut").addEventListener("click", () => callbacks.onZoom(0.8));
    stageEl.querySelector("#cosmoZoomFit").addEventListener("click", callbacks.onReset);
    stageEl.querySelector("#cosmoSlider").addEventListener("input", ev => callbacks.onSlide(Number(ev.target.value)));
    stageEl.querySelector("#cosmoPlayBtn").addEventListener("click", callbacks.onTogglePlay);
    stageEl.querySelector("#cosmoMagiBtn").addEventListener("click", () => callbacks.onToggleMagi && callbacks.onToggleMagi());

    return {
      stageEl,
      canvasEl: stageEl.querySelector("#cosmoCanvas"),
      cardEl: stageEl.querySelector("#cosmoCard"),
      scrubBannerEl: stageEl.querySelector("#cosmoScrubPill"),
      chronicleEl: stageEl.querySelector("#cosmoChronicle"),
      sliderEl: stageEl.querySelector("#cosmoSlider"),
      timeBadgeEl: stageEl.querySelector("#cosmoTimeBadge"),
      statsEl: stageEl.querySelector("#cosmoStats"),
      playBtnEl: stageEl.querySelector("#cosmoPlayBtn"),
    };
  }

  function updateHudTelemetry(els, ep, meta, uiState) {
    if (!els || !ep || !meta) return;
    const tc = ep.time_concept || null;
    const orb = ep.orbital || null;
    const lsCount = Array.isArray(ep.light_sources) ? ep.light_sources.length : null;
    const lsTxt = lsCount === null ? "" : lsCount === 0 ? " · 無恒星" : lsCount === 2 ? " · 連星" : "";
    let timeStr = ep.epoch_key + " (" + C.scrub.formatYears(ep.world_time_years) + ")";
    if (tc) {
      const cyc = tc.cycle_index !== undefined ? tc.unit_name + " " + Number(tc.cycle_index).toFixed(1) : tc.unit_name;
      timeStr = "Step " + (ep.step !== undefined ? ep.step : ep.tick) + " · " + (tc.era_name || "") + " (" + cyc + ")" + lsTxt;
    } else if (orb && orb.local_time_label) {
      timeStr = Number(ep.world_time_years || 0) < 1
        ? ep.epoch_key + " (" + orb.local_time_label + ")"
        : ep.epoch_key + " (" + C.scrub.formatYears(ep.world_time_years) + " · " + orb.local_time_label + ")";
    }
    els.timeBadgeEl.textContent = timeStr;
    const topClock = document.querySelector(".shell-clock");
    if (topClock) topClock.textContent = timeStr;
    els.sliderEl.value = String(uiState.epochIdx);
    const ext = ep.extent || {};
    const areaKm2 = (Number(ext.total_area_m2 || 0) / 1e6).toFixed(2);
    const linTxt = meta.lineages && Object.keys(meta.lineages).length
      ? "系統" + ep.extant_lineages + "/" + ep.lineage_count : "無生命";
    els.statsEl.textContent = (ext.active_region_count || 0) + "領域 · " + areaKm2 + "km² · " + linTxt;
    const ch = (meta.chronicles || []).find(c => c.epoch_key === ep.epoch_key) ||
      (meta.chronicles || [])[Math.max(0, (meta.chronicles || []).length - 1)];
    const diag = ep.abiogenesis_diag || {};
    const blocker = (!ep.lineage_count && (diag.blocking_factors || []).length)
      ? " / 生命未成立: " + diag.blocking_factors.join(", ") : "";
    els.chronicleEl.textContent = (ch ? ch.note : "静かな時間が流れています。") + blocker + "（長押し左右で時間を遡る）";
    if (!uiState.scrubActive) {
      els.scrubBannerEl.hidden = true;
    } else {
      const modeTxt = uiState.scrubMode === "region" ? "土地の過去" : "座標の過去";
      els.scrubBannerEl.textContent = "その頃、ここは（" + modeTxt + "）· " + ep.epoch_key + " / " + C.scrub.formatYears(ep.world_time_years);
      els.scrubBannerEl.hidden = false;
    }
  }

  C.hud = { createStageHud, updateHudTelemetry };
})(window);
