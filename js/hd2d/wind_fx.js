"use strict";

(function (H) {
  const T = H.THREE;
  const speeds = { clear: 3.5, cloudy: 4.5, rain: 6.5, storm: 12, snow: 6.5, blizzard: 15, heatwave: 2.5 };
  H.resolveWindParams = (local, env) => {
    const weather = local?.weather || env?.weather;
    const measured = local?.wind_mps ?? (local?.weather ? undefined : env?.wind_mps);
    const mps = Number.isFinite(measured) ? Math.max(0, measured) : speeds[weather] ?? speeds.clear;
    const strength = T.MathUtils.clamp(mps / 10, .18, 1.5);
    const angle = .35 + .5 * Math.sin(mps * .17);
    return { mps, strength, gust: .25 + strength * .45, dir: new T.Vector2(Math.cos(angle), Math.sin(angle)) };
  };

  const uniforms = {
    uWindTime: { value: 0 }, uWindStrength: { value: .35 },
    uWindDir: { value: new T.Vector2(1, 0) }, uGustStrength: { value: .4 },
    uPhaseCorrection: { value: 0 },
  };
  H.windFx = {
    uniforms,
    mps: 3.5,
    update(dt, local, env) {
      const target = H.resolveWindParams(local, env);
      const a = 1 - Math.exp(-dt * 2);
      this.mps += (target.mps - this.mps) * a;
      const change = (target.strength - uniforms.uWindStrength.value) * a;
      // Keep phase continuous when the frequency changes late in a long session.
      uniforms.uPhaseCorrection.value -= uniforms.uWindTime.value * change * .35;
      uniforms.uWindTime.value += dt;
      uniforms.uWindStrength.value += change;
      uniforms.uGustStrength.value += (target.gust - uniforms.uGustStrength.value) * a;
      uniforms.uWindDir.value.lerp(target.dir, a).normalize();
    },
  };

  H.applyWindSway = (material, { heightRef, flexibility, flutter, isInstanced = false }) => {
    const declarations = `
      uniform float uWindTime, uWindStrength, uGustStrength, uPhaseCorrection;
      uniform vec2 uWindDir;
      ${isInstanced ? "attribute float windRoot;" : ""}
    `;
    const bendVertex = `
      #include <begin_vertex>
      mat3 plantFrame = mat3(1.0);
      vec3 plant = transformed;
      #ifdef USE_INSTANCING
        plantFrame = mat3(instanceMatrix);
        plant = plantFrame * position + instanceMatrix[3].xyz;
      #endif
      vec2 worldXZ = (modelMatrix * vec4(plant, 1.0)).xz;
      float h = clamp((plant.y - ${isInstanced ? "windRoot" : "0.0"}) / ${heightRef.toFixed(3)}, 0.0, 1.5);
      float bend = h * h;
      float phase = dot(worldXZ, uWindDir) * 0.018;
      float wave = sin(uWindTime * (1.35 + uWindStrength * 0.35) + uPhaseCorrection - phase);
      float gust = 0.55 + 0.45 * sin(uWindTime * 0.55 - dot(worldXZ, uWindDir) * 0.006);
      float flutter = sin(uWindTime * 4.8 + phase * 3.7) * ${flutter.toFixed(3)} * bend;
      float lean = (0.6 + 0.53 * wave) * (1.0 + uGustStrength * gust);
      vec2 disp = uWindDir * uWindStrength * (${flexibility.toFixed(3)} * lean * bend + flutter);
      transformed += inverse(plantFrame) * vec3(disp.x, -0.12 * length(disp) * bend, disp.y);
    `;
    material.customProgramCacheKey = () => [heightRef, flexibility, flutter, isInstanced].join("/");
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      // Both faces of a card share an upward leaf normal.
      if (material.isMeshStandardMaterial && material.alphaTest && shader.fragmentShader) {
        shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>",
          "#include <normal_fragment_begin>\nnormal *= faceDirection;");
      }
      shader.vertexShader = declarations + shader.vertexShader.replace("#include <begin_vertex>", bendVertex);
    };
    return material;
  };

  const profiles = {
    trunk: [70, 2.3, .03], canopy: [70, 4.5, .28], shrub: [12, 1.45, .16], grass: [9, 1.4, .19],
  };
  H.windBatch = (mesh, kind, roots) => {
    const [heightRef, flexibility, flutter] = profiles[kind];
    const options = { heightRef, flexibility, flutter, isInstanced: true };
    mesh.name = kind;
    mesh.geometry.setAttribute("windRoot", new T.InstancedBufferAttribute(roots, 1));
    H.applyWindSway(mesh.material, options);
    const { map, alphaTest, side } = mesh.material;
    const depth = new T.MeshDepthMaterial({ map, alphaTest, side, depthPacking: T.RGBADepthPacking });
    mesh.customDepthMaterial = H.applyWindSway(depth, options);
  };
})(window.AgentpiaViewer.hd2d);
