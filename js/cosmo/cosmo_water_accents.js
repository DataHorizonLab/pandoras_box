"use strict";

// Cosmogenesis 3D Water Shader (smooth shoreline feathering + organic waves) & Living/Volcanic Accents.
(function (global) {
  const C = (global.CosmoViewer = global.CosmoViewer || {});

  function buildWaterMesh(THREE, field, waterUniforms) {
    const { N, x0World, z0World, step, density, elev, water, thresh } = field;
    const pos = [];
    const depths = [];
    const masks = [];
    const indices = [];
    const vMap = new Int32Array(N * N).fill(-1);

    function getWVert(gx, gz) {
      const idx = gz * N + gx;
      if (vMap[idx] !== -1) return vMap[idx];
      const wx = x0World + gx * step;
      const wz = z0World + gz * step;
      const wd = water[idx];
      const wy = elev[idx] + Math.max(0.8, Math.min(34, wd) * 3.8 * field.heightScale);
      const vIdx = pos.length / 3;
      pos.push(wx, wy, wz);
      depths.push(wd);
      masks.push(density[idx] - thresh);
      vMap[idx] = vIdx;
      return vIdx;
    }

    for (let gz = 0; gz < N - 1; gz += 1) {
      const row = gz * N;
      for (let gx = 0; gx < N - 1; gx += 1) {
        const i00 = row + gx;
        const i10 = i00 + 1;
        const i01 = i00 + N;
        const i11 = i01 + 1;
        const hasLand = density[i00] >= thresh || density[i10] >= thresh || density[i01] >= thresh || density[i11] >= thresh;
        const hasWater = water[i00] >= 0.04 || water[i10] >= 0.04 || water[i01] >= 0.04 || water[i11] >= 0.04;
        if (!hasLand || !hasWater) continue;
        const v00 = getWVert(gx, gz);
        const v10 = getWVert(gx + 1, gz);
        const v01 = getWVert(gx, gz + 1);
        const v11 = getWVert(gx + 1, gz + 1);
        indices.push(v00, v01, v10, v10, v01, v11);
      }
    }
    if (!indices.length) return null;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("aDepth", new THREE.Float32BufferAttribute(depths, 1));
    geo.setAttribute("aMask", new THREE.Float32BufferAttribute(masks, 1));
    geo.setIndex(indices);
    const mat = new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader:
        "attribute float aDepth; attribute float aMask; uniform float uTime;" +
        "varying float vDepth; varying float vMask; varying vec3 vWorld;" +
        "void main(){ vec3 p = position; p.y += (sin(p.x*0.018 + p.z*0.012 + uTime*1.4) + cos(p.z*0.023 - uTime*1.1))*0.9;" +
        "vDepth = aDepth; vMask = aMask; vWorld = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }",
      fragmentShader:
        "uniform float uTime; uniform vec3 uSunColor; varying float vDepth; varying float vMask; varying vec3 vWorld;" +
        "void main(){ if (vMask < 0.0 || vDepth < 0.08) discard;" +
        "float edgeFade = smoothstep(0.0, 0.08, vMask) * smoothstep(0.08, 0.55, vDepth);" +
        "float d = clamp(vDepth / 4.2, 0.0, 1.0);" +
        "vec3 shallow = vec3(0.18, 0.70, 0.78); vec3 deep = vec3(0.06, 0.28, 0.54);" +
        "float w1 = sin(vWorld.x*0.028 + vWorld.z*0.016 + uTime*1.5);" +
        "float w2 = sin(vWorld.z*0.037 - vWorld.x*0.021 - uTime*1.2);" +
        "float w3 = sin((vWorld.x - vWorld.z)*0.055 + uTime*1.8);" +
        "float rip = (w1 + w2 * 0.7 + w3 * 0.4) * 0.45;" +
        "float glint = smoothstep(0.55, 0.95, rip);" +
        "float foam = smoothstep(0.75, 0.14, vDepth) * (0.35 + 0.25 * w1);" +
        "vec3 col = mix(shallow, deep, d) + uSunColor * glint * 0.34 + vec3(0.84, 0.96, 1.0) * foam * 0.42;" +
        "gl_FragColor = vec4(col, edgeFade * (0.58 + d * 0.30)); }",
    });
    return new THREE.Mesh(geo, mat);
  }

  function buildAccents(THREE, epoch, meta, lens, field) {
    const group = new THREE.Group();
    const regions = epoch.regions || [];
    const byId = new Map();
    for (const reg of regions) byId.set(reg.region_id, reg);

    if (lens === "surface" || lens === "life") {
      const spots = [];
      for (const reg of regions) {
        const bio = Number(reg.biomass_total || 0);
        if (bio <= 0.02) continue;
        const aquatic = Number(reg.water_depth_m || 0) >= 1.5;
        const count = Math.min(6, Math.max(1, Math.round(bio * 2.2)));
        const rad = Math.sqrt(Math.max(1000, Number(reg.area_m2 || 100000)) / 2.6) * 0.65;
        let hue = aquatic ? 175 : 128;
        const pops = Object.entries(reg.populations || {});
        if (pops.length) {
          pops.sort((a, b) => b[1] - a[1]);
          const ln = (meta.lineages || {})[pops[0][0]];
          if (ln && ln.traits) hue = Number(ln.traits.pigment_hue || hue);
        }
        for (let k = 0; k < count; k += 1) {
          const ang = (k * 2.39996) + (reg.q * 0.7 + reg.r * 1.1);
          const dist = rad * (0.2 + 0.65 * ((k + 0.5) / count));
          const wx = Number(reg.cx) + Math.cos(ang) * dist;
          const wz = Number(reg.cy) + Math.sin(ang) * dist;
          const smp = field.sampleAt(wx, wz);
          if (smp.density < field.thresh + 0.05) continue;
          const floatY = aquatic ? smp.y + Math.max(6, smp.waterDepth * 3.2 * field.heightScale) : smp.y;
          spots.push({ wx, wy: floatY, wz, sc: (9 + Math.min(18, bio * 5.0)) * field.heightScale, hue, aquatic });
        }
      }
      if (spots.length) {
        const g = new THREE.IcosahedronGeometry(1, 1);
        const m = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.02 });
        const inst = new THREE.InstancedMesh(g, m, spots.length);
        const dummy = new THREE.Object3D();
        const c = new THREE.Color();
        for (let i = 0; i < spots.length; i += 1) {
          const s = spots[i];
          dummy.position.set(s.wx, s.wy + s.sc * 0.42, s.wz);
          dummy.scale.set(s.sc * 1.15, s.sc * 0.70, s.sc * 1.15);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          c.setHSL((((s.hue % 360) + 360) % 360) / 360, 0.60, lens === "life" ? 0.54 : 0.44);
          inst.setColorAt(i, c);
        }
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        group.add(inst);
      }
    }

    if (lens === "surface" || lens === "chemistry") {
      const vGeo = new THREE.SphereGeometry(14 * field.heightScale, 12, 10);
      const vMat = new THREE.MeshBasicMaterial({ color: 0xffa64d, transparent: true, opacity: 0.90 });
      for (const reg of regions) {
        if (Number(reg.vent_flux_j || 0) < 18) continue;
        const smp = field.sampleAt(reg.cx, reg.cy);
        const mesh = new THREE.Mesh(vGeo, vMat);
        mesh.position.set(reg.cx, smp.y + 9 * field.heightScale, reg.cy);
        group.add(mesh);
      }
    }

    if (lens === "space") {
      const rPts = [];
      for (const lk of epoch.links || []) {
        if (!lk.rift_open) continue;
        const ra = byId.get(lk.a);
        const rb = byId.get(lk.b);
        if (!ra || !rb) continue;
        const mx = (ra.cx + rb.cx) * 0.5;
        const mz = (ra.cy + rb.cy) * 0.5;
        const nx = -(rb.cy - ra.cy) * 0.34;
        const nz = (rb.cx - ra.cx) * 0.34;
        const yA = field.sampleAt(mx - nx, mz - nz).y + 10 * field.heightScale;
        const yB = field.sampleAt(mx + nx, mz + nz).y + 10 * field.heightScale;
        rPts.push(mx - nx, yA, mz - nz, mx + nx, yB, mz + nz);
      }
      if (rPts.length) {
        const lg = new THREE.BufferGeometry();
        lg.setAttribute("position", new THREE.Float32BufferAttribute(rPts, 3));
        group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xff7854 })));
      }
    }
    return group;
  }

  C.waterAccents = { buildWaterMesh, buildAccents };
})(window);
