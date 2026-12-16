"use strict";

(function (V) {
  const ui = V.worldContext.worldUI;
  const controls = [
    ["⟲", "左回転", 0, 0, -1], ["▲", "前進", 0, 1], ["⟳", "右回転", 0, 0, 1],
    ["◀", "左移動", 1, 0], ["＋", "拡大", 0, 0, 0, 1], ["▶", "右移動", -1, 0],
    ["－", "縮小", 0, 0, 0, -1], ["▼", "後退", 0, -1],
  ];

  function element(parent, tag, type) {
    const node = document.createElement(tag);
    node.className = type;
    parent.append(node);
    return node;
  }

  function button(parent, label, title) {
    const node = element(parent, "button", "");
    node.type = "button";
    node.textContent = label;
    node.title = title;
    node.setAttribute("aria-label", title);
    return node;
  }

  V.hd2d.cameraHud = (host, mode, updateVision = () => {}, toggleQuality) => {
    const hud = element(host, "div", "hd-cam-hud");
    const bar = element(hud, "div", "hd-presets");
    const pad = element(hud, "div", "hd-pad");
    const presets = { character: "👁️ 目線", settlement: "🏘️ 集落", overview: "🗺️ 全体" };
    const keys = new Map();
    let held;
    for (const [name, label] of Object.entries(presets)) {
      const key = button(bar, label, label);
      key.dataset.preset = name;
      key.onclick = () => mode.preset(name);
      keys.set(name, key);
    }
    const follow = button(bar, "🎯 追従", "住民を追従");
    follow.onclick = () => {
      if (!ui.follow) return mode.preset("character");
      ui.follow = false;
      mode.updateViewport(ui);
    };
    const toggle = button(bar, "🎮", "操作パッドの表示切替");
    toggle.className = "hd-gamepad";
    toggle.setAttribute("aria-expanded", "true");
    toggle.onclick = () => {
      held = null;
      pad.hidden = !pad.hidden;
      toggle.setAttribute("aria-expanded", String(!pad.hidden));
    };
    const speech = button(bar, "💬", "吹き出しの表示切替");
    const overlay = host.querySelector("#worldHdOverlay");
    speech.setAttribute("aria-pressed", "true");
    speech.onclick = () => {
      overlay.hidden = !overlay.hidden;
      speech.setAttribute("aria-pressed", String(!overlay.hidden));
    };
    const indoor = button(bar, "🏠 室内", "屋根を外して室内を表示");
    indoor.dataset.cutaway = "1";
    indoor.setAttribute("aria-pressed", String(Boolean(ui.cutaway)));
    indoor.onclick = () => {
      ui.cutaway = !ui.cutaway;
      indoor.setAttribute("aria-pressed", String(ui.cutaway));
      mode.refreshCutaway();
    };
    const light = toggleQuality && button(bar, "⚡ 軽量", "後処理を省き、影の解像度を抑える");
    if (light) light.onclick = toggleQuality;
    const vision = button(bar, "👁 視界", "住民の視界を表示（水色は視界内、金色は視界外の知人）");
    vision.className = "hd-vision";
    vision.onclick = () => {
      ui.visionOverlay = !ui.visionOverlay;
      updateVision();
      vision.setAttribute("aria-pressed", String(ui.visionOverlay));
    };
    function stop() {
      held = null;
    }
    for (const [label, title, x, y, yaw = 0, zoom = 0] of controls) {
      const key = button(pad, label, title);
      const step = dt => {
        if (x || y) return mode.pan(x * dt * 230, y * dt * 100);
        ui.yaw += yaw * dt * 1.45;
        ui.zoom = Math.max(.5, Math.min(5, ui.zoom * Math.exp(zoom * dt)));
        mode.updateViewport(ui);
      };
      key.onpointerdown = event => {
        if (event.button !== 0) return;
        key.setPointerCapture(event.pointerId);
        held = step;
        step(.04);
      };
      key.onpointerup = key.onpointercancel = key.onlostpointercapture = stop;
      key.onclick = event => {
        if (event.detail === 0) step(.12);
      };
    }
    const reset = button(pad, "✦", "視点をリセット");
    reset.onclick = () => {
      stop();
      ui.zoom = 1;
      ui.yaw = 0;
      mode.updateViewport(ui);
    };
    window.addEventListener("blur", stop);
    return {
      map: V.hd2d.minimap(hud, button, ui, mode),
      quality: on => light?.setAttribute("aria-pressed", String(on)),
      step: dt => held?.(dt),
      stop,
      sync(view) {
        vision.setAttribute("aria-pressed", String(Boolean(ui.visionOverlay)));
        vision.textContent = view ? "👁 視界 約" + Math.round(view.radius) : "👁 視界";
        vision.title = view ? view.name + " · 水色は視界内、金色は視界外の知人" : "住民の視界を表示";
        for (const [name, key] of keys) key.setAttribute("aria-pressed", String(name === ui.camPreset));
        indoor.setAttribute("aria-pressed", String(Boolean(ui.cutaway)));
        follow.setAttribute("aria-pressed", String(ui.follow));
      },
      dispose() {
        window.removeEventListener("blur", stop);
        hud.remove();
      },
    };
  };
})(window.AgentpiaViewer);
