"use strict";

// Cosmogenesis HiDPI Canvas Orchestrator: camera framing, overlays & organic focus ring.
(function (global) {
  const C = (global.CosmoViewer = global.CosmoViewer || {});

  function computeTransform(canvas, epoch, cam) {
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 520;
    const bbox = (epoch && epoch.extent && epoch.extent.bbox) || { min_x: -600, max_x: 600, min_y: -600, max_y: 600 };
    const spanX = Math.max(400, bbox.max_x - bbox.min_x);
    const spanY = Math.max(400, bbox.max_y - bbox.min_y);
    const padY = w < 650 ? 0.56 : 0.72;
    const fitScale = Math.min((w * 0.84) / spanX, (h * padY) / spanY);
    const cx = (bbox.min_x + bbox.max_x) * 0.5;
    const cy = (bbox.min_y + bbox.max_y) * 0.5;
    if (!cam.locked) {
      cam.cx = cam.hasInit ? cam.cx + (cx - cam.cx) * 0.32 : cx;
      cam.cy = cam.hasInit ? cam.cy + (cy - cam.cy) * 0.32 : cy;
      cam.scale = cam.hasInit ? cam.scale + (fitScale * cam.zoom - cam.scale) * 0.32 : fitScale * cam.zoom;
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
    const maxR = Math.sqrt(Math.max(1, Number((best && best.area_m2) || 100000)) / 2.2);
    return best && bestD2 <= maxR * maxR ? best : null;
  }

  function renderFrame(canvas, epoch, meta, uiState) {
    if (!canvas || !epoch) return null;
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    const cw = Math.max(240, canvas.clientWidth || 800);
    const ch = Math.max(240, canvas.clientHeight || 520);
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const grad = ctx.createRadialGradient(cw * 0.5, ch * 0.45, 30, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.78);
    grad.addColorStop(0, "#142236");
    grad.addColorStop(1, "#070c16");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    const tr = computeTransform(canvas, epoch, uiState.cam);
    const byId = new Map();
    for (const reg of epoch.regions || []) byId.set(reg.region_id, reg);

    if (C.field) C.field.renderOrganicField(ctx, epoch, meta, uiState.lens, tr, byId, worldToScreen);

    for (const reg of epoch.regions || []) {
      const [scx, scy] = worldToScreen(reg.cx, reg.cy, tr);
      if (uiState.lens === "space" && reg.poly && reg.poly.length >= 3) {
        ctx.beginPath();
        for (let i = 0; i < reg.poly.length; i += 1) {
          const [sx, sy] = worldToScreen(reg.poly[i][0], reg.poly[i][1], tr);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.strokeStyle = "rgba(190, 220, 255, 0.16)";
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      if (Number(reg.vent_flux_j || 0) >= 18 && (uiState.lens === "surface" || uiState.lens === "chemistry")) {
        const vr = Math.max(3.5, tr.scale * 34);
        const vg = ctx.createRadialGradient(scx, scy, 0.5, scx, scy, vr);
        vg.addColorStop(0, "rgba(255, 198, 108, 0.9)");
        vg.addColorStop(1, "rgba(255, 120, 48, 0)");
        ctx.fillStyle = vg;
        ctx.beginPath();
        ctx.arc(scx, scy, vr, 0, Math.PI * 2);
        ctx.fill();
      }
      if (uiState.lens === "strata" && Number(reg.strata_count || 0) > 0) {
        ctx.beginPath();
        ctx.arc(scx, scy, Math.max(3, Math.min(12, Number(reg.strata_count) * 1.7)), 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(252, 224, 146, 0.85)";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      if (uiState.lens === "life" && Number(reg.biomass_total || 0) > 0.15) {
        ctx.beginPath();
        ctx.arc(scx, scy, Math.max(3, Math.min(13, Number(reg.biomass_total) * 2.0)), 0, Math.PI * 2);
        ctx.fillStyle = "rgba(235, 255, 215, 0.72)";
        ctx.fill();
      }
    }

    if (uiState.lens === "space") {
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
        ctx.strokeStyle = "#ff7854";
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    }

    const focus = uiState.scrubFocus || uiState.selectedRegion;
    if (focus) {
      const target = uiState.scrubMode === "region" && focus.region_id
        ? (byId.get(focus.region_id) || null)
        : ((epoch.regions || []).find(r => r.q === focus.q && r.r === focus.r) || null);
      const fx = target ? target.cx : focus.cx;
      const fy = target ? target.cy : focus.cy;
      const [sx, sy] = worldToScreen(fx, fy, tr);
      const rad = target ? Math.max(12, Math.sqrt(Number(target.area_m2 || 100000) / 2.6) * tr.scale * 0.92) : 14;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, Math.PI * 2);
      if (!target && uiState.scrubActive) ctx.setLineDash([4, 4]);
      ctx.strokeStyle = uiState.scrubActive ? "#ffd166" : "#7dd3fc";
      ctx.lineWidth = uiState.scrubActive ? 2.8 : 2.1;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    return tr;
  }

  C.renderer = { renderFrame, hitTestRegion, worldToScreen };
})(window);
