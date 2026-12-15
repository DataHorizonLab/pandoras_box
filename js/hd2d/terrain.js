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
    if (zone.polygon) return H.insidePolygon(zone.polygon, x, y) ? 1 : 0;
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
      const ridge = ["mountain", "highland", "rock", "hill"].includes(kind);
      const ground = { sand: P.sand, coast: P.sand, forest: P.moss, lowland: 0x719647, soil: 0xb8915a };
      const tint = ridge ? P.rock : ground[kind] ?? P.grass;
      color.lerp(new T.Color(tint), clamp(weight * 1.15, 0, 1));
      const meters = Number(zone.elevation_hint ?? zone.elevation_m ?? (ridge ? 115 : 0));
      if (!Number.isFinite(meters)) continue;
      const rise = clamp(meters, -60, 260) * weight;
      height += ridge ? rise * .58 : rise * .38;
    }
    const folds = Math.sin(x * .028) * Math.cos(y * .038) + .35 * Math.sin((x + y) * .07);
    return height + folds * (1 + Math.max(height, 0) * .035);
  }

  function grid(bounds) {
    const { w, h, minX, minY } = bounds;
    const step = Math.max(w, h) / 384;
    const [nx, ny] = [w, h].map(size => Math.max(2, Math.ceil(size / step)));
    const [dx, dy] = [w / nx, h / ny];
    const geometry = new T.PlaneGeometry(w, h, nx, ny).rotateX(-Math.PI / 2);
    const pos = geometry.attributes.position;
    function each(x, y, width, height, visit) {
      const i0 = Math.max(0, Math.ceil((x - minX) / dx));
      const j0 = Math.max(0, Math.ceil((y - minY) / dy));
      const endX = Math.min(nx, (x + width - minX) / dx + 1e-6);
      const endY = Math.min(ny, (y + height - minY) / dy + 1e-6);
      for (let j = j0; j <= endY; j++) {
        for (let i = i0; i <= endX; i++) visit(j * (nx + 1) + i, minX + i * dx, minY + j * dy);
      }
    }
    function sampleHeight(x, y) {
      const u = clamp((x - minX) / dx, 0, nx);
      const v = clamp((y - minY) / dy, 0, ny);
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
    return { geometry, pos, step, each, sampleHeight };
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
        const pad = width / 2 + field.step * 2;
        field.each(Math.min(x, u) - pad, Math.min(y, v) - pad,
          Math.abs(dx) + pad * 2, Math.abs(dy) + pad * 2, (k, a, b) => {
            const t = clamp(((a - x) * dx + (b - y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
            const distance = Math.hypot(a - x - t * dx, b - y - t * dy);
            depth[k] = Math.max(depth[k], 1 - T.MathUtils.smoothstep(distance, width * .28, pad));
          });
      }
    }
    return depth;
  }

  function ground(bounds) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const pen = canvas.getContext("2d");
    let state = 781;
    function random() {
      state = Math.imul(state, 1664525) + 1013904223;
      return (state >>> 0) / 4294967296;
    }
    function dab(x, y, w, h, color) {
      pen.fillStyle = color;
      pen.fillRect(x, y, w, h);
    }
    dab(0, 0, 128, 128, "#fffdf6");
    for (let i = 0; i < 1200; i++) {
      const x = Math.floor(random() * 128);
      const y = Math.floor(random() * 128);
      dab(x, y, 1 + i % 2, 1, i % 3 ? "#eee5cd" : "#dccfb5");
      if (i % 12) continue;
      dab(x - 2, y, 6, 2, "#d2e6bc");
      dab(x, y - 2, 1, 3, "#a8c399");
      dab(x + 1, y - 1, 1, 1, "#bed993");
      dab(x - 2, y - 1, 1, 1, "#bed993");
      if (i % 84 === 0) dab(x, y - 3, 2, 2, i % 8 ? "#ffb9dc" : "#fff38a");
    }
    const map = new T.CanvasTexture(canvas);
    map.magFilter = map.minFilter = T.NearestFilter;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(bounds.w / 128, bounds.h / 128);
    map.generateMipmaps = false;
    return map;
  }

  H.buildTerrain = (group, ctx, bounds, features) => {
    const layers = ctx.spSnap.layers || {};
    const zones = (layers.terrain || []).filter(z => z && (!z.polygon || H.path(z.polygon)));
    const field = grid(bounds);
    const { geometry, pos, each, sampleHeight } = field;
    const wet = channels(field, features.filter(f => f.water));
    const road = channels(field, features.filter(f => !f.water));
    const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
    const tint = new T.Color();
    const sand = new T.Color(P.sand);
    const all = visit => each(bounds.minX, bounds.minY, bounds.w, bounds.h, visit);
    all((k, x, y) => {
      const h = relief(zones, x, y, tint);
      const carve = wet[k] * (4.5 + Math.min(14, Math.max(0, h) * .14));
      pos.setY(k, h - carve - road[k] * .8);
      const patch = .12 * Math.sin(x * .027 + Math.cos(y * .017)) * Math.cos(y * .033);
      tint.lerp(sand, wet[k] * .85).multiplyScalar(.9 + patch + H.hash(k + ":grass") * .2);
      colors.setXYZ(k, tint.r, tint.g, tint.b);
    });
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
      f.level = f.spring ? sampleHeight(...f.mouths[0].points[0]) + .4 : Math.min(...f.points.map(([x, y]) => sampleHeight(x, y)));
      const box = new T.Box2().setFromPoints(f.points.map(p => new T.Vector2(...p))).expandByScalar(18);
      const size = box.getSize(new T.Vector2());
      each(box.min.x, box.min.y, size.x, size.y, (k, x, y) => {
        const inside = H.insidePolygon(f.points, x, y);
        const d = H.shoreDistance(f, x, y);
        const bed = f.level - .4 - (inside ? 3.6 * T.MathUtils.smoothstep(d, 0, 12) : 0);
        const skirt = T.MathUtils.lerp(9, 18, wet[k]);
        const blend = inside ? 1 : 1 - T.MathUtils.smoothstep(d, field.step * .75, skirt);
        pos.setY(k, T.MathUtils.lerp(pos.getY(k), bed, blend));
        wet[k] = Math.max(wet[k], blend);
        tint.fromBufferAttribute(colors, k).lerp(sand, blend * .65);
        colors.setXYZ(k, tint.r, tint.g, tint.b);
      });
    }
    geometry.computeVertexNormals();
    all(k => {
      const ao = (.65 + .35 * geometry.attributes.normal.getY(k)) * (1 - .22 * wet[k]);
      colors.setXYZ(k, colors.getX(k) * ao, colors.getY(k) * ao, colors.getZ(k) * ao);
    });
    geometry.setAttribute("color", colors);
    const land = H.mesh(group, geometry, new T.MeshStandardMaterial({ map: ground(bounds), roughness: .92,
      vertexColors: true, flatShading: true }));
    land.castShadow = false;
    return sampleHeight;
  };
})(window.AgentpiaViewer.hd2d);
