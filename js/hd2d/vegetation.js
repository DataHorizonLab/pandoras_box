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

  H.grow = (group, layers, place) => {
    const trees = [];
    const stumps = [];
    for (const tree of layers.forests || []) {
      if (H.positioned(tree)) (tree.cleared ? stumps : trees).push(tree);
      for (const p of tree?.points || []) {
        if (Number.isFinite(p?.[0]) && Number.isFinite(p[1])) trees.push({ x: p[0], y: p[1] });
      }
    }
    const trunk = new T.CylinderGeometry(.8, 1, 1, 6);
    scatter(group, stumps, trunk.clone(), H.palette.wood, place, [5, 4, 5], 2, .3);
    scatter(group, trees, trunk, H.palette.wood, place, [3, 21, 3], 9, .3);
    const cone = new T.ConeGeometry(1, 1, 7);
    scatter(group, trees, cone.clone(), 0x20583e, place, [16, 27, 16], 22, .65);
    scatter(group, trees, cone.clone(), 0x38824b, place, [13, 25, 13], 32, .65);
    scatter(group, trees, cone, 0x72a747, place, [9, 22, 9], 42, .65);
    const brush = (layers.brush || []).filter(p => H.positioned(p) && !p.cleared);
    scatter(group, brush, new T.IcosahedronGeometry(), H.palette.moss, place, [8, 6, 9], 3, .5);
    const ore = (layers.minerals || []).filter(H.positioned);
    scatter(group, ore, new T.DodecahedronGeometry(), 0x847d78, place, [18, 16, 14], 6, .6);
    scatter(group, ore, new T.OctahedronGeometry(), 0xe2ae67, place, [8, 13, 8], 14, .4);
  };
})(window.AgentpiaViewer.hd2d);
