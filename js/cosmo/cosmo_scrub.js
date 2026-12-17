"use strict";

// Long-Press Time Scrub ("その頃、ここは") + 2-Finger Pinch Zoom + Tap-to-Inspect Strata & Extant Traces.
(function (global) {
  const C = (global.CosmoViewer = global.CosmoViewer || {});
  const V = global.AgentpiaViewer;

  function formatYears(y) {
    const n = Number(y || 0);
    if (n >= 1e8) return (n / 1e8).toFixed(2) + "億年";
    if (n >= 1e4) return Math.round(n / 1e4) + "万年";
    return Math.round(n) + "年";
  }

  function renderRegionInspector(panelEl, reg, meta, epoch) {
    if (!panelEl) return;
    if (!reg) {
      panelEl.hidden = true;
      return;
    }
    panelEl.hidden = false;
    const strata = reg.strata || [];
    const traces = (meta.traces_index || []).filter(
      t => Number(t.integrity || 0) > 0 && (t.region_id === reg.region_id || (t.q === reg.q && t.r === reg.r))
    );
    const pops = Object.entries(reg.populations || {});
    const strataHtml = strata.length
      ? strata.slice().reverse().map(s => {
          const els = Object.entries(s.mass_by_element || {}).map(([k, v]) => V.esc(k) + ":" + Number(v).toFixed(1)).join(", ");
          const fos = (s.fossil_lineage_ids || []).length ? " 🐚[" + V.esc(s.fossil_lineage_ids.join(",")) + "]" : "";
          return (
            '<div class="cosmo-row"><strong>T' + V.esc(s.formed_tick) + "</strong> · 厚" +
            Number(s.thickness_m || 0).toFixed(2) + "m · 保存度" + Math.round(Number(s.integrity || 0) * 100) +
            "%<div class=\"cosmo-sub\">" + els + fos + "</div></div>"
          );
        }).join("")
      : '<div class="cosmo-sub">露出した岩盤（堆積層なし）</div>';

    const traceHtml = traces.length
      ? traces.slice(-6).reverse().map(t => {
          const ev = (t.summary_facts && t.summary_facts.event) || t.edge_kind;
          return (
            '<div class="cosmo-row"><span class="mono">T' + V.esc(t.tick) + "</span> " +
            V.esc(ev) + ' <span class="cosmo-sub">(' + V.esc(t.edge_kind) + " · 保存" +
            Math.round(Number(t.integrity || 0) * 100) + "%)</span></div>"
          );
        }).join("")
      : '<div class="cosmo-sub">現存する物理痕跡なし（風化・未形成）</div>';

    const metabJp = {
      photosynthesis: "光合成",
      chemosynthesis: "化学合成",
      heterotrophy: "従属栄養",
    };
    const bioHtml = pops.length
      ? pops.map(([lid, pop]) => {
          const ln = (meta.lineages || {})[lid] || {};
          const mLbl = metabJp[ln.metabolism] || ln.metabolism || "未知代謝";
          return '<span class="cosmo-pill">' + V.esc(lid) + "（" + V.esc(mLbl) + " · 群量 " + Number(pop).toFixed(2) + "）</span>";
        }).join("")
      : '<span class="cosmo-sub">生体なし</span>';

    const tags = [];
    if (Number(reg.biomass_total || 0) > 0.35) tags.push("🌿 原始生物コロニー（藻類マット・群生）");
    if (Number(reg.vent_flux_j || 0) >= 18) tags.push("🌋 熱水噴出孔（エネルギー源）");
    if (Number(reg.water_depth_m || 0) >= 0.35) tags.push("💧 原始水域");
    const tagHtml = tags.length ? '<div class="cosmo-row" style="color:#86efac;">' + V.esc(tags.join(" / ")) + "</div>" : "";

    panelEl.innerHTML =
      '<div class="cosmo-card-head"><strong>' + V.esc(reg.region_id) +
      '</strong> <span class="mono">(' + V.esc(reg.q) + "," + V.esc(reg.r) + ")</span>" +
      '<button type="button" class="cosmo-close" id="cosmoCloseCard">×</button></div>' +
      tagHtml +
      '<div class="cosmo-stats">' +
      "<span>標高 " + Number(reg.elevation_m || 0).toFixed(1) + "m</span>" +
      "<span>水深 " + Number(reg.water_depth_m || 0).toFixed(2) + "m</span>" +
      "<span>熱 " + Number(reg.thermal_j || 0).toFixed(1) + "J</span>" +
      (reg.insolation_01 !== undefined ? "<span>日射 " + Math.round(Number(reg.insolation_01) * 100) + "%</span>" : "") +
      "<span>歪み " + Number(reg.strain || 0).toFixed(2) + "</span>" +
      "</div>" +
      '<div class="cosmo-sec"><strong>現存生物</strong><div>' + bioHtml + "</div></div>" +
      '<div class="cosmo-sec"><strong>地層スタック（上→下）</strong>' + strataHtml + "</div>" +
      '<div class="cosmo-sec"><strong>現存する Trace（integrity &gt; 0）</strong>' + traceHtml + "</div>" +
      '<div class="cosmo-hint">💡 任意の土地を長押し＋左右スライドで「その頃、ここは」を遡れます（' +
      V.esc(epoch.epoch_key) + "）</div>";
    const closeBtn = panelEl.querySelector("#cosmoCloseCard");
    if (closeBtn) closeBtn.addEventListener("click", () => { panelEl.hidden = true; });
  }

  function bindCanvasInteractions(canvas, controller) {
    const pointers = new Map();
    let pressTimer = null;
    let primaryId = null;
    let startX = 0;
    let startY = 0;
    let movedFar = false;
    let baseEpochIdx = 0;
    let scrubGen = 0;
    let hitReg = null;
    let pinchDist = 0;
    let pinchMidX = 0;
    let pinchMidY = 0;

    function cancelTimer() {
      if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = null;
      }
    }

    function pinchMetrics() {
      const pts = Array.from(pointers.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      return {
        dist: Math.max(10, Math.hypot(dx, dy)),
        mx: (pts[0].x + pts[1].x) * 0.5,
        my: (pts[0].y + pts[1].y) * 0.5,
      };
    }

    canvas.addEventListener("pointerdown", ev => {
      if (ev.button !== 0 && ev.pointerType === "mouse") return;
      try { canvas.setPointerCapture(ev.pointerId); } catch (_e) { /* synthetic pointer */ }
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size >= 2) {
        cancelTimer();
        movedFar = true;
        if (controller.isScrubbing()) {
          scrubGen += 1;
          controller.endScrub(baseEpochIdx, scrubGen);
        }
        const m = pinchMetrics();
        pinchDist = m.dist;
        pinchMidX = m.mx;
        pinchMidY = m.my;
        return;
      }
      const rect = canvas.getBoundingClientRect();
      primaryId = ev.pointerId;
      startX = ev.clientX;
      startY = ev.clientY;
      movedFar = false;
      hitReg = controller.hitTest(ev.clientX - rect.left, ev.clientY - rect.top);
      baseEpochIdx = controller.getEpochIndex();
      cancelTimer();
      if (hitReg) {
        pressTimer = setTimeout(() => {
          if (pointers.size !== 1 || primaryId !== ev.pointerId) return;
          scrubGen += 1;
          controller.beginScrub(hitReg, scrubGen);
        }, 340);
      }
    });

    canvas.addEventListener("pointermove", ev => {
      if (!pointers.has(ev.pointerId)) return;
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size >= 2) {
        const m = pinchMetrics();
        if (pinchDist > 0) {
          const factor = Math.max(0.82, Math.min(1.22, m.dist / pinchDist));
          controller.zoomAt(factor, m.mx - pinchMidX, m.my - pinchMidY);
        }
        pinchDist = m.dist;
        pinchMidX = m.mx;
        pinchMidY = m.my;
        return;
      }
      if (ev.pointerId !== primaryId) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!controller.isScrubbing()) {
        const threshPx = ev.pointerType === "touch" ? 18 : 10;
        if (Math.hypot(dx, dy) > threshPx) {
          movedFar = true;
          cancelTimer();
          controller.panBy(dx, dy);
          startX = ev.clientX;
          startY = ev.clientY;
        }
        return;
      }
      const total = controller.getEpochCount();
      if (total <= 1) return;
      const stepPx = Math.max(10, Math.min(26, (canvas.clientWidth || 360) / Math.max(10, total)));
      const deltaIdx = Math.round(dx / stepPx);
      const nextIdx = Math.max(0, Math.min(total - 1, baseEpochIdx + deltaIdx));
      controller.scrubTo(nextIdx, scrubGen);
    });

    function endPointer(ev) {
      if (!pointers.has(ev.pointerId)) return;
      pointers.delete(ev.pointerId);
      cancelTimer();
      if (pointers.size === 1) {
        const [remId, pt] = pointers.entries().next().value;
        primaryId = remId;
        startX = pt.x;
        startY = pt.y;
        pinchDist = 0;
        return;
      }
      if (pointers.size > 1) return;
      pinchDist = 0;
      if (controller.isScrubbing()) {
        scrubGen += 1;
        controller.endScrub(baseEpochIdx, scrubGen);
        return;
      }
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      const tapMax = ev.pointerType === "touch" ? 20 : 10;
      if (!movedFar && dist <= tapMax) {
        const rect = canvas.getBoundingClientRect();
        const picked = hitReg || controller.hitTest(ev.clientX - rect.left, ev.clientY - rect.top);
        if (picked) controller.selectRegion(picked);
      }
      primaryId = null;
    }

    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);
    canvas.addEventListener("wheel", ev => {
      ev.preventDefault();
      controller.zoomAt(ev.deltaY < 0 ? 1.12 : 0.89, 0, 0);
    }, { passive: false });
  }

  C.scrub = { bindCanvasInteractions, renderRegionInspector, formatYears };
})(window);
