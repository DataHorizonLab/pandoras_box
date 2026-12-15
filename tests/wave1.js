"use strict";

// Run against the loaded viewer and its current recorded snapshot.
(function (V) {
  function check(condition, label) {
    if (!condition) throw new Error(label);
  }

  function speech() {
    const original = V.state.bundle;
    const get = V.worldSpeechAndHistory.getDayDialogues;
    const byDay = { "W-D02": [{ day: 2, text: "daily" }], "W-D03": [] };
    const byWeek = { W: [{ day: 1 }, { day: "02" }, { day: 3 }, {}, null] };
    try {
      V.state.bundle = { dialogues: { by_day: byDay, by_week: byWeek } };
      check(get("W", 2)[0].text === "daily", "exact day takes priority");
      check(get("W", 3).length === 0, "silent day");
      delete byDay["W-D02"];
      const legacy = get("W", 2);
      check(legacy.length === 1 && legacy[0].day === "02", "legacy day isolation");
      check(get("W", 4).length === 0, "missing day");
    } finally {
      V.state.bundle = original;
    }
  }

  function waterGeometry(H, root, features, bounds, sample) {
    const meshes = root.children.filter(child => child.material?.uniforms?.shore);
    const waters = features.filter(f => f.water);
    check(meshes.length === waters.length, "one surface per water feature");
    waters.forEach((f, i) => {
      const { geometry, material } = meshes[i];
      const { position, uv, outside } = geometry.attributes;
      check(material.transparent && !material.depthWrite, "translucent water");
      check(material.polygonOffset && material.polygonOffsetFactor === -2 &&
        material.polygonOffsetUnits === -2, "water depth bias");
      if (f.polygon) {
        check(material.uniforms.shore.value === 1, "basin shader");
        if (f.source.id === "water:wild_lake") {
          check(f.points.length === 64, "smooth lake");
          check(f.source.polygon.every(([x, y], j) =>
            Math.hypot(f.points[j * 4][0] - x, f.points[j * 4][1] - y) < .001), "recorded knots");
          const edges = Array.from({ length: uv.count }, (_, j) => uv.getX(j));
          check(edges.some(v => v > .99) && edges.includes(0), "shore and deep interior");
        }
        if (f.source.kind === "sea") {
          check(f.points.every(([x, y]) => x <= bounds.maxX && y <= bounds.maxY), "sea within map");
        }
        return;
      }
      if (f.source.id === "water:mountain_spring") check(f.pool?.spring, "spring pool");
      for (let j = 0; j < position.count; j++) {
        const fade = uv.getY(j);
        check(fade >= 0 && fade <= 1, "bounded join fade");
        const x = position.getX(j) + bounds.minX + bounds.w / 2;
        const y = position.getZ(j) + bounds.minY + bounds.h / 2;
        if (outside.getX(j) < -.01) {
          const lake = [f.pool, f.startJoin, f.endJoin].find(b => b?.polygon && H.insidePolygon(b.points, x, y));
          if (lake) check(!fade && Math.abs(position.getY(j) - lake.level - 1) < .001, "submerged join");
        }
        if (uv.getX(j) || fade < 1) continue;
        const floor = sample(x, y);
        check(Math.abs(position.getY(j) - floor - 1.4) < .01, "channel depth");
        if (uv.getY(j - 1) === 1) check(Math.abs(position.getY(j - 1) - floor - .6) < .01, "tucked bank");
      }
    });
    for (const water_quality of ["stagnant", "foul"]) {
      const m = H.waterMaterial({ water_quality }, { value: 0 });
      check(m.uniforms.speed.value < .2 && m.uniforms.base.value.getHex() === H.palette[water_quality],
        "slow muted water");
      m.dispose();
    }
  }

  function geometry(ctx) {
    const H = V.hd2d;
    const T = H.THREE;
    const root = new T.Group();
    const bounds = V.worldMapLayout.resolveBoundsBox(ctx.spSnap.coordinate_system.bounds);
    const features = H.paths(ctx);
    const sample = H.buildTerrain(root, ctx, bounds, features);
    const ground = root.children[0].material;
    check(ground.map.image.width === 256 && ground.bumpMap === ground.map && !ground.flatShading && ground.map.wrapS === T.RepeatWrapping &&
      ground.map.minFilter === T.NearestFilter && ground.vertexColors, "pixel terrain");
    const place = p => H.toWorld(p.x, p.y, sample(p.x, p.y), bounds);
    H.grow(root, ctx, bounds, features, place);
    check(root.getObjectByName("grass")?.count > 0, "recorded grass");
    H.buildPaths(root, ctx, bounds, features, sample, { value: 0 });
    waterGeometry(H, root, features, bounds, sample);
    const props = H.buildProps(root, ctx, place, () => true);
    const camera = new T.PerspectiveCamera(32);
    const core = Object.create(H.SceneCore.prototype);
    Object.assign(core, { bounds, camera, target: new T.Vector3(), aspect: 1.65, width: 1000 });
    core.viewport({ camPreset: "overview", yaw: -.18, zoom: 1, panX: 0, panY: 0 });
    const residents = H.residents(root, camera);
    residents(ctx, place, props.roots, () => true);
    root.updateMatrixWorld(true);
    const people = new Set();
    root.traverse(node => {
      if (node.userData.pickTarget?.kind === "agent") people.add(node.userData.pickTarget.id);
      if (!node.isMesh) return;
      check(node.matrixWorld.elements.every(Number.isFinite), "finite transform");
      check(node.geometry.attributes.position.array.every(Number.isFinite), "finite vertices");
    });
    for (const p of ctx.placements.values()) {
      check(people.has(p.a.id) === H.positioned(p.x === null ? p.last_confirmed : p), "recorded residents");
    }
    const house = ctx.locs.find(loc => props.roots.has(loc.id));
    if (house) {
      const placements = new Map(["A", "B"].map(id => [id, {
        a: { id, name: id }, location: house, x: house.x, y: house.y,
      }]));
      residents({ ...ctx, placements }, place, props.roots, () => true);
      const pair = root.children.filter(child => child.userData.pickTarget?.kind === "agent");
      check(pair.length === 2 && pair[0].position.x !== pair[1].position.x, "doorstep spacing");
      for (const { position } of pair) {
        const x = position.x + bounds.minX + bounds.w / 2;
        const y = position.z + bounds.minY + bounds.h / 2;
        check(y > house.y && y <= bounds.maxY && x >= bounds.minX && x <= bounds.maxX, "front yard");
        check(Math.abs(position.y - sample(x, y)) < .001, "ground height");
      }
    }
    const shelter = { ...house, id: "fixture", asset_key: "shelter", kind: "private" };
    const fixture = H.buildProps(root, { ...ctx, locs: [shelter], humanProjects: [] }, place, () => true);
    const room = fixture.roots.get(shelter.id);
    {
      const { cutaway, apron, interiorSlots } = room.userData;
      check(cutaway.visible && cutaway.userData.isRoof, "default roof");
      fixture.setCutaway(true);
      const id = shelter.id;
      const placements = new Map(Array.from({ length: 12 }, (_, i) => [i, {
        a: { id: String(i), name: String(i) }, location: { id }, x: apron.x, y: apron.y,
      }]));
      residents({ ...ctx, placements }, place, fixture.roots, () => true);
      const pins = root.children.filter(child => child.userData.pickTarget?.kind === "agent");
      check(!cutaway.visible && interiorSlots.every(slot =>
        pins.some(pin => pin.position.equals(slot.clone().multiply(room.scale).add(room.position)))), "floor slots");
      check(new Set(pins.map(pin => pin.position.toArray().join())).size === 12, "distinct overflow");
      fixture.setCutaway(false);
      residents({ ...ctx, placements }, place, fixture.roots, () => true);
      for (const pin of pins) {
        const delta = pin.position.clone().sub(room.position);
        check(Math.abs(delta.x) > apron.width || Math.abs(delta.z) > apron.depth, "clear of walls");
      }
      fixture.glass.dispose();
      check(cutaway.visible, "roof restored");
    }
    const ray = new T.Raycaster();
    for (const loc of ctx.locs.filter(l => H.positioned(l) && l.active !== false)) {
      const group = props.roots.get(loc.id);
      group.traverse(node => {
        if (node.isMesh) check(node.userData.pickTarget?.id === loc.id, "location id");
      });
      ray.setFromCamera(group.position.clone().project(camera), camera);
      check(ray.intersectObject(group, true).length > 0, "location ray " + loc.id);
    }
    H.clear(root);
    props.glass.dispose();
    check(!root.children.length, "scene cleanup");
  }

  function grounding() {
    const H = V.hd2d;
    const T = H.THREE;
    const root = new T.Group();
    const place = p => new T.Vector3(p.x, 0, p.y);
    const keys = ["lean_to", "crude_shelter", "hearth", "well", "timber_house", "stone_house",
      "granary", "workshop", "library", "clinic", "cafe"];
    const locs = keys.map(asset_key => ({ id: asset_key, asset_key, x: 0, y: 0, condition: "worn" }));
    locs.push({ ...locs[0], id: "broken", status: "ruined" }, { ...locs[4], id: "lost", durability: 0 });
    const props = H.buildProps(root, { locs, spSnap: {} }, place, () => true);
    for (const [id, model] of props.roots) {
      const bounds = new T.Box3().setFromObject(model);
      const surfaces = model.getObjectsByProperty("isMesh", true).map(m => m.material);
      check(surfaces.some(m => m.map?.image.width === 256 && m.bumpMap === m.map), id + " crafted materials");
      check(bounds.min.y <= -28, id + " retaining base");
      if (["broken", "lost"].includes(id)) {
        check(!model.userData.cutaway && bounds.max.y <= 22, "low roofless ruin");
      }
    }
    for (const asset_key of keys.slice(0, 8)) {
      const shapes = new Set();
      for (const progress of [0, .3, .7, .95]) {
        const site = new T.Group();
        root.add(site);
        H.buildConstructionStage(site, { asset_key }, progress);
        check(new T.Box3().setFromObject(site).min.y === -28, asset_key + " site base");
        const meshes = site.getObjectsByProperty("isMesh", true);
        shapes.add(JSON.stringify(meshes.map(m => [m.geometry.parameters, m.position.toArray()])));
        for (const m of meshes.filter(m => m.geometry.parameters.width === Math.hypot(36, 22))) {
          const eave = m.localToWorld(new T.Vector3(Math.sign(m.position.x) * Math.hypot(36, 22) / 2, 0, 0));
          const top = asset_key === "crude_shelter" ? 30 : 40;
          check(Math.abs(eave.y - top) < 1e-6 && Math.abs(Math.abs(eave.x) - 36) < 1e-6, "seated rafters");
        }
      }
      check(shapes.size === 4, asset_key + " progression");
    }
    H.clear(root);
    props.glass.dispose();
    const bounds = { minX: 0, minY: 0, maxX: 800, maxY: 800, w: 800, h: 800 };
    const blocked = [100, 160, 300, 450, 600].map(x => ({ x, y: 200 }));
    const layers = { forests: blocked, brush: blocked, minerals: blocked,
      roads: [{ points: [[300, 50], [300, 500]] }],
      water: [{ points: [[450, 50], [450, 500]] },
        { polygon: [[520, 100], [680, 100], [680, 300], [520, 300]] }] };
    const ctx = { locs: [blocked[0]], spSnap: { layers } };
    H.grow(root, ctx, bounds, H.paths(ctx), place);
    check(root.children.every(m => m.name === "grass"), "yard, road, river and lake exclusions");
    const clear = H.clearance(ctx, bounds, H.paths(ctx));
    for (const batch of root.children) {
      for (let i = 0; i < batch.count; i++) {
        const matrix = new T.Matrix4();
        batch.getMatrixAt(i, matrix);
        check(clear({ x: matrix.elements[12], y: matrix.elements[14] }, 10), "grass clearance");
      }
    }
    H.clear(root);
    layers.forests = [{ id: "forest:w005", x: 400, y: 650, cleared: true }];
    H.grow(root, ctx, bounds, H.paths(ctx), place);
    const slope = H.felledPile({ x: 0, y: 0 }, p => new T.Vector3(p.x, p.x * .3, p.y));
    check(slope.rotation.y === Math.PI / 2 && slope.position.y < 0, "logs follow contour");
    H.clear(slope);
    const pile = root.children.find(m => m.isGroup);
    check(root.children.filter(m => m.isInstancedMesh && m.name !== "grass").length === 2, "stump and cut surface");
    check(pile?.children.filter(m => m.geometry.parameters.height === 24).length === 3, "felled timber");
    H.clear(root);
    const bridge = { points: [[100, 100], [200, 100]] };
    H.buildPaths(root, { spSnap: { layers: { bridges: [bridge] } } }, bounds, [], () => 0, { value: 0 });
    check(new T.Box3().setFromObject(root).min.y === -16, "bridge posts reach 20 below deck");
    H.clear(root);
  }

  grounding();
  speech();
  const ctx = V.worldContext.buildWorldContext();
  check(ctx.hasSpatial && ctx.day === V.worldContext.worldUI.day, "daily spatial projection");
  geometry(ctx);
  console.info("Wave 1 checks passed");
})(window.AgentpiaViewer);
