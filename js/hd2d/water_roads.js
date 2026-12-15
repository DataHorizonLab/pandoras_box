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
      const dist = Math.hypot(px - qx, py - qy);
      if (!best || dist < best.dist) best = { x: qx, y: qy, dist };
    }
    return best;
  }

  function polyCenter(pts) {
    let cx = 0;
    let cy = 0;
    for (const [x, y] of pts) { cx += x; cy += y; }
    return [cx / pts.length, cy / pts.length];
  }

  function extendWaterEnd(river, isStart, polygons, rivers) {
    const pts = river.points;
    const [px, py] = isStart ? pts[0] : pts[pts.length - 1];
    let bestPoly = null;
    for (const poly of polygons) {
      const inside = H.insidePolygon(poly.points, px, py);
      const hit = nearestSegmentPoint(px, py, poly.points, true);
      const dist = inside ? 0 : (hit ? hit.dist : Infinity);
      if (dist <= 75 && (!bestPoly || dist < bestPoly.dist)) bestPoly = { poly, hit, dist, inside };
    }
    if (bestPoly) {
      const [cx, cy] = polyCenter(bestPoly.poly.points);
      const tx = bestPoly.inside ? px : bestPoly.hit.x;
      const ty = bestPoly.inside ? py : bestPoly.hit.y;
      const vx = cx - tx;
      const vy = cy - ty;
      const vLen = Math.hypot(vx, vy) || 1;
      const push = bestPoly.inside ? 10 : 26;
      const ix = tx + (vx / vLen) * push;
      const iy = ty + (vy / vLen) * push;
      if (isStart) {
        river.points = [[ix, iy], [tx, ty], ...pts];
        river.startJoin = bestPoly.poly;
      } else {
        river.points = [...pts, [tx, ty], [ix, iy]];
        river.endJoin = bestPoly.poly;
      }
      return;
    }
    let bestRiver = null;
    for (const other of rivers) {
      if (other === river) continue;
      const hit = nearestSegmentPoint(px, py, other.points, false);
      if (hit && hit.dist <= 45 && (!bestRiver || hit.dist < bestRiver.dist)) bestRiver = hit;
    }
    if (bestRiver && bestRiver.dist > 1) {
      if (isStart) river.points = [[bestRiver.x, bestRiver.y], ...pts];
      else river.points = [...pts, [bestRiver.x, bestRiver.y]];
    }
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
        raw.push({ source, water, polygon, points: points.map(p => [p[0], p[1]]), width });
      }
    }
    const polygons = raw.filter(f => f.water && f.polygon);
    const rivers = raw.filter(f => f.water && !f.polygon);
    for (const r of rivers) {
      extendWaterEnd(r, true, polygons, rivers);
      extendWaterEnd(r, false, polygons, rivers);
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
      const count = Math.min(2048, Math.max(f.points.length, Math.ceil(curve.getLength() / 4)));
      f.points = curve.getSpacedPoints(count).map(v => [v.x, v.z]);
    }
    return raw;
  };

  function surface(parent, material, vertices, uv, indices) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    H.mesh(parent, geometry, material).castShadow = false;
  }

  function ribbon(parent, bounds, points, widthFn, heightFn, material) {
    const vertices = [];
    const uv = [];
    const indices = [];
    const last = Math.max(1, points.length - 1);
    points.forEach(([x, y], i) => {
      const [a, b] = points[Math.max(0, i - 1)];
      const [c, d] = points[Math.min(last, i + 1)];
      const normal = new T.Vector2(b - d, c - a).normalize();
      const w = widthFn(i, last);
      const cH = heightFn(x, y, i, last);
      for (const side of [-1, 0, 1]) {
        const u = x + normal.x * w * side / 2;
        const v = y + normal.y * w * side / 2;
        const sH = side === 0 ? cH : Math.max(cH, heightFn(u, v, i, last));
        vertices.push(...H.toWorld(u, v, sH, bounds).toArray());
        uv.push(side, i);
        const k = i * 3 + side + 1;
        if (i && side < 1) indices.push(k - 3, k - 2, k, k, k - 2, k + 1);
      }
    });
    surface(parent, material, vertices, uv, indices);
  }

  function lake(parent, bounds, f, time) {
    const contour = f.points.map(([x, y]) => new T.Vector2(x, y));
    const triangles = T.ShapeUtils.triangulateShape(contour, []);
    const vertices = contour.flatMap(v => H.toWorld(v.x, v.y, f.level + 1, bounds).toArray());
    surface(parent, H.waterMaterial(f.source, time), vertices, Array(contour.length * 2).fill(0), triangles.flat());
    ribbon(parent, bounds, [...f.points, f.points[0]], () => 5, () => f.level + 1.15, H.waterMaterial(f.source, time, true));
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
        lake(parent, bounds, f, time);
        continue;
      }
      const closed = f.source.passable === false || f.source.durability <= 0;
      const color = closed ? 0xaa4935 : f.source.surface === "stone" ? P.stone : 0xd5aa71;
      const material = f.water ? H.waterMaterial(f.source, time) :
        new T.MeshStandardMaterial({ color, side: T.DoubleSide });
      const blendSteps = Math.min(18, Math.floor(f.points.length * .35));
      const widthFn = (i, last) => {
        let scale = 1;
        if (f.water && f.startJoin && i < blendSteps) scale = 1 + .4 * (1 - i / Math.max(1, blendSteps));
        else if (f.water && f.endJoin && last - i < blendSteps) scale = 1 + .4 * (1 - (last - i) / Math.max(1, blendSteps));
        else if (i === 0 || i === last) scale = .45;
        return f.width * scale;
      };
      const heightFn = (x, y, i, last) => {
        const baseH = sample(x, y);
        let h = baseH + (f.water ? (baseH > 12 ? 2.4 : 1.35) : .65);
        if (f.water && f.startJoin && Number.isFinite(f.startJoin.level) && i < blendSteps) {
          const t = T.MathUtils.smoothstep(i, 0, blendSteps);
          h = T.MathUtils.lerp(f.startJoin.level + 1.08, Math.max(h, f.startJoin.level + 1.05), t);
        }
        if (f.water && f.endJoin && Number.isFinite(f.endJoin.level) && last - i < blendSteps) {
          const t = T.MathUtils.smoothstep(last - i, 0, blendSteps);
          h = T.MathUtils.lerp(f.endJoin.level + 1.08, Math.max(h, f.endJoin.level + 1.05), t);
        }
        return h;
      };
      ribbon(parent, bounds, f.points, widthFn, heightFn, material);
    }
    for (const br of ctx.spSnap.layers?.bridges || []) bridge(parent, bounds, sample, br);
  };
})(window.AgentpiaViewer.hd2d);
