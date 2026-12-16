"use strict";

(function (V) {
  const H = V.hd2d;
  const T = H.THREE;
  H.palette = {
    grass: 0xaace67, moss: 0x628c49, rock: 0xad927f, sand: 0xeac88c,
    clear: 0x269fa9, canal: 0x49998d, sea: 0x246b94, wetland: 0x34785a, stagnant: 0x73824a, foul: 0x66633a,
    tile: 0xbb5732, straw: 0xd59a46, wood: 0x78472f, slate: 0x496074, stone: 0xaea495,
  };
  H.hash = seed => V.worldHistory.worldHash(seed) / 4294967296;
  H.toWorld = (x, y, h, bounds) =>
    new T.Vector3(x - bounds.minX - bounds.w / 2, h, y - bounds.minY - bounds.h / 2);
  H.positioned = p => Number.isFinite(p?.x) && Number.isFinite(p.y);
  H.path = points => Array.isArray(points) && points.length >= 2 &&
    points.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  H.mesh = (parent, geometry, material) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  H.box = (parent, color, w, h, d, x, y, z) => {
    const material = color.isMaterial ? color : H.propFinish(color);
    const mesh = H.mesh(parent, new T.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    return mesh;
  };
})(window.AgentpiaViewer);
