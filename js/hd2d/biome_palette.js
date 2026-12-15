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

  H.biomeGround = (regions, x, y, height, color) => {
    const id = H.regionAt(regions, x, y)?.id;
    if (!id) return height;
    const theme = H.theme(id);
    const wave = Math.sin(x * .019 + 2 * Math.cos(y * .012));
    const ridge = Math.abs(Math.sin(y * .017 + wave));
    color.setHex(theme.soil).lerp(new H.THREE.Color(theme.rock), Math.max(0, ridge - .75));
    if (id === "scorched_oasis") return height + wave * 5;
    if (id === "arid_crags") return height + ridge * 13;
    if (id === "alpine_snow") return height + ridge * 22;
    return height;
  };
})(window.AgentpiaViewer.hd2d);
