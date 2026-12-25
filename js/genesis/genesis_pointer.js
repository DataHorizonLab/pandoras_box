"use strict";

(function (G) {
  G.bindPointer = function (canvas, scene3d, inspect) {
    let dragging = false;
    let moved = false;
    let lx = 0;
    let ly = 0;
    canvas.addEventListener("pointerdown", ev => {
      dragging = true;
      moved = false;
      lx = ev.clientX;
      ly = ev.clientY;
      canvas.setPointerCapture(ev.pointerId);
    });
    canvas.addEventListener("pointermove", ev => {
      if (!dragging || !scene3d) return;
      const dx = ev.clientX - lx;
      const dy = ev.clientY - ly;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      lx = ev.clientX;
      ly = ev.clientY;
      scene3d.dragBy(dx, dy);
    });
    canvas.addEventListener("pointerup", ev => {
      dragging = false;
      if (!moved && scene3d) {
        const rect = canvas.getBoundingClientRect();
        const hit = scene3d.pick(ev.clientX - rect.left, ev.clientY - rect.top);
        if (hit) inspect(hit);
      }
    });
    canvas.addEventListener("wheel", ev => {
      ev.preventDefault();
      if (scene3d) scene3d.zoomBy(ev.deltaY < 0 ? 1.14 : 0.88);
    }, { passive: false });
  };
})(window.GenesisViewer);
