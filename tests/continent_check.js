"use strict";

// Run after the viewer loads HD-2D. The fixture does not change live camera state.
(function (V) {
  const H = V.hd2d;
  const T = H.THREE;
  function check(value, label) {
    if (!value) throw new Error(label);
  }
  const regions = Object.keys(H.biomes).map((id, i) => {
    const x = i * 1200;
    return { id, name: id, focus: [x + 600, 2000], palette_key: id, climate_key: id, habitat_key: id,
      polygon: [[x, 0], [x + 1200, 0], [x + 1200, 4000], [x, 4000]] };
  });
  const detail = {
    health: { hydration: .75, nutrition: 84, cold_strain: 0, heat_strain: .2, physical_fatigue: .4 },
    mental: {
      phase: "awakening_disoriented", chronotype: "early_bird",
      heart: { disorientation: 1, anxiety: .2, belonging: .3, hope: .8 },
      mind: { agency: .6, composure: .7, curiosity: .9, mental_fatigue: .1 },
    },
  };
  const bundle = {
    spatial: { coordinate_system: { bounds: { width: 6000, height: 4000 } }, biome_regions: { version: 1, regions } },
    resident_daily: { by_day: { "Y2020-W01-D01": { Hana: detail } } },
  };
  const bounds = V.worldMapLayout.resolveBoundsBox(bundle.spatial.coordinate_system.bounds);
  const wildlife = ["snow_hare", "mountain_wolf", "meadow_deer", "jungle_boar", "desert_fox", "berries", "medicinal_herbs"]
    .map((species, i) => ({ id: species, species, x: 1000 + i * 750, y: 500, kind: i < 5 ? "fauna" : "flora", count: 1 }));
  const environment = { biome_climate: { alpine_snow: { weather: "snow" }, scorched_oasis: { weather: "heatwave" } } };
  const layers = { wildlife, forests: regions.map(({ id, focus }) => ({ biome_id: id, x: focus[0], y: focus[1] + 300 })) };
  const ctx = { spSnap: { layers, environment }, locs: [] };
  const root = new T.Group();
  const manager = new H.ChunkManager(bounds, regions);
  layers.terrain = [{ zone_type: "mountain", x: 500, y: 700, radius: 370, elevation_m: 320 }];
  layers.water = [
    { kind: "lake", id: "water:oasis_pool", basin_depth_m: 23, polygon: [[2600, 600], [3000, 600], [3000, 900], [2600, 900]] },
    { kind: "river", width: 25, points: [[0, 1200], [6000, 2100]] },
  ];
  const features = H.paths(ctx);
  const lake = features[0];
  const clear = H.clearance({ locs: [{ x: 200, y: 900 }] }, bounds, features);
  for (const [x, y] of [[2800, 740], [2000, 1510], [200, 900]]) check(!clear({ x, y }, 15), "flora clearance");
  const sample = H.buildTerrain(root, ctx, bounds, features, manager);
  const place = p => H.toWorld(p.x, p.y, sample(p.x, p.y), bounds);
  const heights = Array.from({ length: 51 }, (_, i) => sample(i * 20, 700));
  check(Math.max(...heights) - Math.min(...heights) >= 140, "sculpted peak");
  check(sample(2800, 740) <= lake.level - 10 && lake.depth === 23, "deep basin");
  H.buildPaths(root, ctx, bounds, features, sample, { value: 0 });
  check(root.getObjectByName("cascade") && root.getObjectByName("artesian"), "physical sources");
  H.chunkFlora(manager, ctx, features, place);
  const chunks = manager.chunks;
  const grid = chunks[0].land.geometry.attributes.position;
  check(grid.getX(1) - grid.getX(0) === 20 && grid.count * chunks.length <= 65000, "chunk grid");
  const calm = H.resolveWindParams({ weather: "clear", wind_mps: 2 });
  const gale = H.resolveWindParams({ weather: "blizzard", wind_mps: 14 });
  check(gale.strength > 5 * calm.strength && gale.gust > calm.gust, "wind range");
  check(H.resolveWindParams(null, { weather: "storm" }).mps === 12, "weather fallback");
  const saved = T.UniformsUtils.clone(H.windFx.uniforms);
  const initialMps = H.windFx.mps;
  const before = H.windFx.uniforms.uWindStrength.value;
  H.windFx.update(.016, { wind_mps: 14 });
  const after = H.windFx.uniforms.uWindStrength.value;
  H.windFx.mps = initialMps;
  for (const [key, uniform] of Object.entries(saved)) H.windFx.uniforms[key].value = uniform.value;
  check(after > before && after < gale.strength, "smooth transition");
  let windReleased = 0;
  function verifyWind(scene) {
    for (const kind of ["canopy", "grass", "trunk"]) {
      const mesh = scene.getObjectByName(kind);
      check(mesh?.isInstancedMesh && mesh.count > 0, kind + " instances");
      const { map, alphaTest } = mesh.material;
      check(map?.image.width === (kind === "trunk" ? 64 : 128), kind + " texture");
      check(mesh.customDepthMaterial.map === map, kind + " depth map");
      if (kind !== "trunk") check(alphaTest === .45 && mesh.customDepthMaterial.alphaTest === .45 &&
        mesh.geometry.attributes.uv.count >= 8, kind + " masked cards");
      check(mesh.geometry.attributes.windRoot.count === mesh.count, "individual anchors");
      for (const material of [mesh.material, mesh.customDepthMaterial]) {
        const lib = material.isMeshDepthMaterial ? T.ShaderLib.depth : T.ShaderLib.standard;
        const shader = { vertexShader: lib.vertexShader, uniforms: {} };
        material.onBeforeCompile(shader);
        for (const key of ["uWindTime", "uWindStrength", "uWindDir", "uGustStrength"]) {
          check(shader.uniforms[key] === H.windFx.uniforms[key] && shader.vertexShader.includes(key), key);
        }
        for (const token of ["#ifdef USE_INSTANCING", "plant.y - windRoot", "h * h", "transformed +="]) {
          check(shader.vertexShader.includes(token), kind + " shader " + token);
        }
      }
      if (kind === "grass") {
        check(!mesh.castShadow && mesh.receiveShadow && mesh.userData.maxLevel === 0, "near grass shadows");
        for (const resource of [mesh, mesh.material, mesh.customDepthMaterial, mesh.geometry]) {
          resource.addEventListener("dispose", () => windReleased++);
        }
      }
    }
  }
  verifyWind(root);
  const crowns = root.getObjectsByProperty("name", "canopy").map(mesh => mesh.material.map);
  check(new Set(crowns).size === 5, "five biome canopies");
  const ground = chunks[0].land.material;
  check(ground.map.image.width === 256 && ground.map.wrapS === T.RepeatWrapping &&
    ground.bumpMap === ground.map && !ground.flatShading, "tiled chunk relief");
  const valley = new T.Group();
  const small = V.worldMapLayout.resolveBoundsBox({ width: 800, height: 600 });
  const snapshot = { layers: { forests: [{ x: 300, y: 300 }] } };
  H.grow(valley, { world_id: "genesis_valley", locs: [], spSnap: snapshot }, small, [],
    p => H.toWorld(p.x, p.y, 5, small));
  verifyWind(valley);
  H.clear(valley);
  check(windReleased === 4, "valley grass disposal");
  check(chunks.length === 24 && H.largeWorld(bounds), "6 by 4 chunks");
  check(!H.largeWorld({ w: 2200, h: 1600 }) && H.largeWorld({ w: 1000, h: 1601 }), "legacy threshold");
  check(manager.owner(wildlife[0]) === chunks[1] && chunks[0].flora.children.every(m => m.name === "grass"), "half-open edge");
  check(chunks[1].flora.children.some(m => !m.name && m.isInstancedMesh && m.count > 8), "wildlife instances");
  function seam(a, b, vertical) {
    const left = a.land.geometry.attributes.position;
    const right = b.land.geometry.attributes.position;
    const n = Math.sqrt(left.count);
    for (let i = 0; i < n; i++) {
      const k = vertical ? i * n + n - 1 : n * (n - 1) + i;
      const j = vertical ? i * n : i;
      check(new T.Vector3().fromBufferAttribute(left, k).equals(new T.Vector3().fromBufferAttribute(right, j)), "seam");
      for (const g of a.variants) check(g.index.array.includes(k), "LOD perimeter");
    }
  }
  chunks.forEach((chunk, i) => {
    if (i % 6 < 5) seam(chunk, chunks[i + 1], true);
    if (i < 18) seam(chunk, chunks[i + 6], false);
  });
  const core = Object.create(H.SceneCore.prototype);
  Object.assign(core, {
    camera: new T.PerspectiveCamera(), target: new T.Vector3(), center: new T.Vector3(), focus: new T.Vector3(),
    renderer: { shadowMap: {} }, sun: new T.DirectionalLight(), aspect: 1.5, width: 900,
  });
  core.frame(bounds);
  const ui = { camPreset: "character", follow: true, panX: 0, panY: 0, yaw: 0, zoom: 1 };
  core.viewport(ui);
  manager.update(core.camera);
  check(chunks.some(c => c.group.visible) && chunks.some(c => !c.group.visible), "frustum");
  const hud = document.createElement("div");
  const map = H.minimap(hud, bar => bar.appendChild(document.createElement("button")), ui, {
    preset(camPreset) {
      Object.assign(ui, { camPreset, follow: false, panX: 0, panY: 0, zoom: 1 });
      core.viewport(ui);
    },
    updateViewport: () => core.viewport(ui),
  });
  const awareness = { known_agent_ids: ["agent:B"], known_location_ids: ["loc:1", "loc:2"], known_biome_ids: ["alpine_snow"] };
  const resident = { ...wildlife[0], biome_id: "alpine_snow", awareness };
  const agents = { "agent:Hana": resident };
  const placements = new Map(["B", "Hana", "C"].map((name, i) => {
    const id = "agent:" + name;
    return [id, { a: { name, id }, x: [2000, 1000, 1100][i], y: 500 }];
  }));
  const occupants = H.residents(root, core.camera, features);
  const wet = [...placements.values()].map(p => ({ ...p, x: 2800, y: 740 }));
  wet[2] = { ...wet[2], x: 2000, y: 1500 };
  occupants({ placements: wet, spSnap: bundle.spatial }, place, new Map(), () => true);
  check(occupants.feet.size === 3, "dry fallback retains residents");
  for (const point of occupants.feet.values()) {
    const rx = point.x + bounds.w / 2;
    const ry = point.z + bounds.h / 2;
    check(!H.insidePolygon(lake.points, rx, ry), "dry yard");
    check(Math.abs(ry - 1200 - rx * .15) / Math.hypot(1, .15) > 20.5, "river setback");
  }
  const climate = { weather: "clear" };
  const spSnap = { agents, environment: { biome_climate: { alpine_snow: climate } } };
  const context = { placements, spSnap };
  const people = { anchors: new Map([...placements.values()].map(p => [p.a.name, place(p)])) };
  const world = { regions, bounds, features, sample, people };
  map.bind(core, world);
  const fx = H.visionFx(root, bounds, sample);
  const state = V.worldContext.worldUI;
  const original = state.visionOverlay;
  const host = document.createElement("div");
  const backend = H.createBackend();
  const control = H.cameraHud(host, {}, () => {
    ui.visionOverlay = state.visionOverlay;
    world.view = fx.update(ui.visionOverlay, context, "Hana", people.anchors);
    control.sync(world.view);
  });
  try {
    backend.mount(host);
    backend.resize(390, 650);
    const light = [...host.querySelectorAll("button")].find(b => b.textContent === "⚡ 軽量");
    check(backend.getDebugState().perfMode === "light", "mobile default");
    for (const mode of ["high", "light"]) {
      light.click();
      check(backend.getDebugState().perfMode === mode, "quality " + mode);
    }
    state.visionOverlay = false;
    const key = host.querySelector(".hd-vision");
    key.click();
    const mesh = root.getObjectByName("vision");
    check(backend.getDebugState().visionOverlay && mesh && world.view.radius === 450, "vision on");
    check(mesh.children.length === 2 && key.textContent.includes("450"), "peer rings and HUD radius");
    check(world.view.dots.get("B") === "#ffbe52" && world.view.dots.get("C") === "#67ffff", "peer colors");
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ground = sample(1000 + pos.getX(i), 500 + pos.getZ(i));
      check(Math.abs(pos.getY(i) - ground - 1.8) < .001, "terrain drape");
    }
    const pen = hud.children[1].getContext("2d");
    const ellipse = pen.ellipse;
    let circle;
    pen.ellipse = (...args) => {
      circle = args;
      ellipse.apply(pen, args);
    };
    const compact = document.body.classList.contains("shell-compact");
    try {
      document.body.classList.remove("shell-compact");
      map.draw();
    } finally {
      document.body.classList.toggle("shell-compact", compact);
      pen.ellipse = ellipse;
    }
    check(circle?.[2] === 450 * 280 / bounds.w && circle[3] === 450 * 188 / bounds.h, "map radius");
    climate.weather = "blizzard";
    world.view = fx.update(true, context, "Hana");
    check(world.view.radius < 450 && Math.abs(pos.getX(pos.count - 1) - world.view.radius) < .001, "blizzard");
    check(fx.update(true, context).name === "B", "first active fallback");
    let freed = 0;
    for (const item of [mesh.geometry, mesh.material]) item.addEventListener("dispose", () => freed++);
    key.click();
    check(!backend.getDebugState().visionOverlay && !mesh.parent && freed === 2, "vision off");
    key.click();
    const replacement = root.getObjectByName("vision");
    replacement.children[0].material.addEventListener("dispose", () => freed++);
    fx.dispose();
    check(!replacement.parent && freed === 3, "world switch releases peer markers");
  } finally {
    state.visionOverlay = original;
    fx.dispose();
    control.dispose();
    backend.dispose();
  }
  const [bar, canvas] = hud.children;
  check(bar.children.length === 6 && !canvas.hidden, "navigation");
  bar.children[0].click();
  core.viewport(ui, .1);
  check(!ui.follow && core.target.x < 0 && core.target.x > -2400, "glide");
  core.viewport(ui, 3);
  check(Math.abs(core.target.x + 2400) < .01 && core.sun.shadow.camera.right === 560, "region focus and shadow");
  check(Math.abs(core.sun.target.position.x + 2400) < 2, "shadow follows");
  const weather = () => H.focusWeather(core.target, bounds, regions, environment.biome_climate, "clear");
  check(weather() === "snow", "alpine climate");
  canvas.getBoundingClientRect = () => ({ left: 10, top: 20, width: 140, height: 94 });
  canvas.onclick({ clientX: 136, clientY: 67 });
  check(core.target.x === 2400 && core.target.z === 0, "tap");
  check(weather() === "heatwave", "desert climate");
  map.draw();
  bar.children[5].click();
  check(canvas.hidden, "toggle");
  map.bind(core, { regions: [] });
  check(bar.hidden && canvas.hidden, "legacy map");
  Object.assign(ui, { camPreset: "overview", panX: 0, panY: 0 });
  core.viewport(ui, 4);
  manager.update(core.camera);
  check(chunks.every(c => c.group.visible && c.level === "Overview"), "overview");
  const previous = V.state.bundle;
  const day = V.worldContext.worldUI.day;
  let html;
  try {
    V.state.bundle = bundle;
    V.worldContext.worldUI.day = 1;
    html = V.worldResidentCard.buildResidentSectionsHtml({ name: "Hana", id: "agent:Hana" }, {}, { spSnap, yw: [2020, 1] });
  } finally {
    V.state.bundle = previous;
    V.worldContext.worldUI.day = day;
  }
  for (const label of ["身体", "水分", "心", "希望", "精神", "冷静さ", "目覚め・混乱", "朝型", "75%"]) {
    check(html.includes(label), label);
  }
  check(html.includes("視界半径: 約248 / 認知済: 人 1名・場所 2か所・地域 1区"), "awareness summary");
  check(html.split("<progress").length === 14, "thirteen gauges");
  check(!V.humanGauges({ mental: { phase: "<img>", heart: { hope: "<script>" } } }), "safe fallback");
  check(!V.humanGauges({ health: { vitality: 2 } }), "legacy card");
  let released = 0;
  for (const chunk of chunks) {
    for (const g of chunk.variants) g.addEventListener("dispose", () => released++);
  }
  H.clear(root);
  check(released === chunks.length * 4, "dispose invisible LODs");
  check(windReleased === 8, "continent grass disposal");
  check(!root.children.length, "clean switch");
  const partial = V.worldMapLayout.resolveBoundsBox({ width: 7503, height: 423 });
  const strip = new H.ChunkManager(partial, []);
  const getHeight = H.buildTerrain(root, { locs: [], spSnap: {} }, partial, [], strip);
  check(strip.chunks.length === 8 && Number.isFinite(getHeight(7503, 423)), "partial chunks");
  check(strip.chunks[0].box.max.x === 1000 - partial.w / 2 + 45, "exact chunk width");
  H.clear(root);
  console.info("Continent checks passed");
})(window.AgentpiaViewer);
