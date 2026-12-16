"use strict";

(function (H) {
  const T = H.THREE;
  const P = H.palette;

  function nearestSegmentPoint(px, py, pts, closed) {
    let best = null;
    const count = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < count; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[(i + 1) % pts.length];
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      const t = lenSq > 0 ? T.MathUtils.clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1) : 0;
      const qx = ax + dx * t;
      const qy = ay + dy * t;
      const dist = (px - qx) ** 2 + (py - qy) ** 2;
      if (!best || dist < best.dist) best = { x: qx, y: qy, dist };
    }
    if (best) best.dist = Math.sqrt(best.dist);
    return best;
  }

  H.smoothBasin = points => {
    const knots = points.map(([x, y]) => new T.Vector3(x, 0, y));
    if (knots[0].equals(knots.at(-1))) knots.pop();
    const box = new T.Box3().setFromPoints(knots);
    return new T.CatmullRomCurve3(knots, true).getPoints(knots.length * 4)
      .slice(0, -1).map(v => v.clamp(box.min, box.max)).map(v => [v.x, v.z]);
  };

  H.shoreDistance = (f, x, y) => nearestSegmentPoint(x, y, f.points, true).dist;

  function extendWaterEnd(river, start, polygons, rivers) {
    const pts = river.points;
    const [x, y] = start ? pts[0] : pts.at(-1);
    let join;
    let target;
    let distance = Infinity;
    for (const f of [...polygons, ...rivers]) {
      if (f === river || (join?.polygon && !f.polygon)) continue;
      if (f.startJoin === river || f.endJoin === river) continue;
      const hit = nearestSegmentPoint(x, y, f.points, f.polygon);
      const inside = f.polygon && H.insidePolygon(f.points, x, y);
      const d = inside ? 0 : hit.dist;
      if (d > (f.polygon ? 75 : 45) || d >= distance) continue;
      join = f;
      distance = d;
      target = [hit.x, hit.y];
    }
    if (!join) return;
    river[start ? "startJoin" : "endJoin"] = join;
    if (distance > .1) start ? pts.unshift(target) : pts.push(target);
    if (!join.polygon) return;
    // Continue along the incoming tangent so the entire cross-section submerges.
    const [a, b] = start ? pts[1] : pts.at(-2);
    const [u, v] = start ? pts[0] : pts.at(-1);
    const scale = river.width / (Math.hypot(u - a, v - b) || 1);
    const beyond = [u + (u - a) * scale, v + (v - b) * scale];
    if (H.insidePolygon(join.points, ...beyond)) start ? pts.unshift(beyond) : pts.push(beyond);
    (join.mouths ??= []).push(river);
  }

  H.paths = ctx => {
    const layers = ctx.spSnap.layers || {};
    const raw = [];
    for (const water of [true, false]) {
      for (const source of layers[water ? "water" : "roads"] || []) {
        const polygon = water && H.path(source?.polygon) && source.polygon.length >= 3;
        const points = polygon ? source.polygon : source?.points;
        if (!H.path(points)) continue;
        const scale = water && source.kind !== "canal"
          ? T.MathUtils.clamp(ctx.environment?.water_level ?? 1, .75, 1.55) : 1;
        const width = Math.max(2, (source.width || (water ? 16 : 10)) * scale);
        raw.push({ source, water, polygon, points: polygon ? H.smoothBasin(points) : points.map(p => [p[0], p[1]]), width });
      }
    }
    const polygons = raw.filter(f => f.water && f.polygon);
    const rivers = raw.filter(f => f.water && !f.polygon);
    for (const r of rivers) {
      extendWaterEnd(r, true, polygons, rivers);
      extendWaterEnd(r, false, polygons, rivers);
    }
    for (const f of rivers) {
      f.headwater = !f.startJoin && f.source.kind !== "canal";
      if (f.headwater) {
        f.pool = H.springPool(f);
        raw.push(f.pool);
      }
    }
    const roads = raw.filter(f => !f.water);
    for (const rd of roads) {
      for (const isStart of [true, false]) {
        const [px, py] = isStart ? rd.points[0] : rd.points[rd.points.length - 1];
        let best = null;
        for (const other of roads) {
          if (other === rd) continue;
          const hit = nearestSegmentPoint(px, py, other.points, false);
          if (hit && hit.dist > 1 && hit.dist <= 32 && (!best || hit.dist < best.dist)) best = hit;
        }
        if (best) rd.points = isStart ? [[best.x, best.y], ...rd.points] : [...rd.points, [best.x, best.y]];
      }
    }
    for (const f of raw) {
      if (f.polygon) continue;
      const curve = new T.CatmullRomCurve3(f.points.map(([x, y]) => new T.Vector3(x, 0, y)));
      const count = Math.min(2048, Math.max(f.points.length, Math.ceil(curve.getLength() / (f.water ? 1.8 : 4))));
      f.points = curve.getSpacedPoints(count).map(v => [v.x, v.z]);
    }
    return raw;
  };

  function surface(parent, material, vertices, uv, indices, outside) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    if (material.isShaderMaterial) geometry.setAttribute("outside", new T.Float32BufferAttribute(outside ?? uv.length / 2, 1));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    H.mesh(parent, geometry, material).castShadow = false;
  }

  function junction(f, x, y) {
    let dist = 30;
    let basin;
    for (const join of [f.pool || f.startJoin, f.endJoin]) {
      if (!join) continue;
      const hit = nearestSegmentPoint(x, y, join.points, join.polygon);
      const d = join.polygon ? (H.insidePolygon(join.points, x, y) ? -hit.dist : hit.dist)
        : hit.dist - join.width * .32;
      if (d >= dist) continue;
      dist = d;
      basin = join;
    }
    return { dist, basin, fade: Math.max(0, dist / 30) };
  }

  function ribbon(parent, bounds, f, sample, material) {
    const vertices = [];
    const uv = [];
    const outside = [];
    const indices = [];
    const last = f.points.length - 1;
    f.points.forEach(([x, y], i) => {
      const [a, b] = f.points[Math.max(0, i - 1)];
      const [c, d] = f.points[Math.min(last, i + 1)];
      const normal = new T.Vector2(b - d, c - a).normalize();
      const floor = sample(x, y);
      const w = !f.water && (!i || i === last) ? f.width * .45 : f.width;
      for (const side of [-1, 0, 1]) {
        const u = x + normal.x * w * side / 2;
        const v = y + normal.y * w * side / 2;
        const { dist, basin, fade } = junction(f, u, v);
        const localGround = sample(u, v);
        const midGround = f.water ? Math.max(localGround, sample((x + u) * .5, (y + v) * .5)) : localGround;
        let h = f.water ? Math.max(floor + (side ? .9 : 1.5), midGround + .8) : Math.max(floor, localGround) + .65;
        if (basin?.polygon) {
          const t = T.MathUtils.smoothstep(dist, 0, 22);
          h = dist < 0 ? basin.level + 1.08 : Math.max(T.MathUtils.lerp(basin.level + 1.08, h, t), midGround + .65);
        }
        vertices.push(...H.toWorld(u, v, h, bounds).toArray());
        uv.push(side, fade);
        outside.push(dist);
        const k = i * 3 + side + 1;
        if (i && side < 1) indices.push(k - 3, k - 2, k, k, k - 2, k + 1);
      }
    });
    surface(parent, material, vertices, uv, indices, outside);
  }

  function lake(parent, bounds, f, time, sample) {
    const contour = f.points.map(([x, y]) => new T.Vector2(x, y));
    const vertices = [];
    const uv = [];
    const indices = [];
    const ids = new Map();
    const band = f.spring ? f.width : 32;
    function vertex(p) {
      const key = p.x + "," + p.y;
      if (ids.has(key)) return ids.get(key);
      const { x, y } = p;
      const depth = H.shoreDistance(f, x, y);
      let edge = Math.max(0, 1 - depth / band);
      let mouth = 0;
      for (const river of f.mouths || []) {
        const d = nearestSegmentPoint(x, y, river.points, false).dist;
        const m = 1 - T.MathUtils.smoothstep(d / river.width, .3, .68);
        mouth = Math.max(mouth, m);
        edge *= 1 - m;
      }
      ids.set(key, vertices.length / 3);
      vertices.push(...H.toWorld(x, y, f.level + 1, bounds).toArray());
      uv.push(edge, Math.max(mouth * 1.05, Math.max(0, f.level - sample(x, y)) / 10));
      return ids.get(key);
    }
    // Bisect shared long edges identically, including across concave ear triangles.
    function split(a, b, c) {
      const ab = a.distanceToSquared(b);
      const bc = b.distanceToSquared(c);
      const ca = c.distanceToSquared(a);
      if (Math.max(ab, bc, ca) <= (f.spring ? 9 : f.source.kind === "sea" ? 900 : 196)) {
        indices.push(vertex(a), vertex(b), vertex(c));
        return;
      }
      if (bc > ab && bc >= ca) return split(b, c, a);
      if (ca > ab && ca > bc) return split(c, a, b);
      const mid = a.clone().lerp(b, .5);
      split(a, mid, c);
      split(mid, b, c);
    }
    for (const tri of T.ShapeUtils.triangulateShape(contour, [])) split(...tri.map(i => contour[i]));
    surface(parent, H.waterMaterial(f.source, time, true), vertices, uv, indices);
  }

  function bridge(parent, bounds, sample, source) {
    if (!H.path(source?.points)) return;
    const width = source.width || 12;
    const timber = ["wood", "timber"].includes(source.surface);
    const closed = source.passable === false || source.durability <= 0;
    const color = closed ? 0xb04534 : timber ? 0xb87844 : P.stone;
    const level = Math.max(...source.points.map(([x, y]) => sample(x, y))) + 4;
    source.points.slice(1).forEach(([u, v], i) => {
      const [x, y] = source.points[i];
      const length = Math.hypot(u - x, v - y);
      const span = new T.Group();
      parent.add(span);
      span.position.copy(H.toWorld((x + u) / 2, (y + v) / 2, level, bounds));
      span.rotation.y = Math.atan2(y - v, u - x);
      H.box(span, color, length, 3, width, 0, 0, 0);
      for (const side of [-1, 1]) {
        const z = side * width * .47;
        H.box(span, timber ? P.wood : P.slate, length, 2, 2, 0, 6, z);
        for (const end of [-1, 1]) H.box(span, color, 3, 27, 3, end * length * .43, -6.5, z);
      }
    });
  }

  H.buildPaths = (parent, ctx, bounds, features, sample, time) => {
    for (const f of features) {
      if (f.polygon) {
        lake(parent, bounds, f, time, sample);
        if (f.source.source_kind === "fault_artesian_spring" || f.source.id === "water:oasis_pool") {
          H.oasisFault(parent, bounds, f, time);
        }
        continue;
      }
      const closed = f.source.passable === false || f.source.durability <= 0;
      const color = closed ? 0xaa4935 : f.source.surface === "stone" ? P.stone : 0xd5aa71;
      const material = f.water ? H.waterMaterial(f.source, time) :
        new T.MeshStandardMaterial({ color, side: T.DoubleSide });
      ribbon(parent, bounds, f, sample, material);
      if (f.headwater) H.springRocks(parent, bounds, f, sample, time);
    }
    for (const br of ctx.spSnap.layers?.bridges || []) bridge(parent, bounds, sample, br);
  };
})(window.AgentpiaViewer.hd2d);
