"use strict";

(function (global) {
  const V = global.AgentpiaViewer;
  const C = V.worldContext;
  const D = V.worldDynamicLayer;
  const P = V.worldPlayback;
  const { worldUI, worldEl } = C;

  function renderIntradayFrameOnly() {
    if (!V.state.bundle || !worldEl("worldMapSvg")) return;
    const ctx = C.buildWorldContext();
    if (!ctx.hasSpatial) {
      renderWorldMap();
      return;
    }
    D.updateIntradayHud(ctx, false);
    V.worldRenderMode.render(ctx, { dynamicOnly: true });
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

    D.updateIntradayHud(ctx, true);
    D.updateSpatialHeader(ctx);
    V.worldRenderMode.render(ctx);
    D.updateWorldPanels(ctx, maxDays, day => {
      playback.stopPlayback();
      worldUI.day = day;
      renderWorldMap();
    });
    C.renderWorldDetail(ctx);
  }

  function bindWorldViewEvents() {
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
    V.worldMapInput.bind(V.worldRenderMode);
  }

  V.worldView = {
    render: renderWorldMap,
    stop: playback.stopPlayback,
    resetForBundle() {
      playback.stopPlayback();
      V.worldRenderMode.reset();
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
