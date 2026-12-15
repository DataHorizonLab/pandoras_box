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

  function geometry(ctx) {
    const H = V.hd2d;
    const T = H.THREE;
    const root = new T.Group();
    const bounds = V.worldMapLayout.resolveBoundsBox(ctx.spSnap.coordinate_system.bounds);
    const features = H.paths(ctx);
    const sample = H.buildTerrain(root, ctx, bounds, features);
    const ground = root.children[0].material;
    check(ground.map.image.width === 128 && ground.map.wrapS === T.RepeatWrapping &&
      ground.map.minFilter === T.NearestFilter && ground.vertexColors, "pixel terrain");
    const place = p => H.toWorld(p.x, p.y, sample(p.x, p.y), bounds);
    H.grow(root, ctx.spSnap.layers || {}, place);
    H.buildPaths(root, ctx, bounds, features, sample, { value: 0 });
    for (const mesh of root.children.filter(child => child.material?.uniforms?.shore)) {
      const m = mesh.material;
      check(m.polygonOffset && m.polygonOffsetFactor === -2 && m.polygonOffsetUnits === -2, "water depth bias");
    }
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

  speech();
  const ctx = V.worldContext.buildWorldContext();
  check(ctx.hasSpatial && ctx.day === V.worldContext.worldUI.day, "daily spatial projection");
  geometry(ctx);
  console.info("Wave 1 checks passed");
})(window.AgentpiaViewer);
