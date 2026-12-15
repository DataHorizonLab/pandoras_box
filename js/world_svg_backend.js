"use strict";

(function (global) {
  const V = global.AgentpiaViewer;
  const C = V.worldContext;
  const S = V.worldStaticLayer;
  const D = V.worldDynamicLayer;
  const { worldUI, worldEl } = C;

  let lastStaticKey = null;
  let lastBounds = null;
  let snapshot;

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

  function updateViewport(viewport = worldUI) {
    const b = lastBounds;
    const map = worldEl("worldMapSvg");
    if (!b || !map) return;
    const { minX, minY, w, h } = resolveBoundsBox(b);
    const padX = w * 0.025;
    const padY = h * 0.045;
    const baseW = w + 2 * padX;
    const baseH = h + 2 * padY;
    const z = Math.max(0.5, Math.min(5, viewport.zoom || 1));
    const vw = baseW / z;
    const vh = baseH / z;
    const vx = minX - padX + baseW / 2 - (viewport.panX || 0) - vw / 2;
    const vy = minY - padY + baseH / 2 - (viewport.panY || 0) - vh / 2;
    map.setAttribute("viewBox", [vx, vy, vw, vh].map(n => n.toFixed(2)).join(" "));
    const reset = worldEl("worldZoomReset");
    if (reset) reset.textContent = Math.round(z * 100) + "%";
  }

  function render(ctx, { dynamicOnly } = {}) {
    const cs = ctx.spSnap.coordinate_system || {};
    const b = cs.bounds || {};
    lastBounds = b;
    const box = resolveBoundsBox(b);
    const layers = ctx.spSnap.layers || {};
    const map = worldEl("worldMapSvg");
    const selectedLocId = worldUI.selectionKind === "location" ? worldUI.selectedLocation || "" : "";

    if (snapshot !== ctx.spSnap) lastStaticKey = null;
    snapshot = ctx.spSnap;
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
      if (!dynamicOnly) updateViewport();
      return;
    }

    lastStaticKey = staticKey;
    const dynamicMarkup = D.buildDynamicLayerMarkup(ctx, worldLayerEnabled);
    const weatherMarkup = D.drawWeatherOverlay(ctx.environment || null, box.minX, box.minY, box.w, box.h, ctx);
    updateViewport();
    map.innerHTML = S.buildStaticSvgShell(ctx, box, worldLayerEnabled, selectedLocId, dynamicMarkup, weatherMarkup);

    const terrainCount = S.countTerrainFeatures(layers);
    const note = worldEl("artLayerNote");
    if (note) {
      note.textContent = terrainCount
        ? "地形・道路・橋・移動経路は確定済みの世界状態を描画しています。施設外観と小物は表示用です。"
        : "地形データ未生成：草地風の背景・施設外観・小物は表示用（世界の実体ではありません）。道路・河川・森林・移動経路のデータはありません。";
    }
  }

  function pick(pointer) {
    const el = pointer.target?.closest?.("[data-person],[data-location]");
    if (!el) return null;
    const { person, location, ghost } = el.dataset;
    return person ? { kind: "agent", id: person, ghost: ghost === "1" } : { kind: "location", id: location };
  }

  V.worldSvgBackend = {
    mount(host) {
      host.querySelector("#worldMapSvg").style.display = "";
    },
    render,
    updateViewport,
    resize(w, h) {
      if (w && h) updateViewport();
    },
    pick,
    dispose() {
      lastBounds = null;
      lastStaticKey = null;
      snapshot = null;
      worldEl("worldMapSvg").style.display = "none";
    },
  };
  V.worldMapLayout = { resolveBoundsBox, worldLayerEnabled };
})(window);
