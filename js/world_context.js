"use strict";

// World View UI state, context coordinator, hover tooltips, and cross-tab selection synchronization.
(function (global) {
  const V = global.AgentpiaViewer;
  const I = V.worldInterpolation;
  const H = V.worldHistory;

  const worldUI = {
    day: 1,
    minuteOfDay: 525, // 08:45 default intraday timestamp
    timer: null,
    rafId: null,
    lastFrameMs: 0,
    selectedLocation: null,
    selectedActivity: null,
    selectionKind: "agent",
    zoom: 1,
    panX: 0,
    panY: 0,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragPanX: 0,
    dragPanY: 0,
    lastWorldId: null,
  };

  function worldEl(id) {
    return document.getElementById(id);
  }

  function buildWorldContext() {
    return H.projectWorldState(worldUI.day, worldUI.minuteOfDay);
  }

  function positionTooltip(el, e) {
    el.hidden = false;
    const r = el.getBoundingClientRect();
    el.style.left = Math.max(5, Math.min(e.clientX + 12, window.innerWidth - r.width - 6)) + "px";
    el.style.top = Math.max(5, Math.min(e.clientY + 12, window.innerHeight - r.height - 6)) + "px";
  }

  function showTooltip(p, e, isGhost) {
    const el = worldEl("worldTooltip");
    if (!el) return;
    const a = p.a;
    let locLine;
    if (isGhost && p.last_confirmed) {
      locLine =
        '<div><span class="badge warn">最終確認地点（残像）</span> ' +
        V.esc(p.last_confirmed_loc?.name || p.last_confirmed.location_id || "座標指定") +
        " " + V.esc(V.fmtCoord(p.last_confirmed.x, p.last_confirmed.y)) +
        '</div><div class="muted">最終確認: ' + V.esc(p.last_confirmed.observed_at || "—") +
        " / 当日状態: " + V.esc(p.reason) + "</div>";
    } else if (p.intradayState === "moving" && p.activeMovement) {
      locLine =
        '<div><span class="badge ok">移動中</span> → <strong>' +
        V.esc(p.destinationLoc?.name || p.activeMovement.to_location_id || "目的地") +
        "</strong>（到着予定 " + V.esc(I.formatMinuteHHMM(p.etaMinute)) + "）</div>" +
        (p.currentActivityName ? '<div class="muted">目的行動: ' + V.esc(p.currentActivityName) + "</div>" : "") +
        '<div class="mono" style="color:#93c5fd;">現在座標: ' + V.esc(V.fmtCoord(p.x, p.y)) + "</div>";
    } else {
      locLine =
        "<div>" + V.esc(p.reason) + " · " + V.esc(p.location?.name || (p.x !== null ? "自由座標" : "場所不明")) + "</div>" +
        (p.currentActivityName ? '<div class="muted">現在の行動: ' + V.esc(p.currentActivityName) + "</div>" : "") +
        '<div class="mono" style="color:#93c5fd;">座標: ' + V.esc(V.fmtCoord(p.x, p.y)) +
        " (" + V.esc(H.PRECISION_JP[p.precision] || p.precision) + ")</div>";
    }
    el.innerHTML =
      "<strong>" + V.esc(a.name) + "</strong><div>" + V.esc(a.position_name || "役職不明") + "</div>" +
      locLine +
      "<div>活力 " + V.esc(a.vitality ?? "—") + " / 気分 " + V.esc(a.fulfillment?.mood ?? "—") + "</div>";
    positionTooltip(el, e);
  }

  function showLocTooltip(loc, popCount, ghostCount, e) {
    const el = worldEl("worldTooltip");
    if (!el) return;
    el.innerHTML =
      "<strong>" + V.esc(loc.name) + "</strong><div>" +
      V.esc(loc.kind === "private" ? "住居" : "公共施設") + (loc.active === false ? "（廃止済）" : "") + "</div>" +
      '<div class="mono" style="color:#93c5fd;">中心座標: ' + V.esc(V.fmtCoord(loc.x, loc.y)) +
      " / サイズ: " + V.esc(loc.width ?? "—") + "×" + V.esc(loc.height ?? "—") + "</div>" +
      "<div>当日確定滞在: " + popCount + "人" + (ghostCount ? " / 最終確認残像: " + ghostCount + "人" : "") + "</div>";
    positionTooltip(el, e);
  }

  function openGodWithSpatial(op, targetId, defaultVal, defaultSubKey) {
    document.querySelector('[data-tab="godTab"]')?.click();
    const opSel = document.getElementById("godOpSelect");
    if (opSel) {
      opSel.value = op;
      if (V.populateGodTargets) V.populateGodTargets();
    }
    const tgtSel = document.getElementById("godTargetSelect");
    if (tgtSel && targetId) tgtSel.value = targetId;
    const subInput = document.getElementById("godSubKeyInput");
    if (subInput && defaultSubKey !== undefined) subInput.value = defaultSubKey;
    const valInput = document.getElementById("godValueInput");
    if (valInput && defaultVal !== undefined) valInput.value = defaultVal;
  }

  function selectAgent(p) {
    worldUI.selectionKind = "agent";
    V.state.selectedAgentName = p.a.name;
    V.state.selectedNodeId = p.a.id;
    worldUI.selectedLocation = null;
    worldUI.selectedActivity = null;
    if (V.worldView) V.worldView.render();
    if (V.renderAgentsTable) V.renderAgentsTable();
    if (V.renderAgentDetail) V.renderAgentDetail();
    if (V.renderGraph) V.renderGraph();
    if (V.renderNodeInspector) V.renderNodeInspector();
  }

  function selectLocation(l) {
    worldUI.selectionKind = "location";
    worldUI.selectedLocation = l.id;
    worldUI.selectedActivity = null;
    V.state.selectedNodeId = l.id;
    if (V.worldView) V.worldView.render();
    if (V.renderGraph) V.renderGraph();
    if (V.renderNodeInspector) V.renderNodeInspector();
  }

  function selectActivity(a) {
    worldUI.selectionKind = "activity";
    worldUI.selectedActivity = a.id;
    V.state.selectedNodeId = a.id;
    if (V.worldView) V.worldView.render();
    if (V.renderGraph) V.renderGraph();
    if (V.renderNodeInspector) V.renderNodeInspector();
  }

  function renderWorldDetail(ctx) {
    if (V.worldDetailPanel) V.worldDetailPanel.renderWorldDetail(ctx);
  }

  V.worldContext = {
    worldUI,
    TYPE_JP: H.TYPE_JP,
    worldEl,
    worldColor: H.worldColor,
    worldShort: H.worldShort,
    worldDays: H.worldDays,
    formatMinuteHHMM: I.formatMinuteHHMM,
    buildWorldContext,
    showTooltip,
    showLocTooltip,
    openGodWithSpatial,
    selectAgent,
    selectLocation,
    selectActivity,
    renderWorldDetail,
  };
})(window);
