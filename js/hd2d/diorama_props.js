"use strict";

(function (V) {
  const H = V.hd2d;
  const T = H.THREE;
  const P = H.palette;
  const box = H.box;
  const sides = [-1, 1];

  function roof(group, color, height) {
    for (const side of sides) {
      const panel = box(group, color, 49, 5, 62, 21 * side, height + 11, 0);
      panel.rotation.z = -side * .52;
    }
    box(group, P.wood, 5, 5, 64, 0, height + 23, 0);
  }

  function dwelling(group, key, privateHome, glass, worn) {
    group.userData.light = "window";
    const library = key === "library";
    const workshop = ["smithy", "workshop"].includes(key);
    const cafe = ["cafe", "tavern", "shop"].includes(key);
    const home = privateHome || ["home", "house"].includes(key);
    const height = library ? 48 : 34;
    const wall = worn ? 0xb69172 : workshop ? 0xbb8959 : 0xffdfab;
    box(group, wall, 76, height, 50, 0, height / 2, 0);
    box(group, P.stone, 80, 5, 54, 0, 3, 0);
    box(group, P.wood, 14, 23, 3, 0, 13, 26);
    for (const s of sides) {
      box(group, P.wood, 4, height, 53, s * 36, height / 2, 0);
      for (const y of library ? [15, 35] : [19]) {
        box(group, P.wood, 17, 16, 3, s * 21, y, 26);
        box(group, glass, 13, 12, 2, s * 21, y, 28);
        box(group, P.wood, 2, 13, 2, s * 21, y, 29);
      }
    }
    const gable = new T.Shape();
    gable.moveTo(-38, 0);
    gable.lineTo(0, 22);
    gable.lineTo(38, 0);
    const attic = new T.ExtrudeGeometry(gable, { depth: 50, bevelEnabled: false });
    H.mesh(group, attic, new T.MeshStandardMaterial({ color: wall })).position.set(0, height, -25);
    const tile = workshop ? P.wood : home || cafe ? P.tile : P.slate;
    roof(group, worn ? 0x795542 : tile, height);
    if (home || workshop) box(group, P.stone, 10, 32, 10, 24, height + 13, -10);
    if (cafe) {
      for (let i = -3; i <= 3; i++) {
        box(group, i % 2 ? P.tile : 0xffecbb, 10, 3, 16, i * 10, 28, 34).rotation.x = .3;
      }
    }
    if (key === "clinic") {
      box(group, 0xbc3824, 16, 5, 2, 0, 41, 27);
      box(group, 0xbc3824, 5, 16, 2, 0, 41, 27);
    }
    if (worn) box(group, P.wood, 25, 4, 3, 21, 18, 31).rotation.z = .5;
  }

  function outdoor(group, key) {
    if (["open_ground", "wild_meadow", "park", "plaza", "clearing"].includes(key)) {
      const color = key === "plaza" ? P.stone : key === "open_ground" ? P.sand : P.grass;
      box(group, color, 88, 1, 60, 0, .7, 0);
    } else if (key === "garden") {
      box(group, P.wood, 86, 4, 56, 0, 2, 0);
      for (let z = -20; z <= 20; z += 10) box(group, z % 20 ? P.moss : P.grass, 78, 6, 6, 0, 6, z);
    } else if (key === "well" || key === "hearth") {
      const well = key === "well";
      const rim = new T.CylinderGeometry(20, 21, well ? 18 : 6, 10);
      H.mesh(group, rim, new T.MeshStandardMaterial({ color: P.stone })).position.y = well ? 9 : 3;
      const center = new T.CylinderGeometry(14, 14, 2, 10);
      const surface = new T.MeshStandardMaterial({ color: well ? P.clear : 0x53362d });
      if (!well) {
        group.userData.light = "fire";
        surface.emissive.setHex(0xff641a);
        surface.emissiveIntensity = 3;
      }
      H.mesh(group, center, surface).position.y = well ? 18 : 6;
      if (well) {
        for (const s of sides) box(group, P.wood, 4, 42, 4, 18 * s, 21, 0);
        box(group, P.wood, 48, 5, 5, 0, 42, 0);
      }
    } else if (["lean_to", "shelter", "crude_shelter", "bivouac"].includes(key)) {
      for (const s of sides) box(group, P.wood, 4, 30, 4, 29 * s, 15, 15);
      if (key === "lean_to") box(group, P.straw, 76, 5, 61, 0, 18, -3).rotation.x = -.55;
      else roof(group, P.straw, 25);
    } else return false;
    return true;
  }

  function scaffold(group) {
    for (const side of sides) {
      for (const end of sides) box(group, P.wood, 4, 46, 4, end * 40, 23, side * 26);
      for (const y of [8, 24, 40]) box(group, P.straw, 88, 3, 3, 0, y, side * 26);
      box(group, P.wood, 88, 3, 3, 0, 22, side * 26).rotation.z = .41;
    }
  }

  H.buildProps = (parent, ctx, place, enabled) => {
    const glass = new T.MeshStandardMaterial({ color: 0xffcf78, emissive: 0xff912c });
    const roots = new Map();
    function foundation(item) {
      const group = new T.Group();
      parent.add(group);
      group.position.copy(place(item));
      const w = (item.width || 90) / 100;
      const d = (item.height || 60) / 76;
      group.scale.set(w, Math.min(w, d), d);
      return group;
    }
    for (const loc of ctx.locs) {
      if (!H.positioned(loc) || loc.active === false) continue;
      const home = loc.kind === "private";
      if (!enabled(home ? "private" : "public")) continue;
      const raw = ctx.spSnap.locations?.[loc.id] || loc;
      const key = String(raw.asset_key || raw.visual_type || "").toLowerCase();
      const group = foundation(loc);
      const worn = (raw.durability ?? 100) < 50 || raw.condition === "worn";
      if (!outdoor(group, key)) dwelling(group, key, home, glass, worn);
      if (raw.status === "ruined" || raw.durability === 0) group.scale.y *= .32;
      group.traverse(node => {
        if (node.isMesh) node.userData.pickTarget = { kind: "location", id: loc.id };
      });
      const footprint = new T.Box3().setFromObject(group);
      group.userData.apron = { x: loc.x, y: loc.y, depth: footprint.max.z - group.position.z };
      roots.set(loc.id, group);
    }
    for (const project of ctx.humanProjects || []) {
      if (!H.positioned(project) || !["under_construction", "gathering_materials"].includes(project.status)) continue;
      scaffold(foundation(project));
    }
    return { glass, roots };
  };
})(window.AgentpiaViewer);
