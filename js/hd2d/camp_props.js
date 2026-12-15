"use strict";

(function (H) {
  const T = H.THREE;
  const { wood, stone, straw, slate, clear } = H.palette;
  const box = H.box;
  const iron = 0x373134;

  function round(g, color, x, y, z, r, h, bottom = r) {
    const geometry = new T.CylinderGeometry(r, bottom, h, 12);
    const finish = color === clear || color === iron ? new T.MeshStandardMaterial({ color }) :
      H.propFinish(color, color === wood ? "bark" : undefined);
    const mesh = H.mesh(g, geometry, finish);
    mesh.position.set(x, y, z);
    return mesh;
  }

  H.deck = (root, color = stone, circular = false) => {
    if (circular) round(root, color, 0, -11, 0, 37, 34, 39);
    else box(root, color, 96, 34, 74, 0, -11, 0);
    const deck = new T.Group();
    deck.position.y = 6;
    root.add(deck);
    return deck;
  };

  H.bucket = (g, x, z, floor = 0, size = 1) => {
    const pail = new T.Group();
    g.add(pail);
    pail.position.set(x, floor, z);
    pail.scale.setScalar(size);
    round(pail, 0xb37945, 0, 4, 0, 5, 8, 4);
    for (const y of [1, 7]) round(pail, iron, 0, y, 0, 4.4 + y / 8, 1);
    round(pail, clear, 0, 8, 0, 4, .3);
    for (const s of [-1, 1]) box(pail, iron, 1, 5, 1, s * 4.8, 9, 0);
    box(pail, wood, 10, 1, 1, 0, 11.5, 0);
  };

  H.barrel = (g, x, z) => {
    round(g, 0x996239, x, 4, z, 8, 8, 6.8);
    round(g, 0xb17946, x, 12, z, 6.8, 8, 8);
    for (const y of [2, 8, 14]) round(g, iron, x, y, z, y === 8 ? 8.2 : 7.4, 1);
    round(g, clear, x, 16, z, 6, .3);
  };

  H.logs = (g, x, z, length = 22) => {
    for (const [y, dz] of [[3, -3], [3, 3], [3 + Math.sqrt(27), 0]]) {
      round(g, wood, x, y, z + dz, 3, length).rotation.z = Math.PI / 2;
      for (const s of [-1, 1]) {
        round(g, straw, x + s * length / 2, y, z + dz, 2.4, .3).rotation.z = Math.PI / 2;
      }
    }
  };

  H.felledPile = (point, place, turned = false) => {
    const heights = [];
    for (const dx of [-12, -6, 0, 6, 12]) {
      for (const dy of [-3, 3]) {
        const x = point.x + (turned ? dy : dx);
        const y = point.y + (turned ? dx : dy);
        heights.push(place({ x, y }).y);
      }
    }
    const low = Math.min(...heights);
    if (Math.max(...heights) - low > 3) return turned ? null : H.felledPile(point, place, true);
    const pile = new T.Group();
    pile.position.copy(place(point));
    pile.position.y = low;
    if (turned) pile.rotation.y = Math.PI / 2;
    H.logs(pile, 0, 0, 24);
    return pile;
  };

  H.crate = (g, x, z, floor = 0) => {
    box(g, 0xbc8045, 13, 10, 10, x, floor + 5, z);
    for (const s of [-1, 1]) box(g, wood, 2, 10, 11, x + s * 5, floor + 5, z);
    box(g, straw, 12, 1, 1, x, floor + 5, z + 5).rotation.z = .65;
  };

  H.grain = (g, x, z) => {
    round(g, 0xe4ce95, x, 5, z, 5, 10, 6);
    round(g, straw, x, 11, z, 2, 2, 5);
    round(g, wood, x, 12, z, 2, 1);
  };

  function tripod(g) {
    for (let i = 0; i < 3; i++) {
      const angle = i * Math.PI * 2 / 3;
      const foot = new T.Vector3(Math.sin(angle) * 23, 0, Math.cos(angle) * 23);
      const axis = new T.Vector3(0, 36, 0).sub(foot);
      const pole = box(g, wood, 2, axis.length(), 2, foot.x / 2, 18, foot.z / 2);
      pole.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
    }
    round(g, straw, 0, 34, 0, 3, 2);
  }

  H.fire = g => {
    const bed = round(g, 0x532919, 0, 1, 0, 14, 2);
    bed.material.emissive.setHex(0xff5011);
    bed.material.emissiveIntensity = 2;
    for (const s of [-1, 1]) box(g, 0x392723, 23, 3, 4, 0, 5 + s * 1.5, 0).rotation.y = s * .65;
  };

  H.ring = (g, well, stage = 4) => {
    const rows = well ? 4 : 2;
    for (let j = 0; j < (stage === 1 ? rows / 2 : rows); j++) {
      for (let i = 0; i < 12; i++) {
        const a = (i + j / 2) * Math.PI / 6;
        const h = well ? 5 : 3;
        const block = box(g, i % 3 ? stone : 0x93897b, 9, h, 6,
          Math.sin(a) * 17, (j + .5) * h, Math.cos(a) * 17);
        block.rotation.y = a;
      }
    }
    if (stage === 1) {
      box(g, wood, 2, 23, 2, -24, 12, 0);
      box(g, slate, 6, 7, 1, -24, 3.5, 0);
    } else if (well) {
      for (const s of [-1, 1]) box(g, wood, 4, 44, 4, s * 17, 22, 0);
      if (stage >= 3) {
        box(g, wood, 48, 5, 5, 0, 42, 0);
        round(g, straw, 0, 35, 0, .6, 12);
        H.bucket(g, 0, 0, 17);
        if (stage === 4) round(g, clear, 0, 8, 0, 14.5, 16);
      }
    } else {
      tripod(g);
      if (stage >= 3) {
        round(g, iron, 0, 27, 0, .7, 16);
        round(g, iron, 0, 17, 0, 7, 7, 5);
        round(g, 0x625355, 0, 20, 0, 7.5, 1);
        if (stage === 4) H.fire(g);
      }
      H.logs(g, 0, -27, 20);
    }
    H.bucket(g, 21, 18);
  };
})(window.AgentpiaViewer.hd2d);
