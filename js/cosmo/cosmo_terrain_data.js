"use strict";

// Cosmogenesis 3D Continuous Terrain Field & Height Sampler (link-aware smooth junctions + strata colors).
(function (global) {
  const C = (global.CosmoViewer = global.CosmoViewer || {});

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function hslToRgb01(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c * 0.5;
    let r = 0;
    let g = 0;
    let b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return [r + m, g + m, b + m];
  }

  function visualDepth(wd) {
    const v = Math.max(0, Number(wd || 0));
    if (v <= 8) return v;
    return Math.min(34, 8 + Math.log1p(v - 8) * 2.4);
  }

  function visualElev(relElev) {
    const a = Math.abs(relElev);
    if (a <= 260) return relElev;
    return Math.sign(relElev) * Math.min(480, 260 + Math.log1p(a - 260) * 32);
  }

  function lensRgb01(reg, lens, meta, seaLevel) {
    if (lens === "surface") {
      const elev = Number(reg.elevation_m || 0);
      const wd = Number(reg.water_depth_m || 0);
      const fe = Number((reg.surface && reg.surface.fe_mineral) || 0);
      const bio = Number(reg.biomass_total || 0);
      const therm = Number(reg.thermal_j || 0);
      if (wd >= 0.35) {
        const d = clamp((wd - 0.35) / 5.5, 0, 1);
        return [0.22 - d * 0.11, 0.38 - d * 0.15, 0.44 - d * 0.12];
      }
      if (therm > 125) return [0.76, 0.28, 0.16];
      if (bio > 0.45) {
        const lush = clamp(bio / 3.5, 0, 1);
        return [0.16 + (1 - lush) * 0.14, 0.44 + lush * 0.18, 0.19 + (1 - lush) * 0.07];
      }
      if (fe > 95) return [0.58, 0.30, 0.21];
      const h = clamp((elev - seaLevel + 20) / 150, 0, 1);
      return [0.42 + h * 0.24, 0.36 + h * 0.20, 0.28 + h * 0.18];
    }
    if (lens === "strata") {
      const hasFossil = (reg.strata || []).some(s => (s.fossil_lineage_ids || []).length > 0);
      if (hasFossil) return [0.84, 0.60, 0.24];
      const t = clamp(Number(reg.strata_count || 0) / 8, 0, 1);
      return [0.26 + t * 0.48, 0.24 + t * 0.36, 0.31 + t * 0.20];
    }
    if (lens === "chemistry") {
      const poly = Number((reg.surface && reg.surface.polymers) || 0);
      const mono = Number((reg.surface && reg.surface.monomers) || 0);
      const o2 = Number((reg.surface && reg.surface.oxygen_o2) || 0);
      return [
        clamp(0.15 + poly * 0.16 + mono * 0.06, 0.15, 0.95),
        clamp(0.20 + o2 * 0.08 + poly * 0.08, 0.20, 0.92),
        clamp(0.38 + mono * 0.10, 0.30, 0.96),
      ];
    }
    if (lens === "life") {
      const pops = Object.entries(reg.populations || {});
      if (!pops.length) return [0.18, 0.23, 0.30];
      pops.sort((a, b) => b[1] - a[1]);
      const lin = (meta.lineages || {})[pops[0][0]];
      const hue = lin && lin.traits ? Number(lin.traits.pigment_hue || 145) : 145;
      const light = clamp(0.38 + Math.min(1, pops[0][1] / 6) * 0.24, 0.38, 0.62);
      return hslToRgb01(((hue % 360) + 360) % 360, 0.68, light);
    }
    const st = Number(reg.strain || 0);
    if (st >= 0.6) return [0.86, 0.44, 0.23];
    if (st <= -0.2) return [0.28, 0.46, 0.68];
    return [0.25, 0.35, 0.44];
  }

  function coastNoise(wx, wy) {
    const a = Math.sin(wx * 0.0068 + wy * 0.0034) * Math.cos(wy * 0.0061 - wx * 0.0042);
    const b = Math.sin(wx * 0.0155 - wy * 0.0128) * 0.48;
    const c = Math.cos(wx * 0.029 + wy * 0.024) * 0.22;
    return (a + b + c) * 0.052;
  }

  function strataBandColor(layer, depthFrac) {
    if (!layer) {
      const b = clamp(0.26 - depthFrac * 0.12, 0.12, 0.30);
      return [b * 1.12, b * 1.0, b * 0.92];
    }
    if ((layer.fossil_lineage_ids || []).length > 0) return [0.82, 0.65, 0.32];
    const m = layer.mass_by_element || {};
    const fe = Number(m.fe_mineral || 0);
    const carb = Number(m.carbon_c || 0);
    if (fe > 4.0) return [0.60, 0.31, 0.24];
    if (carb > 0.25) return [0.34, 0.42, 0.35];
    const shade = clamp(0.46 - depthFrac * 0.22, 0.20, 0.50);
    return [shade * 1.15, shade * 1.02, shade * 0.86];
  }

  function buildField(epoch, meta, lens, resolution) {
    const regions = epoch.regions || [];
    const bbox = (epoch.extent && epoch.extent.bbox) || { min_x: -600, max_x: 600, min_y: -600, max_y: 600 };
    const pad = 420;
    const minX = bbox.min_x - pad;
    const maxX = bbox.max_x + pad;
    const minZ = bbox.min_y - pad;
    const maxZ = bbox.max_y + pad;
    const spanX = Math.max(800, maxX - minX);
    const spanZ = Math.max(800, maxZ - minZ);
    const span = Math.max(spanX, spanZ);
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const x0World = cx - span * 0.5;
    const z0World = cz - span * 0.5;

    const N = resolution || 112;
    const total = N * N;
    const density = new Float32Array(total);
    const rawW = new Float32Array(total);
    const elev = new Float32Array(total);
    const water = new Float32Array(total);
    const bio = new Float32Array(total);
    const crust = new Float32Array(total);
    const rBuf = new Float32Array(total);
    const gBuf = new Float32Array(total);
    const bBuf = new Float32Array(total);
    const nearestIdx = new Int16Array(total).fill(-1);
    const bestW = new Float32Array(total);

    const seaLevel = Number(epoch.sea_level_m || 0);
    const invSpan = (N - 1) / span;

    for (let ri = 0; ri < regions.length; ri += 1) {
      const reg = regions[ri];
      const hexR = Math.sqrt(Math.max(1000, Number(reg.area_m2 || 100000)) / 2.598076);
      const reach = hexR * 1.50;
      const gcx = (Number(reg.cx || 0) - x0World) * invSpan;
      const gcz = (Number(reg.cy || 0) - z0World) * invSpan;
      const radG = reach * invSpan;
      const gx0 = Math.max(0, Math.floor(gcx - radG));
      const gx1 = Math.min(N - 1, Math.ceil(gcx + radG));
      const gz0 = Math.max(0, Math.floor(gcz - radG));
      const gz1 = Math.min(N - 1, Math.ceil(gcz + radG));
      const rgb = lensRgb01(reg, lens, meta, seaLevel);
      const eVal = Number(reg.elevation_m || 0);
      const wVal = Number(reg.water_depth_m || 0);
      const bVal = Number(reg.biomass_total || 0);
      const cVal = Math.max(20, Number(reg.crust_m || 80));
      const invR = 1 / Math.max(0.5, radG);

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
          rawW[idx] += k;
          elev[idx] += eVal * k;
          water[idx] += wVal * k;
          bio[idx] += bVal * k;
          crust[idx] += cVal * k;
          rBuf[idx] += rgb[0] * k;
          gBuf[idx] += rgb[1] * k;
          bBuf[idx] += rgb[2] * k;
          if (k > bestW[idx]) {
            bestW[idx] = k;
            nearestIdx[idx] = ri;
          }
        }
      }
    }

    const step = span / (N - 1);
    const heightScale = span / 1450;
    let sumY = 0;
    let cntY = 0;
    for (let gz = 0; gz < N; gz += 1) {
      const wz = z0World + gz * step;
      const row = gz * N;
      for (let gx = 0; gx < N; gx += 1) {
        const idx = row + gx;
        const w0 = rawW[idx];
        if (w0 <= 0.0001) continue;
        const wx = x0World + gx * step;
        const invW = 1 / w0;
        const eNorm = elev[idx] * invW;
        const wdNorm = water[idx] * invW;
        const microRelief = (Math.sin(wx * 0.018 + wz * 0.013) * Math.cos(wz * 0.016 - wx * 0.011)) * 4.5;
        const visWd = visualDepth(wdNorm);
        const visEl = visualElev(eNorm - seaLevel);
        density[idx] = w0 + coastNoise(wx, wz) * Math.min(1, w0 * 2.0);
        elev[idx] = (visEl * 1.15 + microRelief - visWd * 4.2) * heightScale;
        water[idx] = visWd;
        if (density[idx] >= 0.31) { sumY += elev[idx]; cntY += 1; }
        bio[idx] *= invW;
        crust[idx] *= invW;
        rBuf[idx] *= invW;
        gBuf[idx] *= invW;
        bBuf[idx] *= invW;
      }
    }

    function sampleAt(wx, wz) {
      const fx = clamp((wx - x0World) * invSpan, 0, N - 1.001);
      const fz = clamp((wz - z0World) * invSpan, 0, N - 1.001);
      const gx = Math.floor(fx);
      const gz = Math.floor(fz);
      const tx = fx - gx;
      const tz = fz - gz;
      const i00 = gz * N + gx;
      const i10 = i00 + 1;
      const i01 = i00 + N;
      const i11 = i01 + 1;
      const lerp4 = arr =>
        (arr[i00] * (1 - tx) + arr[i10] * tx) * (1 - tz) +
        (arr[i01] * (1 - tx) + arr[i11] * tx) * tz;
      return {
        density: lerp4(density),
        y: lerp4(elev),
        waterDepth: lerp4(water),
        biomass: lerp4(bio),
        crust: lerp4(crust),
      };
    }

    const midY = cntY ? sumY / cntY : 0;
    return {
      N, span, cx, cz, midY, x0World, z0World, step, heightScale, seaLevel,
      thresh: 0.31, regions, density, elev, water, bio, crust,
      rBuf, gBuf, bBuf, nearestIdx, sampleAt, strataBandColor,
    };
  }

  C.terrainData = { buildField, strataBandColor };
})(window);
