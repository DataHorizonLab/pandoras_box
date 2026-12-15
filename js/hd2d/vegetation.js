"use strict";

(function (H) {
  const T = H.THREE;

  function scatter(group, items, geometry, base, place, scale, lift, variation) {
    if (!items.length) {
      geometry.dispose();
      return;
    }
    const material = new T.MeshStandardMaterial({ flatShading: true });
    const batch = new T.InstancedMesh(geometry, material, items.length);
    const transform = new T.Object3D();
    items.forEach((item, i) => {
      const seed = H.hash(item.id || [item.x, item.y]);
      const size = T.MathUtils.clamp(item.scale ?? 1, .2, 4);
      transform.position.copy(place(item));
      transform.position.y += lift * size;
      transform.rotation.y = seed * 6.28;
      transform.scale.set(...scale).multiplyScalar(size);
      transform.updateMatrix();
      batch.setMatrixAt(i, transform.matrix);
      batch.setColorAt(i, new T.Color(base).multiplyScalar(1 + variation * (seed - .5)));
    });
    batch.castShadow = true;
    batch.receiveShadow = true;
    group.add(batch);
  }

  function clearance(ctx, bounds, features) {
    const sites = [...ctx.locs, ...(ctx.humanProjects || []).filter(H.activeSite)]
      .filter(p => H.positioned(p) && p.active !== false);
    const edges = [];
    for (const { points, polygon, width } of features) {
      for (let i = polygon ? 0 : 1; i < points.length; i++) {
        const [x, y] = points.at(i - 1);
        const dx = points[i][0] - x;
        const dy = points[i][1] - y;
        edges.push({ x, y, dx, dy, length2: dx * dx + dy * dy || 1, pad: polygon ? 2.5 : width / 2 });
      }
    }
    return ({ x, y }, r) => {
      if (x < bounds.minX + r || x > bounds.maxX - r || y < bounds.minY + r || y > bounds.maxY - r) return false;
      if (sites.some(p => Math.abs(p.x - x) <= (p.width || 90) / 2 + 16 + r &&
        Math.abs(p.y - y) <= (p.height || 60) / 2 + 16 + r)) return false;
      if (features.some(f => f.polygon && H.insidePolygon(f.points, x, y))) return false;
      for (const e of edges) {
        const a = x - e.x;
        const b = y - e.y;
        const t = T.MathUtils.clamp((a * e.dx + b * e.dy) / e.length2, 0, 1);
        if ((a - t * e.dx) ** 2 + (b - t * e.dy) ** 2 <= (r + e.pad) ** 2) return false;
      }
      return true;
    };
  }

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
    const trees = [];
    const stumps = [];
    for (const tree of layers.forests || []) {
      if (H.positioned(tree) && tree.cleared) {
        const site = stumpSite(tree, clear, stumps);
        if (site) stumps.push(site);
      } else if (H.positioned(tree) && clear(tree, 38)) trees.push(tree);
      for (const p of tree?.points || []) {
        if (Number.isFinite(p?.[0]) && Number.isFinite(p[1]) && clear({ x: p[0], y: p[1] }, 38)) trees.push({ x: p[0], y: p[1] });
      }
    }
    const broad = [];
    const pines = [];
    const mature = trees.map(tree => {
      const scale = T.MathUtils.clamp(tree.scale ?? 1, .81, 1.18);
      const item = { ...tree, scale };
      const pine = tree.species ? /pine|fir|cedar/.test(tree.species) : H.hash([tree.x, tree.y]) < .6;
      (pine ? pines : broad).push(item);
      return item;
    });
    const trunk = new T.CylinderGeometry(.8, 1, 1, 6);
    scatter(group, mature, trunk, H.palette.wood, place, [4, 44, 4], 20, .4);
    for (const side of [-1, 1]) {
      const bark = trunk.clone().translate(2.8 * side, 0, 1);
      scatter(group, mature, bark, 0x51322c, place, [1.1, 32, 1], 15, .4);
    }
    scatter(group, mature, trunk.clone(), 0x573728, place, [6, 9, 6], 4, .3);
    const cone = new T.ConeGeometry(1, 1, 8);
    scatter(group, pines, cone.clone(), 0x164b40, place, [25, 41, 23], 36, .55);
    scatter(group, pines, cone.clone().translate(.13, 0, 0), 0x287251, place, [21, 39, 19], 48, .55);
    scatter(group, pines, cone.translate(-.09, 0, 0), 0x619648, place, [15, 34, 14], 63, .55);
    const crown = new T.DodecahedronGeometry();
    scatter(group, broad, crown.clone(), 0x326343, place, [28, 24, 26], 42, .4);
    scatter(group, broad, crown.clone().translate(.65, 0, 0), 0x659637, place, [19, 18, 22], 53, .4);
    scatter(group, broad, crown.translate(-.31, 0, 0), 0x91b942, place, [22, 21, 21], 59, .4);
    const brush = (layers.brush || []).filter(p => H.positioned(p) && !p.cleared && clear(p, 9 * T.MathUtils.clamp(p.scale ?? 1, .2, 4)));
    scatter(group, brush, new T.IcosahedronGeometry(), H.palette.moss, place, [8, 6, 9], 3, .5);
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
    for (const side of [-1, 1]) {
      const blade = new T.ConeGeometry(1, 1, 4).rotateZ(side * .21).translate(-side * .55, 0, 0);
      scatter(group, tufts, blade, side > 0 ? 0x96ba48 : 0x598236, place, [2, 6, 2], 3, .5);
    }
    scatter(group, tufts.filter((_, i) => i % 3), new T.BoxGeometry(), 0xffdb88, place, [2, 2, 2], 5, .4);
    scatter(group, ore, new T.DodecahedronGeometry(), 0x847d78, place, [18, 16, 14], 6, .6);
    scatter(group, ore, new T.OctahedronGeometry(), 0xe2ae67, place, [8, 13, 8], 14, .4);
  };
})(window.AgentpiaViewer.hd2d);
