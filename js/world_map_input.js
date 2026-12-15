"use strict";

(function (V) {
  const C = V.worldContext;
  const { worldEl } = C;

  function bind(mode, lookup = worldEl, events = window, worldUI = C.worldUI) {
    const host = lookup("worldMapWrap");
    const tip = lookup("worldTooltip");
    const pointers = new Map();
    const hud = event => event.target.closest?.(".hd-cam-hud");
    const hd = () => mode.getMode() === "hd2d";
    let start;
    let span;
    let dragged = false;

    function zoom(factor) {
      if (!mode.context?.hasSpatial) return;
      worldUI.zoom = Math.max(0.5, Math.min(5, worldUI.zoom * factor));
      mode.updateViewport(worldUI);
    }

    function inspect(event, select) {
      const ctx = mode.context;
      if (tip) tip.hidden = true;
      if (!ctx) return;
      const target = mode.pick(event);
      host.style.cursor = target ? "pointer" : "grab";
      if (!target) return;
      if (target.kind === "agent") {
        const person = ctx.placements.get(target.id);
        if (!person) return;
        if (select) {
          if (hd()) mode.preset("character");
          C.selectAgent(person);
        } else C.showTooltip(person, event, Boolean(target.ghost));
        return;
      }
      const loc = ctx.locs.find(item => item.id === target.id);
      if (!loc) return;
      if (select) C.selectLocation(loc);
      else if (ctx.hasSpatial) {
        C.showLocTooltip(loc, ctx.byLoc.get(loc.id)?.length || 0, ctx.ghostByLoc.get(loc.id)?.length || 0, event);
      }
    }

    host.addEventListener("wheel", event => {
      if (!mode.context?.hasSpatial) return;
      event.preventDefault();
      zoom(event.deltaY < 0 ? 1.15 : 1 / 1.15);
    }, { passive: false });
    function separation() {
      const [a, b] = pointers.values();
      return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    }

    host.addEventListener("contextmenu", event => {
      if (hd()) event.preventDefault();
    });
    host.addEventListener("pointerdown", event => {
      if (hud(event) || !mode.context?.hasSpatial || pointers.size >= 2) return;
      if (event.button !== 0 && !(hd() && event.button === 2)) return;
      pointers.set(event.pointerId, event);
      if (event.pointerType === "touch" && hd()) host.setPointerCapture(event.pointerId);
      if (pointers.size === 2) {
        span = separation();
        dragged = true;
        return;
      }
      dragged = false;
      start = event;
    });
    host.addEventListener("pointermove", event => {
      if (hud(event)) return;
      if (!pointers.size) return inspect(event, false);
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, event);
      if (pointers.size === 2) {
        const next = separation();
        if (span && next) zoom(next / span);
        span = next;
        return;
      }
      if (!start) return;
      const dx = event.clientX - start.clientX;
      const dy = event.clientY - start.clientY;
      if (!dragged && Math.hypot(dx, dy) < 4) return;
      if (!dragged) host.setPointerCapture(event.pointerId);
      dragged = true;
      if (tip) tip.hidden = true;
      host.style.cursor = "grabbing";
      if (start.button === 2) {
        worldUI.yaw -= dx * .008;
        mode.updateViewport(worldUI);
      } else mode.pan(dx, dy);
      start = { clientX: event.clientX, clientY: event.clientY, button: start.button };
    });
    function release(event) {
      if (!pointers.delete(event.pointerId)) return;
      start = null;
      host.style.cursor = "grab";
    }
    events.addEventListener("pointerup", release);
    events.addEventListener("pointercancel", release);
    events.addEventListener("blur", () => {
      pointers.clear();
      start = null;
      dragged = false;
    });
    host.addEventListener("pointerleave", () => {
      if (tip) tip.hidden = true;
    });
    host.addEventListener("click", event => {
      if (hud(event)) return;
      if (!dragged) inspect(event, true);
      dragged = false;
    });
    lookup("worldZoomIn")?.addEventListener("click", () => zoom(1.25));
    lookup("worldZoomOut")?.addEventListener("click", () => zoom(0.8));
    lookup("worldZoomReset")?.addEventListener("click", () => {
      if (hd()) return mode.preset(worldUI.camPreset);
      Object.assign(worldUI, { zoom: 1, panX: 0, panY: 0 });
      mode.updateViewport(worldUI);
    });
  }

  V.worldMapInput = { bind };
})(window.AgentpiaViewer);
