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

  function furnish(group, key, sleep) {
    const wood = P.wood;
    const oak = 0xc48851;
    for (let i = -4; i <= 4; i++) box(group, i % 2 ? oak : 0xb77949, 8.25, 1, 49, i * 8.4, 6, 0);
    for (const side of sides) {
      box(group, wood, 76, 4, 3, 0, 8, side * 24);
      box(group, wood, 3, 4, 47, side * 36, 8, 0);
    }
    box(group, P.stone, 16, 12, 8, 24, 12, -18);
    box(group, 0x402c32, 11, 8, 2, 24, 11, -14);
    const ember = new T.MeshStandardMaterial({ emissive: 0xff641b, emissiveIntensity: 3 });
    box(group, ember, 8, 3, 3, 24, 9, -13);
    box(group, ember, 3, 5, 2, 25, 11, -13);
    box(group, wood, 14, 7, 6, -2, 10, -14);
    box(group, oak, 19, 2, 10, -2, 14, -14);
    for (const x of [-14, 10]) box(group, wood, 5, 5, 5, x, 9, -9);
    if (sleep || key === "clinic") {
      box(group, wood, 13, 5, 24, -27, 9, -8);
      box(group, key === "clinic" ? 0xfff2cd : 0x357e79, 12, 2, 22, -27, 12, -8);
      box(group, 0xffeabc, 10, 2, 5, -27, 14, -15);
      for (const z of [-3, 0]) box(group, P.straw, 12, 1, 1, -27, 13, z);
    } else if (key === "library") {
      box(group, wood, 17, 20, 6, -25, 16, -19);
      for (const y of [12, 21]) {
        for (let i = 0; i < 6; i++) box(group, [P.tile, P.slate, P.straw][i % 3], 2, 6, 3, i * 2.4 - 31, y, -15);
      }
    } else if (["workshop", "smithy"].includes(key)) {
      box(group, wood, 14, 8, 15, -26, 10, -12);
      box(group, 0x383641, 6, 5, 6, -26, 16, -12);
      box(group, P.slate, 12, 3, 7, -26, 19, -12);
    } else if (["shop", "cafe", "tavern"].includes(key)) {
      box(group, wood, 16, 9, 7, -25, 11, -4);
      box(group, oak, 18, 2, 8, -25, 16, -4);
      for (const x of [-29, -20]) box(group, oak, 8, 8, 8, x, 10, -16);
    }
    group.userData.interiorSlots = [[-22, 10], [0, 4], [23, -3], [17, 14], [-7, 16]]
      .map(([x, z]) => new T.Vector3(x, 6.5, z));
  }

  function dwelling(root, key, privateHome, glass, worn) {
    root.userData.light = "window";
    const library = key === "library";
    const workshop = ["smithy", "workshop"].includes(key);
    const cafe = ["cafe", "tavern", "shop"].includes(key);
    const shelter = ["shelter", "crude_shelter", "bivouac", "lean_to"].includes(key);
    const home = shelter || privateHome || ["home", "house"].includes(key);
    const height = library ? 56 : shelter ? 30 : 40;
    const wall = worn ? 0xb69172 : workshop ? 0xbb8959 : 0xffdfab;
    const group = new T.Group();
    group.userData.isRoof = true;
    root.userData.cutaway = group;
    root.add(group);
    furnish(root, key, home);
    for (const s of sides) {
      if (key !== "lean_to" || s < 0) {
        box(group, wall, 74, height - 9, 3, 0, (height + 9) / 2, s * 24);
        box(group, P.wood, 84, 3, 4, 0, height, s * 26);
      }
      box(group, wall, 3, height - 9, 46, s * 36, (height + 9) / 2, 0);
      box(group, P.wood, 5, 3, 56, s * 36, height, 0);
    }
    for (let i = 0; i < 3; i++) box(root, 0xa06540, 21, 6 - i, 3, 0, 3 - i / 2, 28 + i * 3);
    box(root, P.stone, 80, 5, 54, 0, 3, 0);
    if (key !== "lean_to") box(group, P.wood, 14, 26, 3, 0, 19, 26);
    for (const s of sides) {
      for (const end of sides) box(group, P.wood, 5, height, 5, s * 36, height / 2, end * 24);
      if (key === "lean_to") continue;
      for (const y of library ? [19, 39] : [22]) {
        box(group, P.wood, 17, 16, 3, s * 21, y, 26);
        for (const edge of sides) box(group, P.slate, 4, 14, 2, s * 21 + edge * 10, y, 28);
        box(group, glass, 13, 12, 2, s * 21, y, 28);
        box(group, P.wood, 2, 13, 2, s * 21, y, 29);
      }
    }
    if (key === "lean_to") {
      box(group, P.straw, 84, 5, 61, 0, height + 4, 0).rotation.x = .13;
      return;
    }
    const gable = new T.Shape();
    gable.moveTo(-38, 0);
    gable.lineTo(0, 22);
    gable.lineTo(38, 0);
    const attic = new T.ExtrudeGeometry(gable, { depth: 50, bevelEnabled: false });
    H.mesh(group, attic, new T.MeshStandardMaterial({ color: wall })).position.set(0, height, -25);
    const tile = workshop ? P.wood : home || cafe ? P.tile : P.slate;
    roof(group, shelter ? P.straw : worn ? 0x795542 : tile, height);
    box(group, P.stone, 10, 32, 10, 24, height + 13, -16);
    box(group, P.wood, 12, 3, 12, 24, height + 29, -16);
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
    } else return false;
    return true;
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
      group.userData.apron = { x: loc.x, y: loc.y, width: footprint.max.x - group.position.x,
        depth: footprint.max.z - group.position.z };
      roots.set(loc.id, group);
    }
    for (const project of ctx.humanProjects || []) {
      if (!H.positioned(project) || !["under_construction", "gathering_materials"].includes(project.status)) continue;
      const ratio = H.projectProgress(project);
      if (ratio !== null && ratio < 1) H.buildConstructionStage(foundation(project), project, ratio);
    }
    function setCutaway(enabled) {
      for (const group of roots.values()) {
        if (group.userData.cutaway) group.userData.cutaway.visible = !enabled;
      }
    }
    return { glass, roots, setCutaway };
  };
})(window.AgentpiaViewer);
