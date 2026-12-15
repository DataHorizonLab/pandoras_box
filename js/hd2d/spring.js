"use strict";

(function (H) {
  const T = H.THREE;

  H.springPool = f => {
    const [x, y] = f.points[0];
    const radius = Math.max(9, f.width * .92);
    const points = Array.from({ length: 32 }, (_, i) => {
      const a = i * Math.PI / 16;
      return [x + radius * Math.cos(a), y + radius * Math.sin(a)];
    });
    return { source: f.source, water: true, polygon: true, points, width: radius, mouths: [f], spring: true };
  };

  H.springRocks = (parent, bounds, f, sample) => {
    const [x, y] = f.points[0];
    const [u, v] = f.points[1];
    const axis = Math.atan2(v - y, u - x);
    const r = f.pool.width;
    function cluster(a, b, size, angle, color, height) {
      const mesh = H.mesh(parent, new T.DodecahedronGeometry(1), new T.MeshStandardMaterial({ color }));
      mesh.position.copy(H.toWorld(a, b, sample(a, b) + size * .18, bounds));
      mesh.scale.set(size, size * height, size * .82);
      mesh.rotation.set(.18, -angle, .23);
      return mesh;
    }
    for (const [i, scale] of [.38, .55, .72, .63, .49, .34].entries()) {
      const angle = axis + 1.13 + i * .81;
      const a = x + r * Math.cos(angle);
      const b = y + r * Math.sin(angle);
      cluster(a, b, r * scale, angle, [H.palette.slate, 0x79826a, 0x62665c][i % 3], 1.45);
      if (!(i % 2)) continue;
      const sx = a + r * .46 * Math.cos(angle + .9);
      const sy = b + r * .46 * Math.sin(angle + .9);
      for (let j = -1; j <= 1; j++) {
        const leaf = cluster(sx, sy, r * .15, angle, [0x518442, 0x85ac46, 0x699747][j + 1], j ? 2 : 2.8);
        leaf.rotation.order = "YXZ";
        leaf.rotation.z = j * .75;
        leaf.position.y += r * .1;
      }
    }
    for (let i = 11; i < f.points.length - 1; i += 13 + i % 8) {
      const [a, b] = f.points[i];
      const [c, d] = f.points[i + 1];
      if (Math.abs(sample(c, d) - sample(a, b)) < .18) continue;
      const angle = Math.atan2(d - b, c - a) + (i % 3 ? 1 : -1) * Math.PI / 2;
      const pad = f.width * (.45 + .16 * H.hash("bank" + i));
      cluster(a + pad * Math.cos(angle), b + pad * Math.sin(angle), .9 + i % 4 * .3, angle, 0x81906b, .82);
    }
  };
})(window.AgentpiaViewer.hd2d);
