"use strict";

// Plan 2 (`genesis_v2`) Continuous 3D Field & Surface Mesh Builder from 5 universal phase values.
(function (global) {
  const G = (global.GenesisViewer = global.GenesisViewer || {});
  const HEX_R = 110;
  const SQRT3 = Math.sqrt(3);
  const THRESH = 0.28;

  function axialToXZ(q, r) {
    return [HEX_R * (SQRT3 * q + (SQRT3 * 0.5) * r), HEX_R * (1.5 * r)];
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function phaseStyle(phase) {
    const c = clamp(Number((phase && phase.cohesion) || 0), 0, 1);
    const m = clamp(Number((phase && phase.mobility) || 0), 0, 1);
    const e = clamp(Number((phase && phase.emissivity) || 0), 0, 1);
    const o = clamp(Number((phase && phase.opacity) || 0), 0, 1);
    const ed = Math.max(0, Number((phase && phase.energy_density) || 0));
    const r = clamp(0.18 + e * 0.72 + c * 0.14, 0, 1);
    const g = clamp(0.24 + m * 0.56 + e * 0.22, 0, 1);
    const b = clamp(0.34 + c * 0.44 + m * 0.26 - e * 0.16, 0, 1);
    const height = 24 + c * 42 + Math.min(96, Math.log1p(ed) * 14);
    return {
      r,
      g,
      b,
      emissive: e,
      height,
      alpha: clamp(0.34 + o * 0.66, 0.34, 1),
      rough: clamp(0.84 - m * 0.54, 0.16, 0.88),
    };
  }

  function buildSmoothSurface(THREE, sites) {
    const N = sites.length > 40 ? 96 : 80;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const pts = sites.map(s => {
      const [wx, wz] = axialToXZ(Number(s.q || 0), Number(s.r || 0));
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      if (wz < minZ) minZ = wz;
      if (wz > maxZ) maxZ = wz;
      return { s, wx, wz, st: phaseStyle(s.phase) };
    });
    const pad = HEX_R * 2.4;
    const span = Math.max(680, (maxX - minX) + pad * 2, (maxZ - minZ) + pad * 2);
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const x0 = cx - span * 0.5;
    const z0 = cz - span * 0.5;
    const step = span / (N - 1);
    const invSpan = (N - 1) / span;
    const radG = (HEX_R * 1.68) * invSpan;
    const invR = 1 / Math.max(0.5, radG);

    const total = N * N;
    const dens = new Float32Array(total);
    const elev = new Float32Array(total);
    const rBuf = new Float32Array(total);
    const gBuf = new Float32Array(total);
    const bBuf = new Float32Array(total);
    let alphaSum = 0;
    let roughSum = 0;
    let emSum = 0;

    for (const p of pts) {
      alphaSum += p.st.alpha;
      roughSum += p.st.rough;
      emSum += p.st.emissive;
      const gcx = (p.wx - x0) * invSpan;
      const gcz = (p.wz - z0) * invSpan;
      const gx0 = Math.max(0, Math.floor(gcx - radG));
      const gx1 = Math.min(N - 1, Math.ceil(gcx + radG));
      const gz0 = Math.max(0, Math.floor(gcz - radG));
      const gz1 = Math.min(N - 1, Math.ceil(gcz + radG));
      for (let gz = gz0; gz <= gz1; gz += 1) {
        const dz = (gz - gcz) * invR;
        const dz2 = dz * dz;
        const row = gz * N;
        for (let gx = gx0; gx <= gx1; gx += 1) {
          const dx = (gx - gcx) * invR;
          const u2 = dx * dx + dz2;
          if (u2 >= 1) continue;
          const k = (1 - u2) * (1 - u2);
          const idx = row + gx;
          dens[idx] += k;
          elev[idx] += p.st.height * k;
          rBuf[idx] += p.st.r * k;
          gBuf[idx] += p.st.g * k;
          bBuf[idx] += p.st.b * k;
        }
      }
    }

    let sumY = 0;
    let cntY = 0;
    for (let i = 0; i < total; i += 1) {
      const w = dens[i];
      if (w <= 1e-4) continue;
      const invW = 1 / w;
      const dome = clamp((w - THRESH) / 0.72, 0, 1);
      const smooth = dome * dome * (3 - 2 * dome);
      elev[i] = (elev[i] * invW) * (0.22 + 0.78 * smooth);
      rBuf[i] *= invW;
      gBuf[i] *= invW;
      bBuf[i] *= invW;
      if (w >= THRESH) { sumY += elev[i]; cntY += 1; }
    }

    const pos = [];
    const col = [];
    const indices = [];
    const vMap = new Int32Array(total).fill(-1);
    function getV(gx, gz) {
      const idx = gz * N + gx;
      if (vMap[idx] !== -1) return vMap[idx];
      const w = dens[idx];
      const vIdx = pos.length / 3;
      pos.push(x0 + gx * step, w >= THRESH ? elev[idx] : 0, z0 + gz * step);
      const glow = 0.88 + clamp(w - THRESH, 0, 0.8) * 0.22;
      col.push(
        clamp((rBuf[idx] || 0.2) * glow, 0, 1),
        clamp((gBuf[idx] || 0.26) * glow, 0, 1),
        clamp((bBuf[idx] || 0.36) * glow, 0, 1)
      );
      vMap[idx] = vIdx;
      return vIdx;
    }

    for (let gz = 0; gz < N - 1; gz += 1) {
      const row = gz * N;
      for (let gx = 0; gx < N - 1; gx += 1) {
        const i00 = row + gx;
        const active = (dens[i00] >= THRESH ? 1 : 0) + (dens[i00 + 1] >= THRESH ? 1 : 0) +
          (dens[i00 + N] >= THRESH ? 1 : 0) + (dens[i00 + N + 1] >= THRESH ? 1 : 0);
        if (!active) continue;
        const a = getV(gx, gz);
        const b = getV(gx + 1, gz);
        const c = getV(gx, gz + 1);
        const d = getV(gx + 1, gz + 1);
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const avgAlpha = alphaSum / Math.max(1, pts.length);
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: roughSum / Math.max(1, pts.length),
      metalness: 0.08,
      emissive: new THREE.Color(0.28, 0.42, 0.62),
      emissiveIntensity: (emSum / Math.max(1, pts.length)) * 0.55,
      transparent: avgAlpha < 0.96,
      opacity: avgAlpha,
      side: THREE.DoubleSide,
    });
    return { mesh: new THREE.Mesh(geo, mat), pts, cx, cz, midY: cntY ? sumY / cntY : 20, span };
  }

  G.surface = { HEX_R, clamp, buildSmoothSurface };
})(window);
