"use strict";

// Cosmogenesis HiDPI Canvas Renderer: dynamic self-sizing hex manifold + 5 Observation Lenses.
(function (global) {
  const C = (global.CosmoViewer = global.CosmoViewer || {});

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function surfaceColor(reg, seaLevel) {
    const elev = Number(reg.elevation_m || 0);
    const wd = Number(reg.water_depth_m || 0);
    const fe = Number((reg.surface && reg.surface.fe_mineral) || 0);
    const bio = Number(reg.biomass_total || 0);
    const therm = Number(reg.thermal_j || 0);
    if (wd >= 1.8) {
      const d = clamp((wd - 1.8) / 6.0, 0, 1);
      return "rgb(" + Math.round(28 - d * 14) + "," + Math.round(92 - d * 36) + "," + Math.round(145 - d * 35) + ")";
    }
    if (wd >= 0.25) {
      return bio > 0.4 ? "#2e8b7a" : "#3b97a8";
    }
    if (therm > 125) return "#b84b2e";
    if (bio > 0.6) {
      const g = Math.round(clamp(108 + bio * 18, 108, 172));
      return "rgb(56," + g + ",72)";
    }
    if (fe > 95) return "#9d5642";
    const h = clamp((elev - seaLevel + 20) / 140, 0, 1);
    const r = Math.round(118 + h * 72);
    const g = Math.round(112 + h * 62);
    const b = Math.round(92 + h * 68);
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  function lensFill(reg, lens, meta, seaLevel) {
    if (lens === "surface") return surfaceColor(reg, seaLevel);
    if (lens === "strata") {
      const cnt = Number(reg.strata_count || 0);
      const hasFossil = (reg.strata || []).some(s => (s.fossil_lineage_ids || []).length > 0);
      if (hasFossil) return "#c78f3c";
      const t = clamp(cnt / 8, 0, 1);
      return "rgb(" + Math.round(62 + t * 120) + "," + Math.round(58 + t * 88) + "," + Math.round(74 + t * 44) + ")";
    }
    if (lens === "chemistry") {
      const poly = Number((reg.surface && reg.surface.polymers) || 0);
      const mono = Number((reg.surface && reg.surface.monomers) || 0);
      const o2 = Number((reg.surface && reg.surface.oxygen_o2) || 0);
      const r = Math.round(clamp(35 + poly * 38 + mono * 14, 35, 240));
      const g = Math.round(clamp(48 + o2 * 18 + poly * 18, 48, 225));
      const b = Math.round(clamp(92 + mono * 22, 70, 235));
      return "rgb(" + r + "," + g + "," + b + ")";
    }
    if (lens === "life") {
      const pops = Object.entries(reg.populations || {});
      if (!pops.length) return "#273142";
      pops.sort((a, b) => b[1] - a[1]);
      const topId = pops[0][0];
      const lin = (meta.lineages || {})[topId];
      const hue = lin && lin.traits ? Number(lin.traits.pigment_hue || 145) : 145;
      const light = Math.round(clamp(34 + Math.min(1, pops[0][1] / 6) * 28, 34, 64));
      return "hsl(" + hue + ",64%," + light + "%)";
    }
    // space lens: strain & expansion/contraction stress
    const st = Number(reg.strain || 0);
    if (st >= 0.6) return "#d96b38";
    if (st <= -0.2) return "#4a6fa5";
    return "#3d5368";
  }

  function computeTransform(canvas, epoch, cam) {
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 520;
    const bbox = (epoch && epoch.extent && epoch.extent.bbox) || { min_x: -600, max_x: 600, min_y: -600, max_y: 600 };
    const spanX = Math.max(400, bbox.max_x - bbox.min_x);
    const spanY = Math.max(400, bbox.max_y - bbox.min_y);
    const fitScale = Math.min((w * 0.78) / spanX, (h * 0.72) / spanY);
    const cx = (bbox.min_x + bbox.max_x) * 0.5;
    const cy = (bbox.min_y + bbox.max_y) * 0.5;
    if (!cam.locked) {
      cam.cx = cam.hasInit ? cam.cx + (cx - cam.cx) * 0.28 : cx;
      cam.cy = cam.hasInit ? cam.cy + (cy - cam.cy) * 0.28 : cy;
      cam.scale = cam.hasInit ? cam.scale + (fitScale * cam.zoom - cam.scale) * 0.28 : fitScale * cam.zoom;
      cam.hasInit = true;
    }
    return { w, h, cx: cam.cx, cy: cam.cy, scale: cam.scale };
  }

  function worldToScreen(x, y, tr) {
    return [tr.w * 0.5 + (x - tr.cx) * tr.scale, tr.h * 0.5 + (y - tr.cy) * tr.scale];
  }

  function screenToWorld(sx, sy, tr) {
    return [tr.cx + (sx - tr.w * 0.5) / tr.scale, tr.cy + (sy - tr.h * 0.5) / tr.scale];
  }

  function hitTestRegion(sx, sy, epoch, tr) {
    if (!epoch || !epoch.regions) return null;
    const [wx, wy] = screenToWorld(sx, sy, tr);
    let best = null;
    let bestD2 = Infinity;
    for (const reg of epoch.regions) {
      const dx = wx - Number(reg.cx || 0);
      const dy = wy - Number(reg.cy || 0);
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = reg;
      }
    }
    const maxR = Math.sqrt(Math.max(1, Number((best && best.area_m2) || 100000)) / 2.4);
    return best && bestD2 <= maxR * maxR ? best : null;
  }

  function renderFrame(canvas, epoch, meta, uiState) {
    if (!canvas || !epoch) return null;
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    const cw = Math.max(300, canvas.clientWidth || 800);
    const ch = Math.max(260, canvas.clientHeight || 520);
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Deep cosmic backdrop
    const grad = ctx.createRadialGradient(cw * 0.5, ch * 0.45, 40, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.75);
    grad.addColorStop(0, "#182436");
    grad.addColorStop(1, "#090e18");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    const tr = computeTransform(canvas, epoch, uiState.cam);
    const seaLevel = Number(epoch.sea_level_m || 0);
    const byId = new Map();
    for (const reg of epoch.regions || []) byId.set(reg.region_id, reg);

    // Draw regions (exact non-overlapping hex polygons)
    for (const reg of epoch.regions || []) {
      const poly = reg.poly || [];
      if (poly.length < 3) continue;
      ctx.beginPath();
      for (let i = 0; i < poly.length; i += 1) {
        const [sx, sy] = worldToScreen(poly[i][0], poly[i][1], tr);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fillStyle = lensFill(reg, uiState.lens, meta, seaLevel);
      ctx.fill();
      ctx.lineWidth = Math.max(0.8, tr.scale * 3.5);
      ctx.strokeStyle = "rgba(12, 18, 28, 0.55)";
      ctx.stroke();

      const [scx, scy] = worldToScreen(reg.cx, reg.cy, tr);
      if (Number(reg.vent_flux_j || 0) >= 18 && (uiState.lens === "surface" || uiState.lens === "chemistry")) {
        ctx.beginPath();
        ctx.arc(scx, scy, Math.max(2.5, tr.scale * 28), 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 168, 76, 0.75)";
        ctx.fill();
      }
      if (uiState.lens === "strata" && Number(reg.strata_count || 0) > 0) {
        ctx.beginPath();
        ctx.arc(scx, scy, Math.max(3, Math.min(14, Number(reg.strata_count) * 1.9)), 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(248, 224, 152, 0.85)";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      if (uiState.lens === "life" && Number(reg.biomass_total || 0) > 0.15) {
        ctx.beginPath();
        ctx.arc(scx, scy, Math.max(3, Math.min(15, Number(reg.biomass_total) * 2.2)), 0, Math.PI * 2);
        ctx.fillStyle = "rgba(240, 255, 220, 0.78)";
        ctx.fill();
      }
    }

    // Draw open tectonic rifts: glowing orange on Space lens, subtle dark canyon crease on Surface
    if (uiState.lens === "space" || uiState.lens === "surface") {
      for (const lk of epoch.links || []) {
        if (!lk.rift_open) continue;
        const ra = byId.get(lk.a);
        const rb = byId.get(lk.b);
        if (!ra || !rb) continue;
        const [ax, ay] = worldToScreen(ra.cx, ra.cy, tr);
        const [bx, by] = worldToScreen(rb.cx, rb.cy, tr);
        const mx = (ax + bx) * 0.5;
        const my = (ay + by) * 0.5;
        const nx = -(by - ay) * 0.34;
        const ny = (bx - ax) * 0.34;
        ctx.beginPath();
        ctx.moveTo(mx - nx, my - ny);
        ctx.lineTo(mx + nx, my + ny);
        ctx.strokeStyle = uiState.lens === "space" ? "#ff6b4a" : "rgba(8, 12, 22, 0.58)";
        ctx.lineWidth = uiState.lens === "space" ? 2.4 : 1.6;
        ctx.stroke();
      }
    }

    // Highlight selected or long-press scrubbed region / coordinate
    const focus = uiState.scrubFocus || uiState.selectedRegion;
    if (focus) {
      let target = null;
      if (uiState.scrubMode === "region" && focus.region_id) {
        target = byId.get(focus.region_id) || null;
      } else {
        target = (epoch.regions || []).find(r => r.q === focus.q && r.r === focus.r) || null;
      }
      if (target && target.poly) {
        ctx.beginPath();
        for (let i = 0; i < target.poly.length; i += 1) {
          const [sx, sy] = worldToScreen(target.poly[i][0], target.poly[i][1], tr);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.strokeStyle = uiState.scrubActive ? "#ffd166" : "#7dd3fc";
        ctx.lineWidth = uiState.scrubActive ? 3.2 : 2.2;
        ctx.stroke();
      } else if (uiState.scrubActive) {
        const [sx, sy] = worldToScreen(focus.cx, focus.cy, tr);
        ctx.beginPath();
        ctx.arc(sx, sy, 14, 0, Math.PI * 2);
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = "#ffd166";
        ctx.lineWidth = 2.0;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    return tr;
  }

  C.renderer = { renderFrame, hitTestRegion, worldToScreen };
})(window);
