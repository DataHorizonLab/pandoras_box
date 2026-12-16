"use strict";

(function (V) {
  const H = V.hd2d;
  const T = H.THREE;
  const P = H.palette;
  const box = H.box;
  const sides = [-1, 1];

  function furnish(group, key, sleep) {
    const wood = P.wood;
    const oak = 0xc48851;
    for (let i = -4; i <= 4; i++) box(group, i % 2 ? oak : 0xb77949, 8.25, 1, 49, i * 8.4, 6, 0);
    for (const side of sides) {
      box(group, wood, 76, 4, 3, 0, 8, side * 24);
      box(group, wood, 3, 4, 47, side * 36, 8, 0);
    }
    if (key === "granary") {
      for (const x of [-26, 22]) {
        H.crate(group, x, -14, 6.5);
        H.crate(group, x, -14, 16.5);
        H.grain(group, x, 31);
      }
      H.crate(group, -13, 31);
      H.crate(group, -13, 31, 10);
      group.userData.interiorSlots = [-22, 0, 22].map(x => new T.Vector3(x, 6.5, 6));
      return;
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
    const store = key === "granary";
    const stone = key === "stone_house";
    const home = !store && (privateHome || stone || key === "timber_house" || ["home", "house"].includes(key));
    const height = library ? 56 : 40;
    const finishes = { stone_house: 0xb5afa3, timber_house: 0x9e6a3f, granary: 0xb47d46 };
    const wall = finishes[key] ?? (worn ? 0xb69172 : workshop ? 0xbb8959 : 0xffdfab);
    const group = new T.Group();
    group.userData.isRoof = true;
    root.userData.cutaway = group;
    root.add(group);
    box(root, P.stone, 80, 34, 54, 0, -11, 0);
    furnish(root, key, home);
    for (const s of sides) {
      const step = store || key === "timber_house" ? 4 : height - 9;
      for (let y = 9; y < height; y += step) {
        const h = Math.min(step, height - y);
        const thickness = 3 + (y % 8 === 1 ? 1 : 0);
        box(group, wall, 74, h, thickness, 0, y + h / 2, s * 24);
        box(group, wall, thickness, h, 46, s * 36, y + h / 2, 0);
        if (key === "timber_house") {
          for (const e of sides) box(group, 0xbe8954, 6, h, 8, s * 36, y + h / 2, e * 24);
        }
      }
      box(group, P.wood, 80, 3, 5, 0, height - 1.5, s * 24);
      box(group, P.wood, 5, 3, 52, s * 36, height - 1.5, 0);
      for (const end of sides) box(group, P.wood, 5, height, 5, s * 36, height / 2, end * 24);
      if (store) {
        box(group, P.wood, 4, height, 4, s * 36, height / 2, 35);
        box(group, P.wood, 5, 3, 14, s * 36, height - 1.5, 30);
        continue;
      }
      for (const y of library ? [19, 39] : [22]) {
        box(group, P.wood, 17, 16, 3, s * 21, y, 26);
        for (const edge of sides) box(group, P.slate, 4, 14, 2, s * 21 + edge * 10, y, 28);
        box(group, glass, 13, 12, 2, s * 21, y, 28);
        box(group, P.wood, 2, 13, 2, s * 21, y, 29);
      }
    }
    for (let i = 0; i < 3; i++) box(root, 0xa06540, 21, 6 - i * 2, 3, 0, 3 - i, 28 + i * 3);
    box(group, P.wood, store ? 24 : 14, 26, 3, 0, 19, 26);
    if (home) {
      H.logs(root, -24, 33);
      if (stone) H.bucket(root, 23, 34);
      else H.barrel(root, 23, 35);
    }
    const gable = new T.Shape();
    gable.moveTo(-38, 0);
    gable.lineTo(0, 22);
    gable.lineTo(38, 0);
    const attic = new T.ExtrudeGeometry(gable, { depth: 50, bevelEnabled: false });
    const uv = attic.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 60, uv.getY(i) / 36);
    H.mesh(group, attic, H.propFinish(wall)).position.set(0, height, -25);
    const tile = workshop ? P.wood : home || cafe ? P.tile : P.slate;
    H.pitchedRoof(group, worn ? 0x795542 : tile, height, 4, store);
    if (store) {
      box(group, P.wood, 76, 3, 4, 0, height - 1.5, 35);
      return;
    }
    box(group, P.stone, 10, height + 10, 10, 24, height / 2 + 22, -18);
    box(group, P.wood, 12, 3, 12, 24, height + 28.5, -18);
    if (cafe) {
      for (let i = -3; i <= 3; i++) {
        box(group, i % 2 ? P.tile : 0xffecbb, 10, 3, 16, i * 10, 28, 32).rotation.x = .3;
      }
    }
    if (key === "clinic") {
      box(group, 0xbc3824, 16, 5, 2, 0, 41, 25);
      box(group, 0xbc3824, 5, 16, 2, 0, 41, 25);
    }
    if (worn) box(group, P.wood, 25, 4, 3, 21, 18, 25.5).rotation.z = .5;
  }

  function shelter(root, lean) {
    const deck = H.deck(root, 0x987356);
    const frame = new T.Group();
    frame.userData.isRoof = true;
    root.userData.cutaway = frame;
    deck.add(frame);
    root.userData.interiorSlots = [-6, 12, 24].map(x => new T.Vector3(x, 6, 7));
    if (lean) {
      H.leanFrame(frame);
      for (let z = -7; z <= 13; z += 2) box(deck, z % 4 === 1 ? P.straw : 0xbb914c, 30, 1, 2, -13, .5, z);
    } else {
      for (const s of sides) {
        box(frame, 0xb88557, 4, 24, 48, s * 36, 12, 0);
        box(frame, 0xb88557, 28, 24, 4, s * 22, 12, 24);
        for (const e of sides) box(frame, P.wood, 6, 24, 6, s * 36, 12, e * 24);
        box(frame, P.wood, 76, 3, 5, 0, 22.5, s * 24);
      }
      box(frame, 0xb88557, 72, 24, 4, 0, 12, -24);
      for (const s of sides) box(frame, P.wood, 5, 3, 48, s * 36, 22.5, 0);
      H.pitchedRoof(frame, P.straw, 24);
      box(deck, P.wood, 16, 4, 28, -24, 2, -4);
      box(deck, 0xe1bd7c, 16, 2, 28, -24, 5, -4);
      const pit = new T.Group();
      deck.add(pit);
      pit.position.set(21, 0, 31);
      pit.scale.setScalar(.29);
      H.fire(pit);
      for (let i = 0; i < 10; i++) box(pit, P.stone, 9, 6, 9, 17 * Math.sin(i * .628), 3, 17 * Math.cos(i * .628));
    }
    H.logs(deck, -24, 30);
    H.bucket(deck, lean ? 26 : 37, 30);
  }

  function ruinedStructure(group, key) {
    const ring = ["hearth", "well"].includes(key);
    const deck = H.deck(group, 0x89796a, ring);
    const w = ring ? 20 : 34;
    for (const s of sides) {
      box(deck, P.stone, w * 2, 4, 5, 0, 2, s * 19);
      box(deck, P.stone, 5, 4, 38, s * w, 2, 0);
      for (const e of sides) {
        const h = 10 + s * 3 + e * 2;
        box(deck, P.wood, 5, h, 5, s * w, h / 2, e * 19);
      }
      box(deck, P.wood, w * 1.5, 5, 5, 0, 2.5, s * 7).rotation.y = s * .18;
    }
    for (let i = 0; i < 12; i++) {
      const rock = H.mesh(deck, new T.DodecahedronGeometry(3), H.propFinish(P.stone));
      rock.position.set(Math.sin(i * 4) * (w - 3), 2, Math.cos(i) * 15);
    }
  }

  function outdoor(group, key) {
    if (key === "open_ground" || key === "wild_meadow") {
      return true;
    } else if (["park", "plaza", "clearing"].includes(key)) {
      const color = key === "plaza" ? P.stone : P.grass;
      box(group, color, 88, 1, 60, 0, .7, 0);
    } else if (key === "garden") {
      box(group, P.wood, 86, 4, 56, 0, 2, 0);
      for (let z = -20; z <= 20; z += 10) box(group, z % 20 ? P.moss : P.grass, 78, 6, 6, 0, 6, z);
    } else if (key === "well" || key === "hearth") {
      if (key === "hearth") group.userData.light = "fire";
      H.ring(H.deck(group, P.stone, true), key === "well");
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
      group.scale.set(w, Math.max(1, Math.min(w, d)), d);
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
      if (raw.status === "ruined" || raw.durability === 0) ruinedStructure(group, key);
      else if (["lean_to", "crude_shelter", "shelter", "bivouac"].includes(key)) shelter(group, key === "lean_to");
      else if (!outdoor(group, key)) dwelling(group, key, home, glass, worn);
      const footprint = new T.Box3().setFromObject(group);
      if (footprint.isEmpty()) {
        // Raycasts still reach open ground without a visible floor or a shadow.
        const hit = new T.Mesh(new T.CircleGeometry(14, 16), new T.MeshBasicMaterial({ visible: false, side: T.DoubleSide }));
        hit.rotation.x = -Math.PI / 2;
        group.add(hit);
      }
      group.traverse(node => {
        if (node.isMesh) node.userData.pickTarget = { kind: "location", id: loc.id };
      });
      group.userData.apron = footprint.isEmpty()
        ? { x: loc.x, y: loc.y, width: 12, depth: 12 }
        : { x: loc.x, y: loc.y, width: footprint.max.x - group.position.x, depth: footprint.max.z - group.position.z };
      roots.set(loc.id, group);
    }
    for (const project of ctx.humanProjects || []) {
      if (H.positioned(project) && H.activeSite(project)) {
        H.buildConstructionStage(foundation(project), project, H.projectProgress(project));
      }
    }
    function setCutaway(enabled) {
      for (const group of roots.values()) {
        if (group.userData.cutaway) group.userData.cutaway.visible = !enabled;
      }
    }
    return { glass, roots, setCutaway };
  };
})(window.AgentpiaViewer);
