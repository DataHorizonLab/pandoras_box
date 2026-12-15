"use strict";

(function (H) {
  const T = H.THREE;
  const P = H.palette;

  H.paths = ctx => {
    const layers = ctx.spSnap.layers || {};
    const result = [];
    for (const water of [true, false]) {
      for (const source of layers[water ? "water" : "roads"] || []) {
        const polygon = water && H.path(source?.polygon) && source.polygon.length >= 3;
        let points = polygon ? source.polygon : source?.points;
        if (!H.path(points)) continue;
        const scale = water && source.kind !== "canal"
          ? T.MathUtils.clamp(ctx.environment?.water_level ?? 1, .75, 1.55) : 1;
        const width = Math.max(2, (source.width || (water ? 16 : 10)) * scale);
        if (!polygon) {
          const curve = new T.CatmullRomCurve3(points.map(([x, y]) => new T.Vector3(x, 0, y)));
          const count = Math.min(2048, Math.max(points.length, Math.ceil(curve.getLength() / 4)));
          points = curve.getSpacedPoints(count).map(v => [v.x, v.z]);
        }
        result.push({ source, water, polygon, points, width });
      }
    }
    return result;
  };


  function surface(parent, material, vertices, uv, indices) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    H.mesh(parent, geometry, material).castShadow = false;
  }

  function ribbon(parent, bounds, points, width, height, material) {
    const vertices = [];
    const uv = [];
    const indices = [];
    points.forEach(([x, y], i) => {
      const [a, b] = points[Math.max(0, i - 1)];
      const [c, d] = points[Math.min(points.length - 1, i + 1)];
      const normal = new T.Vector2(b - d, c - a).normalize();
      for (const side of [-1, 0, 1]) {
        const u = x + normal.x * width * side / 2;
        const v = y + normal.y * width * side / 2;
        vertices.push(...H.toWorld(u, v, height(u, v), bounds).toArray());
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
    ribbon(parent, bounds, [...f.points, f.points[0]], 5, () => f.level + 1.2, H.waterMaterial(f.source, time, true));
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
        for (const end of [-1, 1]) H.box(span, color, 3, 27, 3, end * length * .48, -6.5, z);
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
      ribbon(parent, bounds, f.points, f.width, (x, y) => sample(x, y) + (f.water ? 1.2 : .65), material);
    }
    for (const br of ctx.spSnap.layers?.bridges || []) bridge(parent, bounds, sample, br);
  };
})(window.AgentpiaViewer.hd2d);
