"use strict";

// World View coordinator: viewport pan/zoom viewBox updates, delegated SVG events, and static/dynamic layer rendering.
(function (global) {
  const V = global.AgentpiaViewer;
  const C = V.worldContext;
  const Sc = V.worldSchematic;
  const S = V.worldStaticLayer;
  const D = V.worldDynamicLayer;
  const P = V.worldPlayback;
  const { worldUI, worldEl } = C;

  let lastStaticKey = null;
  let lastBounds = null;
  let latestCtx = null;

  function worldLayerEnabled(name) {
    const el = document.querySelector('.worldLayerFilter[value="' + name + '"]');
    return el ? Boolean(el.checked) : true;
  }

  function resolveBoundsBox(b) {
    const minX = S.num(b.min_x);
    const minY = S.num(b.min_y);
    const maxX = S.num(b.max_x, S.num(b.width, 1000));
    const maxY = S.num(b.max_y, S.num(b.height, 600));
    return { minX, minY, maxX, maxY, w: Math.max(10, maxX - minX), h: Math.max(10, maxY - minY) };
  }

  function updateViewBoxOnly(boundsOverride) {
    const b = boundsOverride || lastBounds;
    const map = worldEl("worldMapSvg");
    if (!b || !map) return;
    const { minX, minY, w, h } = resolveBoundsBox(b);
    const padX = w * 0.025;
    const padY = h * 0.045;
    const baseW = w + 2 * padX;
    const baseH = h + 2 * padY;
    const z = Math.max(0.5, Math.min(5, worldUI.zoom || 1));
    const vw = baseW / z;
    const vh = baseH / z;
    const vx = minX - padX + baseW / 2 - (worldUI.panX || 0) - vw / 2;
    const vy = minY - padY + baseH / 2 - (worldUI.panY || 0) - vh / 2;
    map.setAttribute("viewBox", [vx, vy, vw, vh].map(n => n.toFixed(2)).join(" "));
    const reset = worldEl("worldZoomReset");
    if (reset) reset.textContent = Math.round(z * 100) + "%";
  }

  function renderCoordinateSvg(ctx, dynamicOnly) {
    const cs = ctx.spSnap.coordinate_system || {};
    const b = cs.bounds || {};
    lastBounds = b;
    const box = resolveBoundsBox(b);
    const layers = ctx.spSnap.layers || {};
    const map = worldEl("worldMapSvg");
    const selectedLocId = worldUI.selectionKind === "location" ? worldUI.selectedLocation || "" : "";

    const staticKey = [
      V.state.bundle?.world_id || "",
      V.currentTimeKey() || "",
      worldUI.day,
      ctx.spSnap.terrain_version ?? 0,
      ctx.spSnap.event_seq ?? 0,
      worldLayerEnabled("grid") ? 1 : 0,
      worldLayerEnabled("public") ? 1 : 0,
      worldLayerEnabled("private") ? 1 : 0,
      selectedLocId,
    ].join("|");

    // Fast path: static background unchanged -> update #worldDynamicLayer and #worldAtmosphereLayer!
    const dynLayer = map.querySelector("#worldDynamicLayer");
    const atmLayer = map.querySelector("#worldAtmosphereLayer");
    if (dynLayer && staticKey === lastStaticKey) {
      dynLayer.innerHTML = D.buildDynamicLayerMarkup(ctx, worldLayerEnabled);
      if (atmLayer) {
        atmLayer.innerHTML = D.drawWeatherOverlay(ctx.environment || null, box.minX, box.minY, box.w, box.h, ctx);
      }
      if (!dynamicOnly) updateViewBoxOnly(b);
      return;
    }

    lastStaticKey = staticKey;
    const dynamicMarkup = D.buildDynamicLayerMarkup(ctx, worldLayerEnabled);
    const weatherMarkup = D.drawWeatherOverlay(ctx.environment || null, box.minX, box.minY, box.w, box.h, ctx);
    updateViewBoxOnly(b);
    map.innerHTML = S.buildStaticSvgShell(ctx, box, worldLayerEnabled, selectedLocId, dynamicMarkup, weatherMarkup);

    const terrainCount = S.countTerrainFeatures(layers);
    const note = worldEl("artLayerNote");
    if (note) {
      note.textContent = terrainCount
        ? "地形・道路・橋・移動経路は確定済みの世界状態を描画しています。施設外観と小物は表示用です。"
        : "地形データ未生成：草地風の背景・施設外観・小物は表示用（世界の実体ではありません）。道路・河川・森林・移動経路のデータはありません。";
    }
  }

  function renderIntradayFrameOnly() {
    if (!V.state.bundle || !worldEl("worldMapSvg")) return;
    const ctx = C.buildWorldContext();
    latestCtx = ctx;
    if (!ctx.hasSpatial) {
      renderWorldMap();
      return;
    }
    D.updateIntradayHud(ctx, false);
    renderCoordinateSvg(ctx, true);
  }

  const playback = P.createPlaybackController({
    renderWorldMap,
    renderIntradayFrameOnly,
  });

  function renderWorldMap() {
    if (!V.state.bundle || !worldEl("worldMapSvg")) return;
    if (worldUI.lastWorldId !== V.state.bundle.world_id) {
      worldUI.lastWorldId = V.state.bundle.world_id;
      worldUI.zoom = 1;
      worldUI.panX = 0;
      worldUI.panY = 0;
    }
    const tip = worldEl("worldTooltip");
    if (tip) tip.hidden = true;
    const maxDays = C.worldDays();
    worldUI.day = Math.max(1, Math.min(worldUI.day, maxDays));
    const ctx = C.buildWorldContext();
    latestCtx = ctx;

    D.updateIntradayHud(ctx, true);
    D.updateSpatialHeader(ctx);
    if (ctx.hasSpatial) {
      renderCoordinateSvg(ctx, false);
    } else {
      Sc.renderSchematicSvg(ctx, worldUI, worldEl("worldMapSvg"));
    }
    D.updateWorldPanels(ctx, maxDays, day => {
      playback.stopPlayback();
      worldUI.day = day;
      renderWorldMap();
    });
    C.renderWorldDetail(ctx);
  }

  function applyZoom(factor) {
    worldUI.zoom = Math.max(0.5, Math.min(5, (worldUI.zoom || 1) * factor));
    if (lastBounds) updateViewBoxOnly();
    else renderWorldMap();
  }

  function bindMapInteractions() {
    // Single delegated listener on #worldMapSvg (zero per-frame addEventListener churn)
    const mapSvg = worldEl("worldMapSvg");
    if (mapSvg) {
      mapSvg.addEventListener("click", e => {
        const ctx = latestCtx;
        if (!ctx) return;
        const pEl = e.target.closest("[data-person]");
        if (pEl) {
          const p = ctx.placements.get(pEl.dataset.person);
          if (p) C.selectAgent(p);
          return;
        }
        const lEl = e.target.closest("[data-location]");
        if (lEl) {
          const l = ctx.locs.find(x => x.id === lEl.dataset.location);
          if (l) C.selectLocation(l);
        }
      });
      mapSvg.addEventListener("pointermove", e => {
        const ctx = latestCtx;
        const tip = worldEl("worldTooltip");
        if (!ctx || worldUI.dragging) { if (tip) tip.hidden = true; return; }
        const pEl = e.target.closest("[data-person]");
        if (pEl) {
          const p = ctx.placements.get(pEl.dataset.person);
          if (p) { C.showTooltip(p, e, pEl.dataset.ghost === "1"); return; }
        }
        const lEl = e.target.closest("[data-location]");
        if (lEl && ctx.hasSpatial) {
          const l = ctx.locs.find(x => x.id === lEl.dataset.location);
          if (l) {
            C.showLocTooltip(l, (ctx.byLoc.get(l.id) || []).length, (ctx.ghostByLoc.get(l.id) || []).length, e);
            return;
          }
        }
        if (tip) tip.hidden = true;
      });
      mapSvg.addEventListener("pointerleave", () => {
        const tip = worldEl("worldTooltip");
        if (tip) tip.hidden = true;
      });
    }

    const mapWrap = worldEl("worldMapWrap");
    if (mapWrap) {
      mapWrap.addEventListener("wheel", e => {
        if (!V.state.bundle?.spatial) return;
        e.preventDefault();
        applyZoom(e.deltaY < 0 ? 1.15 : 0.87);
      }, { passive: false });
      mapWrap.addEventListener("pointerdown", e => {
        if (!V.state.bundle?.spatial || e.target.closest("[data-person],[data-location]")) return;
        worldUI.dragging = true;
        worldUI.dragStartX = e.clientX;
        worldUI.dragStartY = e.clientY;
        worldUI.dragPanX = worldUI.panX;
        worldUI.dragPanY = worldUI.panY;
        mapWrap.style.cursor = "grabbing";
      });
      window.addEventListener("pointermove", e => {
        if (!worldUI.dragging) return;
        const rect = worldEl("worldMapSvg")?.getBoundingClientRect();
        const cs = V.state.bundle?.spatial?.coordinate_system?.bounds || {};
        const wSpan = Number(cs.max_x ?? cs.width ?? 1000) - Number(cs.min_x ?? 0);
        const hSpan = Number(cs.max_y ?? cs.height ?? 600) - Number(cs.min_y ?? 0);
        const scaleX = (wSpan / Math.max(1, worldUI.zoom)) / Math.max(1, rect?.width || 800);
        const scaleY = (hSpan / Math.max(1, worldUI.zoom)) / Math.max(1, rect?.height || 500);
        worldUI.panX = worldUI.dragPanX + (e.clientX - worldUI.dragStartX) * scaleX;
        worldUI.panY = worldUI.dragPanY + (e.clientY - worldUI.dragStartY) * scaleY;
        updateViewBoxOnly();
      });
      window.addEventListener("pointerup", () => {
        if (!worldUI.dragging) return;
        worldUI.dragging = false;
        mapWrap.style.cursor = "grab";
      });
    }
  }

  function bindWorldViewEvents() {
    worldEl("worldZoomIn")?.addEventListener("click", () => applyZoom(1.25));
    worldEl("worldZoomOut")?.addEventListener("click", () => applyZoom(0.8));
    worldEl("worldZoomReset")?.addEventListener("click", () => {
      worldUI.zoom = 1;
      worldUI.panX = 0;
      worldUI.panY = 0;
      if (lastBounds) updateViewBoxOnly();
      else renderWorldMap();
    });
    document.querySelectorAll(".worldLayerFilter").forEach(cb => cb.addEventListener("change", renderWorldMap));
    worldEl("worldPlay")?.addEventListener("click", () =>
      playback.isPlaying() ? playback.stopPlayback() : playback.startPlayback()
    );
    worldEl("worldPrev")?.addEventListener("click", () => { playback.stopPlayback(); playback.stepDay(-1); });
    worldEl("worldNext")?.addEventListener("click", () => { playback.stopPlayback(); playback.stepDay(1); });
    worldEl("worldSpeed")?.addEventListener("change", () => {
      if (playback.isPlaying()) playback.startPlayback();
    });
    worldEl("worldMinuteSlider")?.addEventListener("input", e => {
      playback.stopPlayback();
      worldUI.minuteOfDay = Number(e.target.value);
      renderIntradayFrameOnly();
    });
    worldEl("worldFxPreview")?.addEventListener("change", e => {
      if (V.worldAtmosphere) {
        V.worldAtmosphere.setPreviewMode(e.target.value);
        renderIntradayFrameOnly();
      }
    });
    bindMapInteractions();
  }

  V.worldView = {
    render: renderWorldMap,
    stop: playback.stopPlayback,
    resetForBundle() {
      playback.stopPlayback();
      lastStaticKey = null;
      lastBounds = null;
      latestCtx = null;
      worldUI.day = 1;
      worldUI.selectionKind = "agent";
      worldUI.selectedLocation = null;
      worldUI.selectedActivity = null;
    },
    syncSelection(kind, id) {
      worldUI.selectionKind = kind;
      worldUI.selectedLocation = kind === "location" ? id : null;
      worldUI.selectedActivity = null;
      renderWorldMap();
    },
    bindEvents: bindWorldViewEvents,
  };
})(window);
