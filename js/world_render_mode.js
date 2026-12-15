"use strict";

(function (V) {
  const { worldEl, worldUI } = V.worldContext;
  const defaults = { yaw: -.18, camPreset: "character", follow: true, cutaway: false, visionOverlay: false };
  Object.assign(worldUI, defaults);
  const host = worldEl("worldMapWrap");
  const select = worldEl("worldRenderMode");
  const svg = V.worldSvgBackend;
  const status = document.createElement("span");
  status.className = "world-mode-status";
  status.setAttribute("role", "status");
  host.append(status);
  let active = svg;
  let requested = "hd2d";
  let ctx;
  let loading;
  let failed = false;

  function showSvg() {
    loading = null;
    if (active !== svg) active.dispose();
    active = svg;
    svg.mount(host);
    select.value = "svg";
    status.textContent = failed ? "SVG · HD-2D 利用不可" : "SVG";
  }

  function fallback(error) {
    console.warn("HD-2D → SVG", error);
    failed = true;
    requested = "svg";
    showSvg();
    if (ctx?.hasSpatial) svg.render(ctx);
  }

  function start() {
    select.value = "hd2d";
    status.textContent = "HD-2D 読込中…";
    const ticket = {};
    loading = ticket;
    V.hd2dLoader.load().then(H => {
      if (ticket !== loading) return;
      svg.dispose();
      active = H.createBackend(fallback);
      active.mount(host);
      active.render(ctx);
      status.textContent = "HD-2D";
      loading = null;
    }).catch(error => {
      if (ticket === loading) fallback(error);
    });
  }

  function render(context, opts = {}) {
    ctx = context;
    select.disabled = !ctx.hasSpatial;
    if (!ctx.hasSpatial) {
      svg.dispose();
      showSvg();
      status.textContent = "模式図";
      V.worldSchematic.renderSchematicSvg(ctx, worldUI, worldEl("worldMapSvg"));
      return;
    }
    if (requested === "svg" && active !== svg) showSvg();
    if (active === svg) {
      svg.render(ctx, opts);
      if (requested === "hd2d" && !loading) start();
      else if (!loading) showSvg();
    } else {
      try {
        active.render(ctx, opts);
      } catch (error) {
        fallback(error);
      }
    }
  }

  function setMode(mode) {
    requested = mode === "hd2d" ? mode : "svg";
    failed = false;
    if (requested === "svg") showSvg();
    if (ctx) render(ctx);
  }

  function resize() {
    if (ctx?.hasSpatial) active.resize(host.clientWidth, host.clientHeight);
  }

  select.addEventListener("change", () => setMode(select.value));
  if (window.ResizeObserver) new ResizeObserver(resize).observe(host);
  else window.addEventListener("resize", resize);

  V.worldRenderMode = {
    render, resize, setMode,
    getDebugState: () => active.getDebugState?.() || { mode: "svg" },
    refreshCutaway() {
      if (ctx?.hasSpatial && active !== svg) render(ctx);
    },
    preset(name) {
      Object.assign(worldUI, { camPreset: name, follow: name === "character", zoom: 1, panX: 0, panY: 0 });
      this.updateViewport(worldUI);
    },
    pan(dx, dy) {
      const delta = this.panDelta(dx, dy);
      if (active !== svg) worldUI.follow = false;
      worldUI.panX += delta.x;
      worldUI.panY += delta.y;
      this.updateViewport(worldUI);
    },
    get context() { return ctx; },
    getMode: () => active === svg ? "svg" : "hd2d",
    pick: pointer => active.pick(pointer),
    panDelta(dx, dy) {
      if (active !== svg) return active.panDelta(dx, dy);
      const scale = worldEl("worldMapSvg").getScreenCTM()?.a || 1;
      return { x: dx / scale, y: dy / scale };
    },
    updateViewport(viewport) {
      if (!ctx?.hasSpatial) return;
      active.updateViewport(viewport);
      worldEl("worldZoomReset").textContent = Math.round(viewport.zoom * 100) + "%";
    },
    reset() {
      Object.assign(worldUI, defaults);
      ctx = null;
      svg.dispose();
      showSvg();
    },
  };
})(window.AgentpiaViewer);
