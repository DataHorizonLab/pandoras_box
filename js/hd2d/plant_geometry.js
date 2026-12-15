"use strict";

(function (H) {
  const T = H.THREE;
  const trees = {
    subalpine_pine: [52, 70, 15, 43],
    pine: [52, 65, 15, 43],
    temperate_oak_pine: [67, 63, 20, 50],
    rainforest_canopy: [78, 75, 36, 79],
    desert_palm: [72, 55, 22, 53],
    dry_juniper: [54, 41, 9, 18],
  };

  H.treeType = (id, species, seed) => {
    if (id === "alpine_snow" || /subalpine/.test(species)) return "subalpine_pine";
    if (id === "arid_crags" || /juniper/.test(species)) return "dry_juniper";
    if (id === "scorched_oasis" || /palm/.test(species)) return "desert_palm";
    if (id === "rainforest_basin" || /rainforest/.test(species)) return "rainforest_canopy";
    const mixed = !species || species === "temperate_oak_pine";
    return /fir|cedar|^pine|spruce/.test(species) || (mixed && seed < .45) ? "pine" : "temperate_oak_pine";
  };
  H.treeParts = (type, add) => {
    const [w, h, lift, trunk] = trees[type];
    add("bark", 0xffffff, 0, trunk / 2 - 1, 0, 4.7, trunk + 2, 4.7);
    add(type, 0xffffff, 0, lift, 0, w, h, w);
  };

  function cards(type) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const grass = type === "grass";
    const crown = !grass && !["dry_juniper", "desert_palm"].includes(type);
    for (let i = 0; i < (grass ? 2 : crown ? 5 : 3); i++) {
      const upper = i >= 3;
      const angle = upper ? i * Math.PI / 2 + .39 : i * Math.PI / (grass ? 2 : 3);
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      for (const v of [0, 1]) {
        for (const u of [0, 1]) {
          const x = (u - .5) * (upper ? .65 : 1);
          const z = grass ? 0 : (v - .5) * (upper ? -.43 : .22);
          positions.push(c * x - s * z, upper ? .56 + v * .52 : v, s * x + c * z);
          normals.push(c * x, .78, s * x);
          uvs.push(i % 2 ? 1 - u : u, v);
        }
      }
      const k = i * 4;
      indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
    return geometry.setIndex(indices);
  }

  H.plantGeometry = type => {
    if (type !== "bark") return cards(type);
    const geometry = new T.CylinderGeometry(.55, 1, 1, 9, 5);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + .3 * Math.sin(6 * (p.getY(i) + .5)));
    geometry.computeVertexNormals();
    return geometry;
  };

  H.plantMaterial = type => {
    const map = H.foliageMap(type);
    return new T.MeshStandardMaterial(type === "bark" ? { map, bumpMap: map, bumpScale: .4 } :
      { map, alphaTest: .45, side: T.DoubleSide, shadowSide: T.DoubleSide, roughness: .95 });
  };
})(window.AgentpiaViewer.hd2d);
