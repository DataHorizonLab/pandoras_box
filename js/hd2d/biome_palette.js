"use strict";

(function (H) {
  const themes = {
    alpine_snow: ["❄️ 雪嶺", 0xdcedff, 0x74879f, 0x386574, 0xf4fbff],
    arid_crags: ["⛰️ 枯岩", 0xc47549, 0x893f32, 0x92613c, 0xd5a044],
    temperate_valley: ["🌿 草原", 0x9dc75d, 0x888777, 0x326842, 0x8ebb39],
    rainforest_basin: ["🌴 密林", 0x387d53, 0x486057, 0x09533d, 0x4eb450],
    scorched_oasis: ["🏜️ 砂漠", 0xf4c469, 0xc68148, 0x42794b, 0x9db737],
  };
  H.biomes = Object.fromEntries(Object.entries(themes).map(([id, values]) => {
    const [label, soil, rock, leaf, tip] = values;
    return [id, { label, soil, rock, leaf, tip }];
  }));
  H.theme = id => Object.hasOwn(H.biomes, id) ? H.biomes[id] : H.biomes.temperate_valley;
  H.regionAt = (regions, x, y) => {
    let nearest;
    let distance = Infinity;
    for (const region of regions) {
      if (H.insidePolygon(region.polygon, x, y)) return region;
      const d = (x - region.focus[0]) ** 2 + (y - region.focus[1]) ** 2;
      if (d < distance) {
        distance = d;
        nearest = region;
      }
    }
    return nearest;
  };

  H.focusClimate = (target, bounds, regions, climate) => {
    if (!climate) return;
    const x = target.x + bounds.w / 2 + bounds.minX;
    const y = target.z + bounds.h / 2 + bounds.minY;
    const region = H.regionAt(regions, x, y);
    return climate[region?.id];
  };

  H.focusWeather = (target, bounds, regions, climate, fallback) =>
    H.focusClimate(target, bounds, regions, climate)?.weather || fallback;

  H.ridges = (x, y) => {
    const fold = (u, v) => 1 - Math.abs(Math.sin(u + .85 * Math.sin(v) + .32 * Math.cos(u - v)));
    return .56 * fold(x * .009, y * .012) + .29 * fold((y - x) * .017, x * .025)
      + .15 * fold((x + y) * .032, y * .048);
  };

  H.biomeGround = (regions, x, y, height, color) => {
    const region = H.regionAt(regions, x, y);
    const id = region?.id;
    if (!id) return height;
    const theme = H.theme(id);
    const ridge = H.ridges(x, y);
    const hills = Math.sin(x * .006 + Math.cos(y * .009)) * Math.cos(y * .007 + .6 * ridge);
    color.setHex(theme.soil).lerp(new H.THREE.Color(theme.rock), Math.max(0, ridge - .62));
    if (id === "scorched_oasis") {
      const dune = Math.sin(.022 * x + .009 * y + 1.6 * Math.sin(y * .012) + ridge);
      return height + hills * 9 + dune * (7 + 3 * hills) + ridge * 4;
    }
    if (id === "arid_crags" || id === "alpine_snow") {
      const edge = H.shoreDistance({ points: region.polygon }, x, y);
      const fade = H.THREE.MathUtils.smoothstep(edge, 0, 180);
      const relief = id === "arid_crags" ? hills * 22 + 58 * H.THREE.MathUtils.smoothstep(ridge, .18, .82)
        : hills * 34 + 128 * ridge ** 2;
      return height + relief * fade;
    }
    if (id === "rainforest_basin") {
      const marsh = H.THREE.MathUtils.smoothstep(hills, -.45, .45);
      color.lerp(new H.THREE.Color(0x204d3c), (1 - marsh) * .55);
      return height + hills * 11 + ridge * 9;
    }
    return height + hills * 4 + ridge * 3;
  };
})(window.AgentpiaViewer.hd2d);
