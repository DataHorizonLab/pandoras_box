"use strict";

// Cosmogenesis 3D Surface & Marching-Squares Vertical Stratified Cliff Builder (watertight smooth rim).
(function (global) {
  const C = (global.CosmoViewer = global.CosmoViewer || {});

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function buildTopMesh(THREE, field) {
    const { N, x0World, z0World, step, density, elev, rBuf, gBuf, bBuf, thresh } = field;
    const pos = [];
    const col = [];
    const indices = [];
    const vMap = new Int32Array(N * N).fill(-1);

    function getVert(gx, gz) {
      const idx = gz * N + gx;
      if (vMap[idx] !== -1) return vMap[idx];
      let wx = x0World + gx * step;
      let wz = z0World + gz * step;
      const d = density[idx];
      let wy = elev[idx];
      // Snap outside/border vertices smoothly inward along density gradient onto the exact iso-contour
      if (d < thresh) {
        const gxl = gx > 0 ? gx - 1 : gx;
        const gxr = gx < N - 1 ? gx + 1 : gx;
        const gzu = gz > 0 ? gz - 1 : gz;
        const gzd = gz < N - 1 ? gz + 1 : gz;
        const gradX = (density[gz * N + gxr] - density[gz * N + gxl]) * 0.5;
        const gradZ = (density[gzd * N + gx] - density[gzu * N + gx]) * 0.5;
        const g2 = gradX * gradX + gradZ * gradZ;
        if (g2 > 1e-6) {
          const push = clamp((thresh - d) / Math.sqrt(g2), 0, 1.05) * step;
          const invG = 1 / Math.sqrt(g2);
          wx += gradX * invG * push;
          wz += gradZ * invG * push;
        }
        const smp = field.sampleAt(wx, wz);
        wy = smp.y - 8 * field.heightScale;
      } else if (d < thresh + 0.08) {
        wy -= ((thresh + 0.08 - d) / 0.08) * 8 * field.heightScale;
      }
      const vIdx = pos.length / 3;
      pos.push(wx, wy, wz);
      const ao = clamp(0.90 + clamp(d - thresh, 0, 0.7) * 0.16, 0.86, 1.06);
      const r = rBuf[idx] > 0.001 ? rBuf[idx] : 0.45;
      const g = gBuf[idx] > 0.001 ? gBuf[idx] : 0.42;
      const b = bBuf[idx] > 0.001 ? bBuf[idx] : 0.36;
      col.push(clamp(r * ao, 0, 1), clamp(g * ao, 0, 1), clamp(b * ao, 0, 1));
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
        const cnt =
          (density[i00] >= thresh ? 1 : 0) +
          (density[i10] >= thresh ? 1 : 0) +
          (density[i01] >= thresh ? 1 : 0) +
          (density[i11] >= thresh ? 1 : 0);
        if (cnt === 0) continue;
        const v00 = getVert(gx, gz);
        const v10 = getVert(gx + 1, gz);
        const v01 = getVert(gx, gz + 1);
        const v11 = getVert(gx + 1, gz + 1);
        indices.push(v00, v01, v10, v10, v01, v11);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    return new THREE.Mesh(geo, mat);
  }

  function buildCliffMesh(THREE, field) {
    const { N, x0World, z0World, step, density, elev, crust, nearestIdx, regions, thresh, strataBandColor } = field;
    const pos = [];
    const col = [];
    const bands = 5;
    const baseDepth = 128 * field.heightScale;

    function interpEdge(ax, az, ia, bx, bz, ib) {
      const da = density[ia] - thresh;
      const db = density[ib] - thresh;
      const t = clamp(da / (da - db || 1e-5), 0, 1);
      const wx = ax + (bx - ax) * t;
      const wz = az + (bz - az) * t;
      const wy = field.sampleAt(wx, wz).y - 2 * field.heightScale;
      const cDepth = baseDepth * clamp((crust[ia] + crust[ib]) * 0.5 / 80, 0.78, 1.48);
      const ri = nearestIdx[ia] >= 0 ? nearestIdx[ia] : nearestIdx[ib];
      return { wx, wy, wz, cDepth, ri };
    }

    function pushSegment(p0, p1) {
      const reg = p0.ri >= 0 ? regions[p0.ri] : null;
      const strata = (reg && reg.strata) ? reg.strata.slice().reverse() : [];
      const dxC0 = field.cx - p0.wx;
      const dzC0 = field.cz - p0.wz;
      const dxC1 = field.cx - p1.wx;
      const dzC1 = field.cz - p1.wz;
      for (let b = 0; b < bands; b += 1) {
        const f0 = b / bands;
        const f1 = (b + 1) / bands;
        const tap0 = f0 * f0 * 0.09;
        const tap1 = f1 * f1 * 0.09;
        const y0a = p0.wy - p0.cDepth * f0;
        const y1a = p0.wy - p0.cDepth * f1;
        const y0b = p1.wy - p1.cDepth * f0;
        const y1b = p1.wy - p1.cDepth * f1;
        const x0a = p0.wx + dxC0 * tap0;
        const z0a = p0.wz + dzC0 * tap0;
        const x1a = p0.wx + dxC0 * tap1;
        const z1a = p0.wz + dzC0 * tap1;
        const x0b = p1.wx + dxC1 * tap0;
        const z0b = p1.wz + dzC1 * tap0;
        const x1b = p1.wx + dxC1 * tap1;
        const z1b = p1.wz + dzC1 * tap1;
        const layer = strata.length ? strata[Math.min(strata.length - 1, Math.floor(f0 * strata.length))] : null;
        const rgb = strataBandColor(layer, f0);
        const dark = 1.05 - f1 * 0.28;
        const cr = clamp(rgb[0] * dark, 0, 1);
        const cg = clamp(rgb[1] * dark, 0, 1);
        const cb = clamp(rgb[2] * dark, 0, 1);
        pos.push(
          x0a, y0a, z0a, x1a, y1a, z1a, x0b, y0b, z0b,
          x0b, y0b, z0b, x1a, y1a, z1a, x1b, y1b, z1b
        );
        for (let k = 0; k < 6; k += 1) col.push(cr, cg, cb);
      }
    }

    for (let gz = 0; gz < N - 1; gz += 1) {
      const row = gz * N;
      const wz0 = z0World + gz * step;
      const wz1 = wz0 + step;
      for (let gx = 0; gx < N - 1; gx += 1) {
        const i00 = row + gx;
        const i10 = i00 + 1;
        const i01 = i00 + N;
        const i11 = i01 + 1;
        const code =
          (density[i00] >= thresh ? 1 : 0) |
          (density[i10] >= thresh ? 2 : 0) |
          (density[i11] >= thresh ? 4 : 0) |
          (density[i01] >= thresh ? 8 : 0);
        if (code === 0 || code === 15) continue;
        const wx0 = x0World + gx * step;
        const wx1 = wx0 + step;
        const top = () => interpEdge(wx0, wz0, i00, wx1, wz0, i10);
        const right = () => interpEdge(wx1, wz0, i10, wx1, wz1, i11);
        const bot = () => interpEdge(wx0, wz1, i01, wx1, wz1, i11);
        const left = () => interpEdge(wx0, wz0, i00, wx0, wz1, i01);
        if (code === 1 || code === 14) pushSegment(left(), top());
        else if (code === 2 || code === 13) pushSegment(top(), right());
        else if (code === 3 || code === 12) pushSegment(left(), right());
        else if (code === 4 || code === 11) pushSegment(right(), bot());
        else if (code === 5) { pushSegment(left(), top()); pushSegment(right(), bot()); }
        else if (code === 6 || code === 9) pushSegment(top(), bot());
        else if (code === 7 || code === 8) pushSegment(left(), bot());
        else if (code === 10) { pushSegment(top(), right()); pushSegment(left(), bot()); }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    return new THREE.Mesh(geo, mat);
  }

  C.meshBuilder = { buildTopMesh, buildCliffMesh };
})(window);
