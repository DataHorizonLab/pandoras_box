"use strict";

(function (H) {
  const T = H.THREE;
  const { wood, stone, straw, tile } = H.palette;
  const oak = 0xbc8045;
  const sides = [-1, 1];
  const box = H.box;

  H.projectProgress = ({ status, progress, work_done, work_required }) => {
    if (status === "gathering_materials") return 0;
    if (Number.isFinite(progress) && progress >= 0 && progress <= 1) return progress;
    if (Number.isFinite(work_done) && work_done >= 0 && Number.isFinite(work_required) && work_required > 0) {
      return work_done / work_required;
    }
    return null;
  };

  H.pitchedRoof = (g, color, wallTop, stage = 4, porch = false) => {
    const length = Math.hypot(36, 22);
    const pitch = Math.atan2(22, 36);
    const front = porch ? 38 : 30;
    for (const s of sides) {
      const angle = -s * pitch;
      for (const z of (porch ? [-24, -12, 0, 12, 24, 35] : [-24, -12, 0, 12, 24])) {
        box(g, wood, length, 3, 3, s * 18, wallTop + 11, z).rotation.z = angle;
      }
      const end = stage === 2 ? 0 : stage === 3 ? front - 8 : front;
      for (let z = -30; z < end; z += 10) {
        const depth = Math.min(10, end - z);
        const panel = box(g, color, length + 8, 4, depth, s * 18 - 3.5 * Math.sin(angle),
          wallTop + 11 + 3.5 * Math.cos(angle), z + depth / 2);
        panel.rotation.z = angle;
      }
    }
    box(g, wood, 5, 6, front + 30, 0, wallTop + 24, (front - 30) / 2);
  };

  H.leanFrame = (g, stage = 4) => {
    for (const s of sides) {
      box(g, wood, 4, 24, 4, s * 30, 12, 18);
      box(g, oak, 3, 9, 3, s * 27, 20, 18).rotation.z = s * .65;
      box(g, straw, 5, 2, 5, s * 30, 22, 18);
    }
    box(g, wood, 72, 4, 4, 0, 24, 18);
    if (stage < 2) return;
    const length = Math.hypot(42, 24);
    const angle = -Math.atan2(24, 42);
    for (const x of [-32, -16, 0, 16, 32]) {
      box(g, oak, 3, 3, length, x, 12, -3).rotation.x = angle;
    }
    for (let x = -36; x < (stage === 2 ? 0 : stage === 3 ? 27 : 36); x += 9) {
      box(g, straw, 9, 5, length + 6, x + 4.5, 12 + 4 * Math.cos(angle),
        -3 + 4 * Math.sin(angle)).rotation.x = angle;
    }
  };

  function ladder(g, top) {
    const frame = new T.Group();
    g.add(frame);
    frame.position.set(-21, 0, 36);
    frame.rotation.x = -Math.atan2(12, top);
    const height = Math.hypot(top, 12);
    for (const s of sides) box(frame, oak, 2, height, 2, s * 6, height / 2, 0);
    for (let y = 4; y < height; y += 6) box(frame, straw, 12, 2, 2, 0, y, 0);
  }

  function stones(g) {
    for (const [x, z] of [[11, -10], [20, -11], [16, -3]]) {
      box(g, stone, 8, 6, 7, x, 3, z).rotation.y = x;
    }
  }

  function supplies(g, ring, shelter) {
    if (ring) {
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        box(g, wood, 2, 10, 2, 24 * Math.sin(a), 5, 24 * Math.cos(a));
      }
      stones(g);
      return H.bucket(g, 21, 18);
    }
    H.logs(g, -18, 9, 32);
    for (const s of sides) {
      for (const e of sides) box(g, wood, 3, 15, 3, s * 42, 7.5, e * 28);
      box(g, straw, 84, 1, 1, 0, 12, s * 28);
      box(g, straw, 1, 1, 56, s * 42, 12, 0);
    }
    if (shelter) {
      for (const z of [-14, -10, -6]) box(g, oak, 40, 2, 2, -13, 1, z);
      box(g, straw, 14, 9, 28, 23, 4.5, 0);
      for (const z of [-7, 7]) box(g, wood, 15, 10, 2, 23, 5, z);
    } else {
      stones(g);
      H.crate(g, 25, 13);
    }
  }

  function frame(g, key, stage, hut) {
    const top = hut ? 24 : 34;
    const store = key === "granary";
    const wall = hut ? 0xb88557 : key === "stone_house" ? 0xb5afa3 : 0x9e6a3f;
    const h = stage === 3 ? top - 3 : top / 2;
    for (const s of sides) {
      for (const e of sides) {
        box(g, wood, 5, top, 5, s * 36, top / 2, e * 24);
        if (hut) box(g, straw, 6, 2, 6, s * 36, top - 4, e * 24);
      }
      box(g, wood, 80, 3, 5, 0, top - 1.5, s * 24);
      box(g, wood, 5, 3, 48, s * 36, top - 1.5, 0);
      if (stage === 1) continue;
      box(g, wall, 3, h, 48, s * 36, h / 2, 0);
      box(g, wall, 28, h, 3, s * 22, h / 2, 24);
    }
    if (store) {
      for (const s of sides) box(g, wood, 4, top, 4, s * 36, top / 2, 35);
      box(g, wood, 76, 3, 4, 0, top - 1.5, 35);
    }
    if (stage === 1 && hut) {
      for (const z of [-24, 24]) box(g, oak, 4, 22, 4, 0, top + 11, z);
      box(g, wood, 4, 4, 56, 0, top + 22, 0);
    }
    if (stage > 1) {
      box(g, wall, 72, h, 3, 0, h / 2, -24);
      H.pitchedRoof(g, hut ? straw : store ? H.palette.slate : key === "workshop" ? wood : tile, top, stage, store);
    }
    if (hut) return;
    if (stage === 2) {
      for (const x of [-40, 0, 40]) box(g, oak, 2, 42, 2, x, 21, 35);
      for (const y of [12, 26]) box(g, straw, 86, 2, 10, 0, y, 32);
    } else ladder(g, top);
    if (stage === 3) H.crate(g, 22, 31);
  }

  H.activeSite = p => ["gathering_materials", "under_construction"].includes(p.status) &&
    (H.projectProgress(p) ?? 1) < 1;

  H.buildConstructionStage = (group, project, progress) => {
    const stage = progress < .25 ? 0 : progress < .55 ? 1 : progress < .9 ? 2 : 3;
    group.userData.constructionStage = stage;
    group.userData.projectId = project.id;
    const key = project.asset_key;
    const ring = key === "well" || key === "hearth";
    const shelter = key === "lean_to" || key === "crude_shelter";
    const g = H.deck(group, stage ? stone : 0xb88659, ring);
    if (!stage) return supplies(g, ring, shelter);
    if (ring) return H.ring(g, key === "well", stage);
    if (key === "lean_to") H.leanFrame(g, stage);
    else frame(g, key, stage, shelter);
    if (shelter && stage === 3) H.logs(g, -22, 31);
  };
})(window.AgentpiaViewer.hd2d);
