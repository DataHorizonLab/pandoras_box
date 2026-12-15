"use strict";

(function (H) {
  const T = H.THREE;
  function paint(pen, bounds, regions, features) {
    const { minX, minY, w, h } = bounds;
    pen.save();
    pen.scale(280 / w, 188 / h);
    pen.translate(-minX, -minY);
    pen.fillStyle = "#788c54";
    pen.fillRect(minX, minY, w, h);
    function line(points) {
      pen.beginPath();
      for (const [x, y] of points) pen.lineTo(x, y);
    }
    for (const region of regions) {
      line(region.polygon);
      pen.fillStyle = "#" + H.theme(region.id).soil.toString(16).padStart(6, "0");
      pen.fill();
    }
    pen.strokeStyle = pen.fillStyle = "#258fb8";
    for (const f of features) {
      if (!f.water) continue;
      line(f.points);
      pen.lineWidth = Math.max(w / 160, f.width || 0);
      if (f.polygon) pen.fill();
      else pen.stroke();
    }
    pen.restore();
  }

  function viewport(pen, core, w, h) {
    const { camera, target } = core;
    const ray = new T.Raycaster();
    const box = new T.Box2();
    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        ray.setFromCamera({ x, y }, camera);
        const depth = (camera.position.y - target.y) / Math.max(.001, -ray.ray.direction.y);
        const p = ray.ray.at(Math.min(camera.far, depth), new T.Vector3());
        box.expandByPoint(new T.Vector2((p.x / w + .5) * 280, (p.z / h + .5) * 188));
      }
    }
    box.min.max(new T.Vector2(2, 2));
    box.max.min(new T.Vector2(278, 186));
    for (const width of [5, 2]) {
      pen.strokeStyle = width === 5 ? "#14212ecc" : "#fff";
      pen.lineWidth = width;
      pen.strokeRect(box.min.x, box.min.y, box.max.x - box.min.x, box.max.y - box.min.y);
    }
  }

  H.minimap = (hud, button, ui, mode) => {
    const bar = document.createElement("div");
    bar.className = "hd-regions";
    const canvas = document.createElement("canvas");
    canvas.className = "hd-mini";
    canvas.setAttribute("aria-label", "地図をタップして移動");
    canvas.width = 280;
    canvas.height = 188;
    const background = canvas.cloneNode();
    hud.append(bar, canvas);
    let hidden = false;
    let draw;
    canvas.hidden = bar.hidden = true;

    function bind(core, world) {
      const { regions, bounds, features, sample } = world;
      bar.replaceChildren();
      bar.hidden = regions.length < 2;
      canvas.hidden = hidden || bar.hidden;
      canvas.onclick = draw = null;
      if (bar.hidden) return;
      const { w, h, minX, minY } = bounds;
      function jump(x, y, immediate) {
        mode.preset("settlement");
        const target = H.toWorld(x, y, sample(x, y) + 20, bounds);
        ui.panX = core.center.x - target.x;
        ui.panY = core.center.z - target.z;
        if (immediate) core.target.copy(target);
        mode.updateViewport(ui);
      }
      for (const r of regions) {
        const pill = button(bar, H.theme(r.id).label, r.name);
        pill.onclick = () => jump(...r.focus, false);
      }
      const toggle = button(bar, "🧭", "ミニマップの表示切替");
      toggle.setAttribute("aria-pressed", String(!hidden));
      toggle.onclick = () => {
        hidden = canvas.hidden = !hidden;
        toggle.setAttribute("aria-pressed", String(!hidden));
      };
      canvas.onclick = event => {
        const rect = canvas.getBoundingClientRect();
        jump(minX + w * (event.clientX - rect.left) / rect.width,
          minY + h * (event.clientY - rect.top) / rect.height, true);
      };
      paint(background.getContext("2d"), bounds, regions, features);
      const pen = canvas.getContext("2d");
      draw = () => {
        if (canvas.hidden || document.body.classList.contains("shell-compact")) return;
        pen.drawImage(background, 0, 0);
        const view = ui.visionOverlay && world.view;
        if (view) {
          const { point, radius } = view;
          pen.beginPath();
          pen.ellipse((point.x / w + .5) * 280, (point.z / h + .5) * 188,
            radius * 280 / w, radius * 188 / h, 0, 0, Math.PI * 2);
          pen.fillStyle = "#43edff36";
          pen.strokeStyle = "#87ffff";
          pen.lineWidth = 2;
          pen.fill();
          pen.stroke();
        }
        pen.strokeStyle = "#402219";
        pen.lineWidth = 2;
        for (const [name, p] of world.people.feet || world.people.anchors) {
          const color = view ? view.dots.get(name) : null;
          pen.fillStyle = color || (view ? "#998f83" : "#fff3be");
          pen.beginPath();
          pen.arc((p.x / w + .5) * 280, (p.z / h + .5) * 188, color ? 4.6 : 3.4, 0, Math.PI * 2);
          pen.fill();
          pen.stroke();
        }
        viewport(pen, core, w, h);
      };
    }
    return { bind, draw: () => draw?.() };
  };
})(window.AgentpiaViewer.hd2d);
