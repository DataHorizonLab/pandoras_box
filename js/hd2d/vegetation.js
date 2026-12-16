"use strict";

(function (H) {
  const T = H.THREE;

  function scatter(group, items, geometry, base, place, scale, lift, variation, kind, texture) {
    if (!items.length) {
      geometry.dispose();
      return;
    }
    const material = texture ? H.plantMaterial(texture) : new T.MeshStandardMaterial({ flatShading: true });
    const batch = new T.InstancedMesh(geometry, material, items.length);
    const transform = new T.Object3D();
    const roots = new Float32Array(items.length);
    items.forEach((item, i) => {
      const seed = H.hash(item.id || [item.x, item.y]);
      const size = T.MathUtils.clamp(item.scale ?? 1, .2, 4);
      transform.position.copy(place(item));
      roots[i] = transform.position.y;
      transform.position.y += lift * size;
      transform.rotation.y = seed * 6.28;
      transform.scale.set(...scale).multiplyScalar(size);
      transform.updateMatrix();
      batch.setMatrixAt(i, transform.matrix);
      batch.setColorAt(i, new T.Color(item.grassColor ?? base).multiplyScalar(1 + variation * (seed - .5)));
    });
    if (kind) H.windBatch(batch, kind, roots);
    batch.userData.maxLevel = kind === "grass" ? 0 : 1;
    batch.castShadow = kind !== "grass";
    batch.receiveShadow = true;
    group.add(batch);
  }

  function clearance(ctx, bounds, features) {
    const sites = [...ctx.locs, ...(ctx.humanProjects || []).filter(H.activeSite)]
      .filter(p => H.positioned(p) && p.active !== false);
    // Index the sampled road and river curves once for all planting queries.
    const bins = new Map();
    const cell = n => Math.floor(n / 128);
    for (const { points, polygon, width } of features) {
      for (let i = polygon ? 0 : 1; i < points.length; i++) {
        const [x, y] = points.at(i - 1);
        const dx = points[i][0] - x;
        const dy = points[i][1] - y;
        const pad = polygon ? 2.5 : (width ?? 0) / 2;
        const edge = { x, y, dx, dy, length2: dx * dx + dy * dy || 1, pad };
        for (let a = cell(Math.min(x, x + dx) - pad); a <= cell(Math.max(x, x + dx) + pad); a++) {
          for (let b = cell(Math.min(y, y + dy) - pad); b <= cell(Math.max(y, y + dy) + pad); b++) {
            const key = a + "," + b;
            if (!bins.has(key)) bins.set(key, []);
            bins.get(key).push(edge);
          }
        }
      }
    }
    return ({ x, y }, r) => {
      if (x < bounds.minX + r || x > bounds.maxX - r || y < bounds.minY + r || y > bounds.maxY - r) return false;
      if (sites.some(p => Math.abs(p.x - x) <= (p.width || 90) / 2 + 16 + r &&
        Math.abs(p.y - y) <= (p.height || 60) / 2 + 16 + r)) return false;
      if (features.some(f => f.polygon && H.insidePolygon(f.points, x, y))) return false;
      for (let i = cell(x - r); i <= cell(x + r); i++) {
        for (let j = cell(y - r); j <= cell(y + r); j++) {
          for (const e of bins.get(i + "," + j) || []) {
            const a = x - e.x;
            const b = y - e.y;
            const t = T.MathUtils.clamp((a * e.dx + b * e.dy) / e.length2, 0, 1);
            if ((a - t * e.dx) ** 2 + (b - t * e.dy) ** 2 <= (r + e.pad) ** 2) return false;
          }
        }
      }
      return true;
    };
  }

  H.clearance = clearance;
  H.wildGrass = (clear, bounds, features, place, group, manager) => {
    const colors = { temperate_valley: 0x71a938, rainforest_basin: 0x138354,
      alpine_snow: 0xb4daca, arid_crags: 0xd69f45, scorched_oasis: 0x96af47 };
    const water = features.filter(f => f.water);
    const batches = new Map();
    const unbounded = { minX: -Infinity, minY: -Infinity, maxX: Infinity, maxY: Infinity };
    const dry = clearance({ locs: [] }, unbounded, water);
    for (let x = bounds.minX; x < bounds.maxX; x += 86) {
      for (let y = bounds.minY; y < bounds.maxY; y += 86) {
        const seed = H.hash([x, y, "patch"]);
        const cx = x + 86 * seed;
        const cy = y + 86 * H.hash([y, x, "offset"]);
        for (let i = 0; i < 3 + seed * 6; i++) {
          const angle = H.hash([seed, i]) * 6.28;
          const p = { x: cx + i * 3 * Math.cos(angle), y: cy + i * 3 * Math.sin(angle) };
          const id = H.regionAt(manager?.regions || [], p.x, p.y)?.id || "temperate_valley";
          if (id === "scorched_oasis" && dry(p, 85)) continue;
          if (!clear(p, 11)) continue;
          const dy = Math.abs(place({ x: p.x + 14, y: p.y }).y - place({ x: p.x - 14, y: p.y }).y) +
            Math.abs(place({ x: p.x, y: p.y + 14 }).y - place({ x: p.x, y: p.y - 14 }).y);
          if (dy > 14) continue;
          const owner = manager ? manager.owner(p).flora : group;
          if (!batches.has(owner)) batches.set(owner, []);
          batches.get(owner).push({ ...p, grassColor: colors[id], scale: .72 + angle * .07 });
        }
      }
    }
    for (const [owner, items] of batches) {
      scatter(owner, items, H.plantGeometry("grass"), colors.temperate_valley, place, [12, 10, 12], 0, .42, "grass", "grass");
    }
  };

  function stumpSite(tree, clear, occupied) {
    for (let i = 0; i < 400; i++) {
      const r = 7 * Math.sqrt(i);
      const x = tree.x + Math.cos(i * 2.4) * r;
      const y = tree.y + Math.sin(i * 2.4) * r;
      if (clear({ x, y }, 6) && !occupied.some(p => Math.hypot(x - p.x, y - p.y) < 13)) {
        return { x, y, id: tree.id || [tree.x, tree.y], scale: 1 };
      }
    }
  }

  H.grow = (group, ctx, bounds, features, place) => {
    const layers = ctx.spSnap.layers || {};
    const clear = clearance(ctx, bounds, features);
    H.wildGrass(clear, bounds, features, place, group);
    const trees = [];
    const stumps = [];
    for (const tree of layers.forests || []) {
      if (H.positioned(tree) && tree.cleared) {
        const site = stumpSite(tree, clear, stumps);
        if (site) stumps.push(site);
      } else if (H.positioned(tree) && clear(tree, 38)) trees.push(tree);
      for (const p of tree?.points || []) {
        const point = { species: tree.species, biome_id: tree.biome_id, x: p?.[0], y: p?.[1] };
        if (H.positioned(point) && clear(point, 38)) trees.push(point);
      }
    }
    const groups = new Map();
    for (const tree of trees) {
      const type = H.treeType(tree.biome_id, tree.species, H.hash([tree.x, tree.y]));
      if (!groups.has(type)) groups.set(type, []);
      groups.get(type).push({ ...tree, scale: T.MathUtils.clamp(tree.scale ?? 1, .81, 1.18) });
    }
    for (const [type, items] of groups) {
      H.treeParts(type, (texture, color, x, y, z, w, h, d) => {
        const kind = texture === "bark" ? "trunk" : "canopy";
        scatter(group, items, H.plantGeometry(texture), color, place, [w, h, d], y, .24, kind, texture);
      });
    }
    const trunk = new T.CylinderGeometry(.8, 1, 1, 8);
    const brush = (layers.brush || []).filter(p => H.positioned(p) && !p.cleared && clear(p, 9 * T.MathUtils.clamp(p.scale ?? 1, .2, 4)));
    scatter(group, brush, H.plantGeometry("grass"), 0x8db960, place, [18, 12, 18], 0, .5, "shrub", "grass");
    const tufts = [];
    const rocks = [];
    for (const p of [...trees, ...brush]) {
      const seed = p.id || [p.x, p.y];
      for (let i = 0; i < 4; i++) {
        const angle = H.hash([i, seed]) * 6.28;
        const radius = 10 + i * 5;
        const x = p.x + Math.cos(angle) * radius;
        const y = p.y + Math.sin(angle) * radius;
        const point = { x, y, scale: .6 + H.hash([x, y]) * .7 };
        if (!clear(point, (i === 1 ? 6 : 4) * point.scale)) continue;
        if (i === 1) rocks.push(point);
        else tufts.push(point);
      }
    }
    scatter(group, stumps, trunk.clone(), H.palette.wood, place, [4, 7, 4], 3, .3);
    scatter(group, stumps, trunk.clone(), 0xd59e62, place, [3, 1, 3], 6.5, .2);
    const ore = (layers.minerals || []).filter(p => H.positioned(p) && clear(p, 18 * T.MathUtils.clamp(p.scale ?? 1, .2, 4)));
    const piles = [];
    for (const stump of stumps) {
      if (H.hash(stump.id) >= .5) continue;
      for (const [dx, dy] of [[0, 17], [0, -17], [22, 0], [-22, 0], [18, 18], [-18, 18], [18, -18], [-18, -18]]) {
        const point = { x: stump.x + dx, y: stump.y + dy };
        if (!clear(point, 14) || [...trees, ...stumps, ...brush, ...rocks, ...ore, ...piles].some(p =>
          p !== stump && Math.hypot(p.x - point.x, p.y - point.y) < 22)) continue;
        const pile = H.felledPile(point, place);
        if (!pile) continue;
        group.add(pile);
        piles.push(point);
        break;
      }
    }
    scatter(group, rocks, new T.DodecahedronGeometry(), 0x938d79, place, [6, 5, 5], 2, .5);
    scatter(group, tufts, H.plantGeometry("grass"), 0xb6d76b, place, [9, 7, 9], 0, .4, "grass", "grass");
    scatter(group, ore, new T.DodecahedronGeometry(), 0x847d78, place, [18, 16, 14], 6, .6);
    scatter(group, ore, new T.OctahedronGeometry(), 0xe2ae67, place, [8, 13, 8], 14, .4);
  };
})(window.AgentpiaViewer.hd2d);
