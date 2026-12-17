"use strict";

// Cosmogenesis Crisp Organic Field: smooth metaball junctions, geological contours & directional relief.
(function (global) {
  const C = (global.CosmoViewer = global.CosmoViewer || {});
  const fieldCanvas = document.createElement("canvas");
  let fieldCtx = null;
  let bufW = 0;
  let bufH = 0;
  let wBuf = null;
  let rBuf = null;
  let gBuf = null;
  let bBuf = null;
  let hBuf = null;
  let wdBuf = null;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function hslToRgb(h, s, l) {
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
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  function lensRgb(reg, lens, meta, seaLevel) {
    if (lens === "surface") {
      const elev = Number(reg.elevation_m || 0);
      const wd = Number(reg.water_depth_m || 0);
      const fe = Number((reg.surface && reg.surface.fe_mineral) || 0);
      const bio = Number(reg.biomass_total || 0);
      const therm = Number(reg.thermal_j || 0);
      if (wd >= 1.8) {
        const d = clamp((wd - 1.8) / 6.0, 0, 1);
        return [24 - d * 10, 92 - d * 34, 152 - d * 34];
      }
      if (wd >= 0.25) return bio > 0.4 ? [44, 146, 126] : [54, 154, 174];
      if (therm > 125) return [184, 78, 48];
      if (bio > 0.45) return [54, clamp(114 + bio * 18, 114, 174), 74];
      if (fe > 95) return [156, 90, 68];
      const h = clamp((elev - seaLevel + 20) / 140, 0, 1);
      return [118 + h * 72, 112 + h * 62, 94 + h * 68];
    }
    if (lens === "strata") {
      const hasFossil = (reg.strata || []).some(s => (s.fossil_lineage_ids || []).length > 0);
      if (hasFossil) return [204, 146, 62];
      const t = clamp(Number(reg.strata_count || 0) / 8, 0, 1);
      return [62 + t * 118, 58 + t * 86, 76 + t * 44];
    }
    if (lens === "chemistry") {
      const poly = Number((reg.surface && reg.surface.polymers) || 0);
      const mono = Number((reg.surface && reg.surface.monomers) || 0);
      const o2 = Number((reg.surface && reg.surface.oxygen_o2) || 0);
      return [
        clamp(36 + poly * 38 + mono * 14, 36, 240),
        clamp(50 + o2 * 18 + poly * 18, 50, 226),
        clamp(94 + mono * 22, 72, 238),
      ];
    }
    if (lens === "life") {
      const pops = Object.entries(reg.populations || {});
      if (!pops.length) return [38, 50, 68];
      pops.sort((a, b) => b[1] - a[1]);
      const lin = (meta.lineages || {})[pops[0][0]];
      const hue = lin && lin.traits ? Number(lin.traits.pigment_hue || 145) : 145;
      const light = clamp(0.36 + Math.min(1, pops[0][1] / 6) * 0.25, 0.36, 0.61);
      return hslToRgb(((hue % 360) + 360) % 360, 0.65, light);
    }
    const st = Number(reg.strain || 0);
    if (st >= 0.6) return [214, 108, 58];
    if (st <= -0.2) return [72, 114, 168];
    return [60, 84, 108];
  }

  function ensureBuffers(gw, gh) {
    if (bufW === gw && bufH === gh && wBuf) return;
    bufW = gw;
    bufH = gh;
    fieldCanvas.width = gw;
    fieldCanvas.height = gh;
    fieldCtx = fieldCanvas.getContext("2d");
    const n = gw * gh;
    wBuf = new Float32Array(n);
    rBuf = new Float32Array(n);
    gBuf = new Float32Array(n);
    bBuf = new Float32Array(n);
    hBuf = new Float32Array(n);
    wdBuf = new Float32Array(n);
  }

  function splatRegions(epoch, meta, lens, tr, gw, gh, worldToScreen) {
    const sxToGrid = gw / tr.w;
    const syToGrid = gh / tr.h;
    const seaLevel = Number(epoch.sea_level_m || 0);
    for (const reg of epoch.regions || []) {
      const hexR = Math.sqrt(Math.max(1000, Number(reg.area_m2 || 100000)) / 2.598076);
      const reachW = hexR * 1.54;
      const [scx, scy] = worldToScreen(reg.cx, reg.cy, tr);
      const gcx = scx * sxToGrid;
      const gcy = scy * syToGrid;
      const radGx = reachW * tr.scale * sxToGrid;
      const radGy = reachW * tr.scale * syToGrid;
      const x0 = Math.max(0, Math.floor(gcx - radGx));
      const x1 = Math.min(gw - 1, Math.ceil(gcx + radGx));
      const y0 = Math.max(0, Math.floor(gcy - radGy));
      const y1 = Math.min(gh - 1, Math.ceil(gcy + radGy));
      if (x1 < x0 || y1 < y0) continue;

      const rgb = lensRgb(reg, lens, meta, seaLevel);
      const elev = Number(reg.elevation_m || 0);
      const wd = Number(reg.water_depth_m || 0);
      const invRx = 1 / Math.max(0.5, radGx);
      const invRy = 1 / Math.max(0.5, radGy);
      for (let gy = y0; gy <= y1; gy += 1) {
        const ny = (gy - gcy) * invRy;
        const ny2 = ny * ny;
        const row = gy * gw;
        for (let gx = x0; gx <= x1; gx += 1) {
          const nx = (gx - gcx) * invRx;
          const u2 = nx * nx + ny2;
          if (u2 >= 1) continue;
          const k = (1 - u2) * (1 - u2);
          const idx = row + gx;
          wBuf[idx] += k;
          rBuf[idx] += rgb[0] * k;
          gBuf[idx] += rgb[1] * k;
          bBuf[idx] += rgb[2] * k;
          hBuf[idx] += elev * k;
          wdBuf[idx] += wd * k;
        }
      }
    }
  }

  function coastNoise(wx, wy) {
    const a = Math.sin(wx * 0.0068 + wy * 0.0034) * Math.cos(wy * 0.0061 - wx * 0.0042);
    const b = Math.sin(wx * 0.0155 - wy * 0.0128) * 0.5;
    const c = Math.cos(wx * 0.029 + wy * 0.024) * 0.22;
    return (a + b + c) * 0.055;
  }

  function renderOrganicField(ctx, epoch, meta, lens, tr, _byId, worldToScreen) {
    const aspect = tr.h / Math.max(1, tr.w);
    const gw = clamp(Math.round(Math.sqrt(110000 / Math.max(0.35, aspect))), 180, 380);
    const gh = clamp(Math.round(gw * aspect), 180, 460);
    ensureBuffers(gw, gh);
    wBuf.fill(0);
    rBuf.fill(0);
    gBuf.fill(0);
    bBuf.fill(0);
    hBuf.fill(0);
    wdBuf.fill(0);

    splatRegions(epoch, meta, lens, tr, gw, gh, worldToScreen);

    const img = fieldCtx.createImageData(gw, gh);
    const data = img.data;
    const invGx = tr.w / gw;
    const invGy = tr.h / gh;
    const isSurface = lens === "surface";

    for (let gy = 0; gy < gh; gy += 1) {
      const wy = tr.cy + ((gy + 0.5) * invGy - tr.h * 0.5) / tr.scale;
      const row = gy * gw;
      for (let gx = 0; gx < gw; gx += 1) {
        const idx = row + gx;
        const w0 = wBuf[idx];
        if (w0 <= 0.14) continue;
        const wx = tr.cx + ((gx + 0.5) * invGx - tr.w * 0.5) / tr.scale;
        const wEff = w0 + coastNoise(wx, wy) * Math.min(1, w0 * 2.0);
        if (wEff < 0.22) continue;

        const invW = 1 / Math.max(0.001, w0);
        let r = rBuf[idx] * invW;
        let g = gBuf[idx] * invW;
        let b = bBuf[idx] * invW;
        let alpha = 255;

        if (wEff < 0.31) {
          // Crisp translucent continental shelf fading into cosmic water
          const t = (wEff - 0.22) / 0.09;
          r = 24 + t * 18;
          g = 58 + t * 34;
          b = 92 + t * 44;
          alpha = Math.round(clamp(t * 145, 0, 145));
        } else if (wEff < 0.34) {
          // Anti-aliased crisp shoreline bevel
          const t = (wEff - 0.31) / 0.03;
          r = 42 * (1 - t) + r * 0.86 * t;
          g = 92 * (1 - t) + g * 0.90 * t;
          b = 136 * (1 - t) + b * 0.94 * t;
          alpha = Math.round(145 + t * 110);
        } else {
          const idxL = gx > 0 ? idx - 1 : idx;
          const idxU = gy > 0 ? idx - gw : idx;
          const hC = hBuf[idx] * invW;
          const hL = wBuf[idxL] > 0.2 ? hBuf[idxL] / wBuf[idxL] : hC;
          const hU = wBuf[idxU] > 0.2 ? hBuf[idxU] / wBuf[idxU] : hC;
          const shade = clamp(1.0 + ((hC - hL) + (hC - hU)) * 0.028, 0.78, 1.22);
          const grain = 1.0 + Math.sin(wx * 0.041 + wy * 0.037) * 0.022;
          const contourBand = Math.abs(((hC % 24) + 24) % 24 - 12);
          const contour = isSurface && contourBand < 0.9 ? 0.94 : 1.0;
          const mult = shade * grain * contour;
          r *= mult;
          g *= mult;
          b *= mult;
          if (isSurface) {
            const wd = wdBuf[idx] * invW;
            if (wd > 0.20 && wd < 1.55) {
              const shore = 1 - Math.abs(wd - 0.72) / 0.85;
              r += 14 * shore;
              g += 28 * shore;
              b += 26 * shore;
            }
          }
        }
        const p = idx * 4;
        data[p] = clamp(Math.round(r), 0, 255);
        data[p + 1] = clamp(Math.round(g), 0, 255);
        data[p + 2] = clamp(Math.round(b), 0, 255);
        data[p + 3] = alpha;
      }
    }
    fieldCtx.putImageData(img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(fieldCanvas, 0, 0, tr.w, tr.h);
    ctx.restore();
  }

  C.field = { renderOrganicField };
})(window);
