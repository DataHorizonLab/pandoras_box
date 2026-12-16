"use strict";

(function (H) {
  const T = H.THREE;
  const P = H.palette;
  const clamp = T.MathUtils.clamp;

  H.insidePolygon = (polygon, x, y) => {
    let odd = false;
    let [ax, ay] = polygon.at(-1);
    for (const [bx, by] of polygon) {
      if ((ay > y) !== (by > y) && x < ax + (y - ay) * (bx - ax) / (by - ay)) odd = !odd;
      ax = bx;
      ay = by;
    }
    return odd;
  };

  function coverage(zone, x, y) {
    if (zone.polygon) {
      if (!H.insidePolygon(zone.polygon, x, y)) return 0;
      if (!["mountain", "highland"].includes(zone.zone_type)) return 1;
      return T.MathUtils.smoothstep(H.shoreDistance({ points: zone.polygon }, x, y), 0, 230);
    }
    if (!H.positioned(zone)) return 0;
    if (zone.radius > 0) {
      return 1 - T.MathUtils.smoothstep(Math.hypot(x - zone.x, y - zone.y) / zone.radius, 0, 1);
    }
    if (!(zone.width > 0 && zone.height > 0)) return 0;
    const u = (x - zone.x) / zone.width;
    const v = (y - zone.y) / zone.height;
    if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
    if (zone.zone_type !== "mountain") return 1;
    const cornerNw = zone.x <= 12 && zone.y <= 12;
    if (cornerNw) {
      const fallX = 1 - T.MathUtils.smoothstep(u, .18, 1);
      const fallY = 1 - T.MathUtils.smoothstep(v, .18, 1);
      const crest = Math.exp(-(((u - .26) ** 2 + (v - .28) ** 2) / .14));
      return clamp(fallX * fallY * .85 + crest * .35 * (1 - u * .4) * (1 - v * .4), 0, 1);
    }
    return Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
  }

  function relief(zones, x, y, color) {
    let height = 0;
    color.setHex(P.grass);
    for (const zone of zones) {
      const weight = coverage(zone, x, y);
      if (!weight) continue;
      const kind = zone.zone_type || zone.kind;
      const ridge = ["mountain", "highland", "rock", "hill", "iceberg"].includes(kind);
      const ground = { sand: P.sand, coast: P.sand, forest: P.moss, lowland: 0x719647, soil: 0xb8915a, canyon: 0x7a4834, iceberg: 0xeaf6ff };
      const tint = kind === "iceberg" ? 0xeaf6ff : ridge ? P.rock : ground[kind] ?? P.grass;
      color.lerp(new T.Color(tint), clamp(weight * 1.15, 0, 1));
      const meters = Number(zone.elevation_m ?? zone.elevation_hint ?? (ridge ? 115 : 0));
      if (!Number.isFinite(meters)) continue;
      if (ridge && !zone.polygon && zone.radius > 0) {
        const cone = 1 - Math.hypot(x - zone.x, y - zone.y) / zone.radius;
        const spurs = (H.ridges(x, y) - .45) * cone * (1 - cone);
        height += clamp(meters, -70, 360) * (cone + spurs * 1.35);
      } else {
        height += clamp(meters, -70, 360) * weight * (kind === "canyon" ? .85 : ridge ? .58 : .38);
      }
    }
    const folds = Math.sin(x * .028) * Math.cos(y * .038) + .35 * Math.sin((x + y) * .07);
    return height + folds * (1 + Math.max(height, 0) * .035);
  }

  function grid(bounds, chunks) {
    const { w, h, minX, minY } = bounds;
    const step = chunks ? 20 : Math.max(w, h) / 384;
    const [nx, ny] = [w, h].map(size => Math.max(chunks ? 1 : 2, Math.ceil(size / step)));
    const [dx, dy] = chunks ? [step, step] : [w / nx, h / ny];
    const geometry = new T.PlaneGeometry(w, h, nx, ny).rotateX(-Math.PI / 2);
    const pos = geometry.attributes.position;
    const axis = (n, length, delta) => Math.min(length, n * delta);
    const index = (p, count, length, delta) => !chunks || p <= (count - 1) * delta ? p / delta
      : count - (length - p) / (length - (count - 1) * delta);
    function each(x, y, width, height, visit) {
      const i0 = Math.max(0, Math.ceil((x - minX) / dx));
      const j0 = Math.max(0, Math.ceil((y - minY) / dy));
      const endX = Math.min(nx, index(x + width - minX, nx, w, dx) + 1e-6);
      const endY = Math.min(ny, index(y + height - minY, ny, h, dy) + 1e-6);
      for (let j = j0; j <= endY; j++) {
        for (let i = i0; i <= endX; i++) visit(j * (nx + 1) + i, minX + axis(i, w, dx), minY + axis(j, h, dy));
      }
    }
    function sampleHeight(x, y) {
      const u = clamp(index(x - minX, nx, w, dx), 0, nx);
      const v = clamp(index(y - minY, ny, h, dy), 0, ny);
      const i = Math.min(nx - 1, Math.floor(u));
      const j = Math.min(ny - 1, Math.floor(v));
      const k = j * (nx + 1) + i;
      const a = u - i;
      const b = v - j;
      const right = pos.getY(k + 1);
      const below = pos.getY(k + nx + 1);
      return a + b <= 1 ? pos.getY(k) * (1 - a - b) + right * a + below * b
        : pos.getY(k + nx + 2) * (a + b - 1) + right * (1 - b) + below * (1 - a);
    }
    return { geometry, pos, nx, ny, step, each, sampleHeight };
  }

  function channels(field, features) {
    const depth = new Float32Array(field.pos.count);
    for (const { points, width, polygon } of features) {
      if (polygon) continue;
      for (let i = 1; i < points.length; i++) {
        const [x, y] = points[i - 1];
        const [u, v] = points[i];
        const dx = u - x;
        const dy = v - y;
        const pad = width * .6 + field.step * 2;
        field.each(Math.min(x, u) - pad, Math.min(y, v) - pad,
          Math.abs(dx) + pad * 2, Math.abs(dy) + pad * 2, (k, a, b) => {
            const t = clamp(((a - x) * dx + (b - y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
            const distance = Math.hypot(a - x - t * dx, b - y - t * dy);
            depth[k] = Math.max(depth[k], 1 - T.MathUtils.smoothstep(distance, width * .5, pad));
          });
      }
    }
    return depth;
  }

  function cutRiverBeds(field, features) {
    const { pos, each, sampleHeight, step } = field;
    for (const { points, width, water, polygon } of features) {
      if (!water || polygon || points.length < 2) continue;
      const heights = points.map(([x, y]) => sampleHeight(x, y));
      const pad = width * .6 + step * 1.8;
      for (let i = 1; i < points.length; i++) {
        const [x, y] = points[i - 1];
        const [u, v] = points[i];
        const dx = u - x;
        const dy = v - y;
        const lenSq = dx * dx + dy * dy || 1;
        each(Math.min(x, u) - pad, Math.min(y, v) - pad, Math.abs(dx) + pad * 2, Math.abs(dy) + pad * 2, (k, a, b) => {
          const t = clamp(((a - x) * dx + (b - y) * dy) / lenSq, 0, 1);
          const dist = Math.hypot(a - x - t * dx, b - y - t * dy);
          if (dist >= pad) return;
          const w = 1 - T.MathUtils.smoothstep(dist, width * .52, pad);
          const bed = T.MathUtils.lerp(heights[i - 1], heights[i], t) - 4.4;
          if (pos.getY(k) > bed) pos.setY(k, T.MathUtils.lerp(pos.getY(k), bed, w));
        });
      }
    }
  }

  H.buildTerrain = (group, ctx, bounds, features, chunks) => {
    const layers = ctx.spSnap.layers || {};
    const zones = (layers.terrain || []).filter(z => z && (!z.polygon || H.path(z.polygon)));
    const field = grid(bounds, chunks);
    const { geometry, pos, each, sampleHeight } = field;
    const wet = channels(field, features.filter(f => f.water));
    const road = channels(field, features.filter(f => !f.water));
    const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
    const tint = new T.Color();
    const sand = new T.Color(P.sand);
    const sea = features.find(f => f.source?.kind === "sea" && f.polygon);
    const coast = sea && Math.min(...sea.points.map(p => p[1])) - 280;
    const all = visit => each(bounds.minX, bounds.minY, bounds.w, bounds.h, visit);
    all((k, x, y) => {
      if (chunks) {
        pos.setXYZ(k, x - bounds.minX - bounds.w / 2, 0, y - bounds.minY - bounds.h / 2);
        geometry.attributes.uv.setXY(k, (x - bounds.minX) / bounds.w, 1 - (y - bounds.minY) / bounds.h);
      }
      let h = relief(zones, x, y, tint);
      if (chunks) h = H.biomeGround(chunks.regions, x, y, h, tint);
      if (chunks && sea && y > coast) {
        const inland = H.insidePolygon(sea.points, x, y) ? 0 : H.shoreDistance(sea, x, y);
        h *= T.MathUtils.smoothstep(inland, 0, 280);
      }
      const carve = wet[k] * (2.5 + Math.min(8, Math.max(0, h) * .08));
      pos.setY(k, h - carve - road[k] * .8);
      const patch = .12 * Math.sin(x * .027 + Math.cos(y * .017)) * Math.cos(y * .033);
      const noise = chunks ? (Math.imul(k, 2654435761) >>> 0) / 4294967296 : H.hash(k + ":grass");
      tint.lerp(sand, wet[k] * .85).multiplyScalar(.9 + patch + noise * .2);
      colors.setXYZ(k, tint.r, tint.g, tint.b);
    });
    cutRiverBeds(field, features);
    for (const tree of layers.forests || []) {
      if (!H.positioned(tree) || tree.cleared) continue;
      each(tree.x - 25, tree.y - 25, 50, 50, (k, x, y) => {
        const shade = 1 - .5 * T.MathUtils.smoothstep(25 - Math.hypot(x - tree.x, y - tree.y), 0, 25);
        colors.setXYZ(k, colors.getX(k) * shade, colors.getY(k) * shade, colors.getZ(k) * shade);
      });
    }
    for (const loc of [...ctx.locs, ...(ctx.humanProjects || []).filter(H.activeSite)]) {
      if (!H.positioned(loc) || loc.active === false) continue;
      const hw = (loc.width || 90) * .52 + field.step;
      const hh = (loc.height || 60) * .52 + field.step;
      const skirt = 34;
      const cH = sampleHeight(loc.x, loc.y);
      const minH = Math.min(
        sampleHeight(loc.x - hw * .7, loc.y - hh * .7),
        sampleHeight(loc.x + hw * .7, loc.y - hh * .7),
        sampleHeight(loc.x - hw * .7, loc.y + hh * .7),
        sampleHeight(loc.x + hw * .7, loc.y + hh * .7)
      );
      const base = cH * .55 + minH * .45;
      each(loc.x - hw - skirt, loc.y - hh - skirt, (hw + skirt) * 2, (hh + skirt) * 2, (k, x, y) => {
        if (wet[k] > .25) return;
        const ox = Math.max(0, Math.abs(x - loc.x) - hw);
        const oy = Math.max(0, Math.abs(y - loc.y) - hh);
        const d = Math.hypot(ox, oy);
        if (d >= skirt) return;
        const blend = 1 - T.MathUtils.smoothstep(d, 0, skirt);
        pos.setY(k, T.MathUtils.lerp(pos.getY(k), base, blend));
      });
    }
    for (const f of features.filter(f => f.polygon)) {
      if (chunks && f === sea) f.level = 0;
      else if (f.spring) f.level = sampleHeight(...f.mouths[0].points[0]) + .4;
      else f.level = Math.min(...f.points.map(([x, y]) => sampleHeight(x, y)));
      const wetland = f.source?.kind === "wetland";
      const depth = Number(f.source?.basin_depth_m ?? (f.source?.kind === "sea" ? 26 : wetland ? 3 : 18));
      f.depth = f.spring ? 3.6 : wetland ? clamp(Number.isFinite(depth) ? depth : 3, 2, 5.5) : clamp(Number.isFinite(depth) ? depth : 18, 10, 32);
      const skirt = Math.max(18, field.step * (f.source?.biome_id === "alpine_snow" && !f.spring ? 5 : 2.5));
      const box = new T.Box2().setFromPoints(f.points.map(p => new T.Vector2(...p))).expandByScalar(skirt);
      const size = box.getSize(new T.Vector2());
      each(box.min.x, box.min.y, size.x, size.y, (k, x, y) => {
        if (f.source?.kind === "sea" && pos.getY(k) > f.level + 12) return;
        const inside = H.insidePolygon(f.points, x, y);
        const d = H.shoreDistance(f, x, y);
        const slope = T.MathUtils.smoothstep(d, 0, f.spring ? f.width : f.depth * 2.6);
        const channelCut = wet[k] * 3.8;
        const bed = f.level - (inside ? Math.max(channelCut, T.MathUtils.lerp(.4, f.depth, slope)) : .4 + channelCut);
        const blend = inside ? 1 : 1 - T.MathUtils.smoothstep(d, 0, skirt);
        pos.setY(k, T.MathUtils.lerp(pos.getY(k), bed, Math.max(blend, wet[k] * .85)));
        wet[k] = Math.max(wet[k], blend);
        tint.fromBufferAttribute(colors, k).lerp(sand, blend * .65);
        colors.setXYZ(k, tint.r, tint.g, tint.b);
      });
    }
    geometry.computeVertexNormals();
    const snow = new T.Color(0xf5fbff);
    all((k, x, y) => {
      const normal = geometry.attributes.normal.getY(k);
      const ao = (.65 + .35 * normal) * (1 - .22 * wet[k]);
      tint.fromBufferAttribute(colors, k);
      if (wet[k] < .2 && (normal < .9 || pos.getY(k) > 135)) {
        const id = H.regionAt(chunks?.regions || [], x, y)?.id;
        const rock = new T.Color(id ? H.theme(id).rock : P.rock);
        tint.lerp(rock, 1 - T.MathUtils.smoothstep(normal, .56, .9));
        const snowy = !id || id === "alpine_snow" || (id !== "scorched_oasis" && id !== "arid_crags" && pos.getY(k) > 195);
        if (snowy && pos.getY(k) > 135) tint.lerp(snow, T.MathUtils.smoothstep(normal, .48, .78));
      }
      colors.setXYZ(k, tint.r * ao, tint.g * ao, tint.b * ao);
    });
    geometry.setAttribute("color", colors);
    if (chunks) {
      chunks.build(group, field);
      return sampleHeight;
    }
    const land = H.mesh(group, geometry, H.groundMaterial(bounds));
    land.castShadow = false;
    return sampleHeight;
  };
})(window.AgentpiaViewer.hd2d);
