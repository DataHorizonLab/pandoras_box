"use strict";

// Run after loading HD-2D. All fixtures are isolated from the live scene.
(function (V) {
  const H = V.hd2d;
  const T = H.THREE;

  function check(condition, label) {
    if (!condition) throw new Error(label);
  }

  function cameraTest() {
    const core = Object.create(H.SceneCore.prototype);
    const camera = new T.PerspectiveCamera(32, 1, .5, 16000);
    const focus = new T.Vector3(30, 16, 110);
    Object.assign(core, { camera, target: new T.Vector3(), center: new T.Vector3(), focus,
      bounds: { w: 1000, h: 600 }, aspect: .54, width: 360 });
    const vp = { zoom: 1, panX: 0, panY: 0, yaw: 0, camPreset: "character", follow: true };
    core.viewport(vp);
    check(core.distance === 240 && core.target.equals(focus), "initial follow");
    check(H.projectHead(focus, camera, 360, 600)?.y > 300, "character in foreground");
    check(!H.projectHead(camera.position.clone().multiplyScalar(2), camera, 360, 600), "behind camera");
    check(!H.projectHead(new T.Vector3(9999, 0, 0), camera, 360, 600), "outside viewport");
    focus.x += 20;
    core.viewport(vp, .02);
    check(core.target.x > 30 && core.target.x < focus.x, "smooth follow");
    vp.follow = false;
    focus.x += 50;
    core.viewport(vp, 10);
    check(core.target.x === 50, "paused follow");
    vp.camPreset = "settlement";
    core.viewport(vp, 10);
    check(core.distance === 480 && Math.round(T.MathUtils.radToDeg(core.pitch)) === 29, "settlement");
    vp.camPreset = "overview";
    for (const aspect of [.54, 1.65]) {
      core.aspect = aspect;
      for (const yaw of [0, .6, 1.57, 3]) {
        vp.yaw = yaw;
        core.viewport(vp, 10);
        for (const x of [-500, 500]) {
          for (const z of [-300, 300]) {
            check(H.projectHead(new T.Vector3(x, 0, z), camera, 360, 600), "entire world");
          }
        }
      }
    }
    return core;
  }

  function spriteTest() {
    const equipment = {};
    const keys = ["outfit.work_tunic", "head.wool_cap", "tool.stone_axe", "offhand.lantern", "accessory.scarf"];
    const names = ["outfit", "head", "main_hand", "off_hand", "accessory"];
    names.forEach((slot, i) => {
      equipment[slot] = { visual_key: keys[i], color_palette: ["#abcde" + i, "invalid"] };
    });
    const p = { a: { id: "test", name: "fixture" } };
    const ctx = { spSnap: { agents: { test: { equipment } } } };
    check(!Object.keys(H.appearance(p, {}).slots).length, "no invented items");
    const { slots } = H.appearance(p, ctx);
    const original = V.state.bundle;
    const day = String(V.worldContext.worldUI.day).padStart(2, "0");
    const daily = { ...equipment, head: null };
    const record = { fixture: { equipment: daily, action_state: { kind: "working" } } };
    try {
      V.state.bundle = { resident_daily: { by_day: { ["Y2020-W01-D" + day]: record } } };
      const result = H.appearance(p, { ...ctx, yw: [2020, 1] });
      check(!result.slots.head && result.action.kind === "working", "daily detail priority");
    } finally {
      V.state.bundle = original;
    }
    const colors = new Set();
    H.dress((x, y, w, h, fill) => colors.add(fill), slots, true);
    check(!colors.has("invalid") && names.every((_, i) => colors.has("#abcde" + i)), "five layers");
    const mesh = H.sprite("test", slots, false);
    const map = mesh.material.map;
    check(map.image.width === 128 && map.image.height === 24, "sheet resolution");
    check(map.minFilter === T.NearestFilter && !map.generateMipmaps, "nearest sampling");
    check(mesh.customDepthMaterial.map === map && mesh.customDepthMaterial.alphaTest === .5, "shadow silhouette");
    const frames = new Set();
    for (const motion of ["idle", "walk", "work"]) {
      for (let i = 0; i < 20; i++) {
        H.animateSprite(mesh, i / 10, motion, true);
        frames.add(mesh.userData.frame);
      }
    }
    check(frames.size === 8 && mesh.material.map === map, "UV animation");
    const ghost = H.sprite("test", {}, true);
    H.animateSprite(ghost, .7, "work", false);
    check(ghost.userData.frame === 0 && !ghost.castShadow && ghost.material.transparent, "static ghost");
    H.clear(mesh);
    H.clear(ghost);
  }

  function weatherTest(core) {
    const scene = new T.Scene();
    const sun = new T.DirectionalLight();
    core.skyFx = new H.SkyLighting(scene);
    const update = H.weatherFx(scene);
    const ctx = { minute: 543, environment: { weather: "blizzard" } };
    const modes = ["auto", "morning", "day", "evening", "night", "cloudy", "rain", "storm", "snow", "heatwave"];
    for (const mode of modes) {
      const { minute, weather } = H.atmosphere(ctx, mode);
      if (mode === "auto") check(weather === "blizzard" && minute === 543, "recorded atmosphere");
      if (mode === "night") check(minute === 1320, "night override");
      core.skyFx.update(minute, weather, new Map(), sun, 1200);
      update(core, weather, .5);
      check(scene.fog.isFogExp2 && scene.fog.density > 0, "fog");
      const particles = scene.children.find(node => node.isInstancedMesh);
      check(particles.visible === ["rain", "snow", "storm", "blizzard"].includes(weather), "particles");
      check(particles.instanceMatrix.array.every(Number.isFinite), "finite transforms");
    }
    H.clear(scene);
  }

  function postTest(core) {
    let renders = 0;
    let bound;
    const renderer = {
      extensions: { has: () => false },
      getDrawingBufferSize: size => size.set(800, 480),
      setRenderTarget(target) { bound = target; },
      render() { renders++; },
    };
    const post = new H.PostFx(renderer);
    const shader = post.passes[2].fragmentShader;
    check(shader.includes("\n#include <colorspace_fragment>"), "separate shader directives");
    post.draw(core, 16);
    check(!bound && renders === 4 && post.targets[1].width === 200, "quarter resolution bloom");
    let disposed = 0;
    for (const target of post.targets) target.addEventListener("dispose", () => disposed++);
    post.resize();
    check(disposed === 3, "resize cleanup");
    for (let i = 0; i < 40; i++) post.draw(core, 90);
    check(!post.enabled && !post.targets.length, "slow frame bypass");
    const broken = new H.PostFx(renderer);
    let direct = false;
    renderer.render = object => {
      if (object === broken.quad) throw new Error("simulated shader failure");
      direct = !bound;
    };
    broken.draw(core, 16);
    check(!broken.enabled && direct, "shader bypass");
  }

  function hudTest() {
    const host = document.createElement("div");
    const overlay = document.createElement("div");
    overlay.id = "worldHdOverlay";
    host.append(overlay);
    const hud = H.cameraHud(host, { updateViewport() {} });
    hud.sync();
    const [bar, pad] = host.children[1].children;
    check(bar.children.length === 6 && pad.children.length === 9, "HUD controls");
    bar.children[5].onclick();
    check(overlay.hidden, "hide bubbles");
    bar.children[5].onclick();
    check(!overlay.hidden, "show bubbles");
    const ui = V.worldContext.worldUI;
    const original = { zoom: ui.zoom, yaw: ui.yaw };
    try {
      ui.zoom = 2;
      ui.yaw = 1;
      pad.children[8].onclick();
      check(ui.zoom === 1 && ui.yaw === 0, "reset view");
    } finally {
      Object.assign(ui, original);
    }
    bar.children[4].onclick();
    check(pad.hidden, "collapse");
    hud.dispose();
  }

  function gestureTest() {
    const listeners = {};
    const host = {
      style: {}, setPointerCapture() {},
      addEventListener(type, fn) { listeners[type] = fn; },
    };
    const ui = { zoom: 1, yaw: 0 };
    let picks = 0;
    let dx = 0;
    const mode = {
      context: { hasSpatial: true },
      getMode: () => "hd2d",
      updateViewport() {},
      pick() { picks++; },
      pan(x) { dx += x; },
    };
    V.worldMapInput.bind(mode, id => id === "worldMapWrap" ? host : null, host, ui);
    const pointer = (pointerId, clientX, button = 0, hud = false) => ({
      pointerId, clientX, clientY: 12, button, pointerType: "touch", target: { closest: () => hud },
    });
    listeners.pointerdown(pointer(1, 2, 0, true));
    listeners.click(pointer(1, 2, 0, true));
    check(!picks, "HUD click ignored");
    listeners.pointerdown(pointer(1, 10));
    listeners.pointerdown(pointer(2, 30));
    listeners.pointermove(pointer(2, 50));
    listeners.pointerup(pointer(2, 50));
    listeners.pointerup(pointer(1, 10));
    check(ui.zoom === 2 && !dx, "pinch");
    listeners.pointerdown(pointer(3, 0, 2));
    listeners.pointermove(pointer(3, 15));
    listeners.pointermove(pointer(3, 30));
    listeners.pointerup(pointer(3, 30));
    check(ui.yaw < 0 && !dx, "right drag");
    listeners.pointerdown(pointer(4, 0));
    listeners.pointermove(pointer(4, 10));
    listeners.pointerup(pointer(4, 10));
    check(dx === 10, "pan");
  }

  function speechTest() {
    const host = document.createElement("div");
    const speech = H.speechOverlay(host);
    const anchors = new Map([["speaker", new T.Vector3()]]);
    const original = V.state.bundle;
    const week = V.currentTimeKey();
    if (!week) throw new Error("Select a recorded week");
    const row = { speaker: "speaker", text_ja: "<b>こんにちは</b>", text: "fallback", kind: "contact" };
    const dialogues = { by_day: { [week + "-D02"]: [row] } };
    try {
      V.state.bundle = { ...original, dialogues };
      speech.refresh({ day: 2 }, anchors);
      const node = host.children[0];
      check(node.textContent === row.text_ja && !node.children.length, "safe Japanese text");
      const ui = V.worldContext.worldUI;
      const previous = [ui.selectionKind, V.state.selectedAgentName];
      try {
        ui.selectionKind = "agent";
        V.state.selectedAgentName = "far";
        const names = ["farther", "middle", "near", "far"];
        dialogues.by_day[week + "-D02"] = names.map(speaker => ({ speaker, text: speaker.repeat(20) }));
        const heads = new Map(names.map((name, i) => [name, new T.Vector3(0, 0, [-9, -4, -2, -8][i])]));
        Object.defineProperties(host, { clientWidth: { value: 800 }, clientHeight: { value: 600 } });
        speech.refresh({ day: 2 }, heads);
        speech.draw(new T.PerspectiveCamera(45, 1, .1, 100), heads);
        const shown = [...host.children].filter(child => child.style.visibility === "visible");
        const mobile = window.innerWidth < 560;
        check(shown.length === (mobile ? 2 : 3), "bubble limit");
        check(shown.includes(host.children[3]) && shown.includes(host.children[2]), "selected and nearest");
        check(shown.every(child => child.textContent.length === (mobile ? 21 : 27)), "speech truncation");
      } finally {
        [ui.selectionKind, V.state.selectedAgentName] = previous;
      }
      speech.refresh({ day: 3 }, anchors);
      check(!host.children.length, "no dialogue carry-over");
    } finally {
      V.state.bundle = original;
    }
  }

  gestureTest();
  speechTest();
  const core = cameraTest();
  spriteTest();
  weatherTest(core);
  postTest(core);
  hudTest();
  console.info("Wave 2 checks passed");
})(window.AgentpiaViewer);
