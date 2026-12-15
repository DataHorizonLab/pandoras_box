"use strict";

(function (H) {
  const T = H.THREE;
  const P = H.palette;
  const tiles = new Map();
  const byte = n => Math.round(T.MathUtils.clamp(n, 0, 255));

  function tile(kind) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const pen = canvas.getContext("2d");
    let seed = 781;
    const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let x = 0; x < 256; x++) {
      const a = x * Math.PI / 128;
      const warp = Math.sin(a * 2) * 4 + Math.cos(a * 5) * 2;
      for (let y = 0; y < 256; y++) {
        const b = y * Math.PI / 128;
        const grit = 11 * noise() - 6;
        if (kind === "soil") {
          // Pack loam, wind ripples and iron bands into independent height channels.
          const moss = Math.sin(7 * a + Math.cos(b * 4)) * Math.cos(5 * b + Math.sin(a * 3));
          const weave = Math.sin(a * 41 - b * 19 + moss * 6);
          const grass = 230 + 12 * moss + grit + 8 * weave - (noise() < .055 ? 38 : 0);
          const sand = 237 + grit + 13 * Math.sin(b * 15 + warp + Math.sin(3 * b));
          const strata = (y + Math.floor(warp) + 32) % 32;
          const rock = 218 + grit + 22 * Math.cos(b * 8 + warp * .2) - (strata < 5 ? 53 : 0);
          pen.fillStyle = "rgb(" + [grass, sand, rock].map(byte).join(",") + ")";
        } else {
          const row = Math.floor(y / 32);
          const u = (x + (row % 2) * 32) % 64;
          const v = y % 32;
          let tone = 228 + grit;
          if (kind === "stone") {
            tone += 12 * Math.cos(row * 8 + Math.floor((x + row % 2 * 32) / 64) * Math.PI);
            if (u < 3 || v < 3 || u + v < 9) tone -= 106;
            else if (v < 6 || u < 5) tone += 28;
            else if (v > 27) tone -= 29;
          } else if (kind === "roof") {
            const edge = v + Math.floor(4 * Math.cos(a * 8));
            tone += 19 * Math.sin(a * 8) - (edge < 5 || edge > 30 || u % 32 < 2 ? 84 : 0);
          } else if (kind === "thatch") {
            tone += 16 * Math.sin(a * 61 + Math.sin(b * 8)) - (v < 5 ? 62 : 0);
          } else {
            tone += 15 * Math.sin(b * 41 + warp + Math.sin(b * 8)) - (v < 3 ? 93 : 0);
            if (v === 3) tone += 32;
          }
          pen.fillStyle = "rgb(" + [tone, tone, tone].map(byte).join(",") + ")";
        }
        pen.fillRect(x, y, 1, 1);
      }
    }
    const map = new T.CanvasTexture(canvas);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.magFilter = map.minFilter = T.NearestFilter;
    map.generateMipmaps = false;
    return map;
  }

  H.groundMaterial = bounds => {
    const map = tile("soil");
    map.repeat.set(bounds.w / 128, bounds.h / 128);
    const material = new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: .85,
      roughness: .92, vertexColors: true });
    material.onBeforeCompile = shader => {
      shader.vertexShader = "varying vec3 soilMix;\n" + shader.vertexShader.replace("#include <color_vertex>", `
        #include <color_vertex>
        float cold = smoothstep(.45,.74,color.b);
        float dry = max(cold,smoothstep(.04,.25,color.r-color.g));
        float iron = dry * (1.-smoothstep(.18,.39,color.g)) * (1.-cold);
        soilMix = vec3(1.-dry,dry-iron,iron);
      `);
      const bump = T.ShaderChunk.bumpmap_pars_fragment.replace(
        /texture2D\( bumpMap, ([^)]+)\)\.x/g, "dot(texture2D(bumpMap, $1).rgb,soilMix)");
      shader.fragmentShader = "varying vec3 soilMix;\n" + shader.fragmentShader
        .replace("#include <bumpmap_pars_fragment>", bump)
        .replace("#include <map_fragment>", `
          vec3 grain = texture2D(map,vMapUv).rgb;
          diffuseColor.rgb *= dot(grain,soilMix);
          diffuseColor.gb *= 1.-soilMix.z*(1.-grain.b)*.55;
        `);
    };
    return material;
  };

  H.propFinish = (color, surface) => {
    if ([P.grass, P.moss, P.sand, P.clear, 0x373134].includes(color)) return new T.MeshStandardMaterial({ color });
    const kind = surface || (color === P.stone || color === 0xb5afa3 ? "stone" :
      color === P.slate || color === P.tile ? "roof" : color === P.straw ? "thatch" : "planks");
    if (!tiles.has(kind)) tiles.set(kind, kind === "bark" ? H.foliageMap(kind) : tile(kind));
    const map = tiles.get(kind);
    return new T.MeshStandardMaterial({ color: kind === "bark" ? 0xffffff : color,
      map, bumpMap: map, bumpScale: .38, roughness: .88 });
  };
})(window.AgentpiaViewer.hd2d);
