"use strict";

(function (H) {
  const T = H.THREE;
  const bark = 0x70412c;
  const cream = 0xffefcd;
  const dark = 0x392933;

  function animal(add, species, threat) {
    const hare = /hare|rabbit/.test(species);
    const deer = /deer/.test(species);
    const boar = /boar/.test(species);
    const fur = hare ? 0xf0f7ff : deer ? 0xc58448 : boar ? 0x693e33 : /fox/.test(species) ? 0xe76427 : 0x718295;
    const y = hare ? 4 : deer ? 10 : 7;
    add("box", fur, 0, y, 0, hare ? 8 : 15, boar ? 9 : 6, boar ? 9 : 6);
    const x = hare ? 4 : 7;
    const top = y + (deer ? 6 : boar ? 0 : 3);
    add("box", fur, x, top, 0, 6, 6, 6);
    add("box", boar ? 0xc58173 : cream, x + 3, top - 1, 0, 3, 2, 4);
    add("box", dark, x + 4.5, top, 0, 1, 1, 2);
    for (const side of [-1, 1]) {
      add("box", dark, x + 1, top + .6, side * 3, 1.4, 1.5, .5);
      add("box", hare ? 0xffc4bf : fur, x - 1, top + 3, side * 2, 2, hare ? 11 : 4, 1.6, .24);
      for (const leg of [-1, 1]) {
        add("box", fur, leg * (x - 2), y / 2, side * 2, 2, y, 2);
      }
      if (deer) {
        add("box", bark, x, top + 5, side * 3, 1, 8, 1, .3);
        add("box", bark, x + 1, top + 6, side * 3, 1, 4, 1, -.65);
      }
      if (boar) add("cone", cream, x + 3, top, side * 2, 1, 4, 1);
    }
    if (!boar) add("box", hare || deer ? cream : fur, -x, y + 1, 0, hare || deer ? 4 : 10, 3, 3, -.4);
    if (threat > .5) add("gem", 0xff5533, 0, top + 12, 0, 2, 3, 2);
  }

  function tree(add, id, species, theme, seed) {
    const { leaf, tip } = theme;
    if (/cact/.test(species)) {
      add("box", leaf, 0, 15, 0, 7, 31, 7);
      for (const side of [-1, 1]) {
        add("box", leaf, 5 * side, 12, 0, 10, 5, 5);
        add("box", tip, 9 * side, 17, 0, 5, 12, 5);
      }
      add("ball", 0xff625e, 0, 31, 0, 3, 2, 3);
    } else H.treeParts(H.treeType(id, species, seed), add);
  }

  function decorate(add, layer, p, id, seed) {
    const theme = H.theme(id);
    const species = p.species || "";
    if (layer === "wildlife" && p.kind === "fauna") return animal(add, species, p.threat);
    if (layer === "forests" && p.cleared) {
      for (const z of [-4, 0, 4]) {
        const y = z ? 3 : 8;
        add("box", bark, 0, y, z, 20, 5, 5);
        add("box", 0xe2ae67, 0, y, z, 21, 4, 4);
      }
    } else if (layer === "forests" || /cact/.test(species)) {
      tree(add, id, species, theme, seed);
    } else if (layer === "minerals" || layer === "rocks") {
      add("ball", theme.rock, 0, 6, 0, 16, 14, 14);
      if (layer === "minerals") {
        const iron = id === "arid_crags" || /iron/.test(species);
        add("gem", iron ? 0x584958 : 0xffbf67, 4, 14, 0, 9, 14, 8, -.35);
      }
    } else {
      if (id === "scorched_oasis" && layer === "brush" && !species) return tree(add, id, "cactus", theme);
      if (layer === "brush") return add("grass", theme.tip, 0, 0, 0, 22, 14, 22);
      for (let i = -2; i <= 2; i++) {
        add("ball", i % 2 ? theme.leaf : theme.tip, i * 3, 4, 0, 2, 8, 4, -i * .55);
      }
      if (layer === "wildlife" || id === "temperate_valley") {
        const color = /berr/.test(species) ? 0xed2741 : /herb/.test(species) ? 0xcda7ff : 0xffdf75;
        for (let i = -1; i <= 1; i++) add("ball", color, i * 5, 10, i * 2, 2, 2, 2);
      }
    }
  }

  H.chunkFlora = (manager, ctx, features, place) => {
    const clear = H.clearance(ctx, manager.bounds, features);
    H.wildGrass(clear, manager.bounds, features, place, null, manager);
    const layers = ctx.spSnap.layers || {};
    const buckets = new Map();
    function collect(layer, p) {
      if (!H.positioned(p) || (p.cleared && layer !== "forests") || p.count === 0) return;
      const owner = manager.owner(p);
      const scale = T.MathUtils.clamp(p.scale ?? 1, .65, 1.18);
      const mature = layer === "forests" && !p.cleared;
      const radius = mature ? 35 : layer === "minerals" || layer === "rocks" ? 19 : 15;
      if (!owner || !clear(p, radius * scale)) return;
      if (!buckets.has(owner)) buckets.set(owner, []);
      buckets.get(owner).push({ layer, p, scale, level: mature ? 2 : layer === "brush" ? 0 : 1 });
    }
    for (const layer of ["forests", "brush", "minerals", "rocks", "wildlife"]) {
      for (const p of layers[layer] || []) {
        collect(layer, p);
        for (const [x, y] of p?.points || []) collect(layer, { ...p, x, y });
      }
    }
    if (!buckets.size) return;
    const shapes = { box: new T.BoxGeometry(), ball: new T.DodecahedronGeometry(),
      cone: new T.CylinderGeometry(0, 1, 1, 7), gem: new T.OctahedronGeometry() };
    const material = new T.MeshStandardMaterial({ flatShading: true });
    const base = new T.Object3D();
    const part = new T.Object3D();
    for (const [chunk, items] of buckets) {
      const batches = new Map();
      for (const { layer, p, scale, level } of items) {
        const id = p.biome_id || H.regionAt(manager.regions, p.x, p.y)?.id || "temperate_valley";
        const seed = H.hash(p.id || [p.x, p.y]);
        base.position.copy(place(p));
        base.rotation.y = seed * 6.28;
        base.scale.setScalar(scale);
        base.updateMatrix();
        decorate((shape, color, x, y, z, w, h, d, tilt = 0, yaw = 0) => {
          const live = layer === "forests" && !p.cleared;
          const shrub = layer === "brush" || (layer === "wildlife" && p.kind !== "fauna");
          const kind = live ? (shape === "bark" ? "trunk" : "canopy") : shrub ? "shrub" : "";
          const key = level + shape + kind;
          if (!batches.has(key)) batches.set(key, { shape, level, kind, parts: [] });
          part.position.set(x, y, z);
          part.rotation.set(0, yaw, tilt, "YXZ");
          part.scale.set(w, h, d);
          part.updateMatrix();
          batches.get(key).parts.push([part.matrix.clone().premultiply(base.matrix),
            new T.Color(color).multiplyScalar(.85 + seed * .3), base.position.y]);
        }, layer, p, id, seed);
      }
      for (const { shape, level, kind, parts } of batches.values()) {
        const plant = !shapes[shape];
        const geometry = plant ? H.plantGeometry(shape) : kind ? shapes[shape].clone() : shapes[shape];
        const finish = plant ? H.plantMaterial(shape) : kind ? material.clone() : material;
        const mesh = new T.InstancedMesh(geometry, finish, parts.length);
        if (kind) H.windBatch(mesh, kind, Float32Array.from(parts, part => part[2]));
        mesh.userData.maxLevel = shape === "grass" ? 0 : level;
        mesh.castShadow = shape !== "grass";
        mesh.receiveShadow = true;
        parts.forEach(([matrix, color], i) => {
          mesh.setMatrixAt(i, matrix);
          mesh.setColorAt(i, color);
        });
        chunk.flora.add(mesh);
      }
    }
  };
})(window.AgentpiaViewer.hd2d);
