"use strict";

// Long-Press Time Scrub ("その頃、ここは") + Tap-to-Inspect Strata & Extant Traces (zero lore fabrication).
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

    const bioHtml = pops.length
      ? pops.map(([lid, pop]) => {
          const ln = (meta.lineages || {})[lid] || {};
          return '<span class="cosmo-pill">' + V.esc(lid) + " (" + V.esc(ln.metabolism || "?") + ": " + Number(pop).toFixed(2) + ")</span>";
        }).join("")
      : '<span class="cosmo-sub">生体なし</span>';

    panelEl.innerHTML =
      '<div class="cosmo-card-head"><strong>' + V.esc(reg.region_id) +
      '</strong> <span class="mono">(' + V.esc(reg.q) + "," + V.esc(reg.r) + ")</span>" +
      '<button type="button" class="cosmo-close" id="cosmoCloseCard">×</button></div>' +
      '<div class="cosmo-stats">' +
      "<span>標高 " + Number(reg.elevation_m || 0).toFixed(1) + "m</span>" +
      "<span>水深 " + Number(reg.water_depth_m || 0).toFixed(2) + "m</span>" +
      "<span>熱 " + Number(reg.thermal_j || 0).toFixed(1) + "J</span>" +
      "<span>歪み " + Number(reg.strain || 0).toFixed(2) + "</span>" +
      "</div>" +
      '<div class="cosmo-sec"><strong>現存生物</strong><div>' + bioHtml + "</div></div>" +
      '<div class="cosmo-sec"><strong>地層スタック（上→下）</strong>' + strataHtml + "</div>" +
      '<div class="cosmo-sec"><strong>現存する Trace（integrity &gt; 0）</strong>' + traceHtml + "</div>" +
      '<div class="cosmo-hint">💡 任意の土地を長押しして左右スライドすると「その頃、ここは」を遡れます（エポック ' +
      V.esc(epoch.epoch_key) + "）</div>";
    const closeBtn = panelEl.querySelector("#cosmoCloseCard");
    if (closeBtn) closeBtn.addEventListener("click", () => { panelEl.hidden = true; });
  }

  function bindCanvasInteractions(canvas, controller) {
    let pressTimer = null;
    let pointerDown = false;
    let startX = 0;
    let startY = 0;
    let baseEpochIdx = 0;
    let scrubGen = 0;
    let hitReg = null;

    function cancelTimer() {
      if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = null;
      }
    }

    canvas.addEventListener("pointerdown", ev => {
      if (ev.button !== 0 && ev.pointerType === "mouse") return;
      const rect = canvas.getBoundingClientRect();
      const sx = ev.clientX - rect.left;
      const sy = ev.clientY - rect.top;
      pointerDown = true;
      startX = ev.clientX;
      startY = ev.clientY;
      hitReg = controller.hitTest(sx, sy);
      baseEpochIdx = controller.getEpochIndex();
      cancelTimer();
      if (hitReg) {
        pressTimer = setTimeout(() => {
          if (!pointerDown) return;
          scrubGen += 1;
          controller.beginScrub(hitReg, scrubGen);
        }, 340);
      }
    });

    canvas.addEventListener("pointermove", ev => {
      if (!pointerDown) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!controller.isScrubbing()) {
        if (Math.hypot(dx, dy) > 10) {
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
      if (!pointerDown) return;
      pointerDown = false;
      cancelTimer();
      if (controller.isScrubbing()) {
        scrubGen += 1;
        controller.endScrub(baseEpochIdx, scrubGen);
        return;
      }
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (dist <= 10 && hitReg) {
        controller.selectRegion(hitReg);
      }
    }

    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);
    canvas.addEventListener("wheel", ev => {
      ev.preventDefault();
      controller.zoomBy(ev.deltaY < 0 ? 1.12 : 0.89);
    }, { passive: false });
  }

  C.scrub = { bindCanvasInteractions, renderRegionInspector, formatYears };
})(window);
