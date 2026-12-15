"use strict";

// Dynamic World View layer: residents, movement route overlays, weather effects, and HUD/sidebar panels.
(function (global) {
  const V = global.AgentpiaViewer;
  const C = V.worldContext;
  const I = V.worldInterpolation;
  const S = V.worldStaticLayer;
  const { worldUI, TYPE_JP, worldEl, worldColor, worldShort } = C;
  const attr = V.esc;

  function drawWeatherOverlay(env, minX, minY, w, h, ctx) {
    if (V.worldAtmosphere) {
      return V.worldAtmosphere.drawAtmosphereOverlay(env, minX, minY, w, h, ctx);
    }
    return "";
  }

  function personArt(p, x, y, ghost = false, walkPhase = 0, eq = null) {
    const id = attr(p.a.id);
    const name = attr(p.a.name);
    const sel = worldUI.selectionKind === "agent" && V.state.selectedAgentName === p.a.name;
    const coats = ["#527e9d", "#b7654e", "#6a8a4f", "#8974a5", "#b28a43"];
    const baseCoat = coats[S.hashArt(p.a.id) % coats.length];
    const coat = V.worldResidentCard ? V.worldResidentCard.getOutfitColor(eq, baseCoat) : baseCoat;
    const hairs = ["#634937", "#413b36", "#8b593b", "#a37d50"];
    const hair = hairs[S.hashArt(p.a.id + "hair") % hairs.length];
    const isMoving = !ghost && p.intradayState === "moving";
    const swing = isMoving ? Math.sin(walkPhase) * 3.5 : 0;
    const bob = isMoving ? Math.abs(Math.cos(walkPhase)) * 1.4 : 0;
    const flip = isMoving && p.facingLeft ? "scale(-1 1)" : "";
    let s =
      `<g class="world-person" data-person="${id}" ${ghost ? 'data-ghost="1" opacity=".53"' : ""} ` +
      `role="button" tabindex="0" aria-label="${name}${ghost ? "（最終確認地点）" : isMoving ? "（移動中）" : ""}" ` +
      `transform="translate(${x.toFixed(2)} ${(y - bob).toFixed(2)})">` +
      '<rect x="-14" y="-32" width="28" height="37" rx="7" fill="transparent"/>';
    if (sel || ghost || isMoving) {
      s +=
        `<ellipse cy="${(1 + bob).toFixed(2)}" rx="13" ry="6" fill="${sel ? "#f8e6a4" : "none"}" ` +
        `stroke="${sel ? "#fff9dd" : isMoving ? "#7dd3fc" : "#fff"}" stroke-width="1.6" ${ghost ? 'stroke-dasharray="3 2"' : ""}/>`;
    }
    s += `<ellipse cy="${(1 + bob).toFixed(2)}" rx="8" ry="3" fill="#3f4931" opacity=".28"/><g transform="${flip}">`;
    s += `<path d="M${(-4 + swing).toFixed(1)} -5l${(swing * 0.5).toFixed(1)} 5M${(4 - swing).toFixed(1)} -5l${(-swing * 0.5).toFixed(1)} 5" stroke="#554a42" stroke-width="4" stroke-linecap="round"/>`;
    s += `<path d="M-7 -14q7 -5 14 0l2 9h-18z" fill="${coat}" stroke="#574f40" stroke-width="1"/>`;
    s += `<path d="M-7 -13l${(-4 - swing * 0.4).toFixed(1)} 6M7 -13l${(4 + swing * 0.4).toFixed(1)} 6" stroke="#d3a982" stroke-width="3" stroke-linecap="round"/>`;
    s += `<circle cx="0" cy="-21" r="8" fill="#edc6a2" stroke="#82654d" stroke-width=".8"/><path d="M-8 -21Q-10 -33 0 -32Q10 -32 8 -21L4 -25 -2 -23 -5 -25Z" fill="${hair}"/><circle cx="-2.8" cy="-20" r=".8" fill="#47382e"/><circle cx="2.8" cy="-20" r=".8" fill="#47382e"/><path d="M-2 -17q2 1.3 4 0" stroke="#ae7b68" stroke-width=".8" fill="none"/>`;
    if (V.worldResidentCard && eq) {
      s += V.worldResidentCard.renderPersonEquipmentSvg(eq, swing);
    }
    s += "</g>";
    if (sel || isMoving) {
      s +=
        `<text x="0" y="${(13 + bob).toFixed(1)}" font-size="9.5" font-weight="700" text-anchor="middle" fill="#38462e" stroke="#f6edce" stroke-width="3" paint-order="stroke">` +
        `${attr(worldShort(p.a.name.split(/\s+/)[0], 12))}${ghost ? " ?" : ""}</text>`;
    }
    return s + "</g>";
  }

  function drawMovementRoutes(ctx, layerEnabled) {
    if (!layerEnabled("routes") || !ctx.dayMovements?.length) return "";
    let s = "";
    for (const mv of ctx.dayMovements) {
      if (!Array.isArray(mv.path) || mv.path.length < 2) continue;
      if (mv.status !== "completed" && mv.status !== "started") continue;
      const isSel =
        worldUI.selectionKind === "agent" &&
        ctx.placements.get(mv.agent_id)?.a?.name === V.state.selectedAgentName;
      const isActiveNow =
        ctx.minute >= Number(mv.start_minute ?? 0) && ctx.minute <= Number(mv.end_minute ?? 0);
      if (!isSel && !isActiveNow) continue;
      const col = worldColor(mv.agent_id);
      const pts = mv.path.map(p => `${p[0]},${p[1]}`).join(" ");
      s += `<polyline points="${pts}" fill="none" stroke="${isSel ? "#fffbeb" : col}" stroke-width="${isSel ? 3.2 : 2.2}" stroke-opacity="${isSel ? 0.9 : 0.65}" stroke-dasharray="6 4" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`;
      const endPt = mv.path[mv.path.length - 1];
      s += `<circle cx="${endPt[0]}" cy="${endPt[1]}" r="${isSel ? 4.2 : 3}" fill="${col}" stroke="#1c2b26" stroke-width="1.2" pointer-events="none"/>`;
    }
    return s;
  }

  function buildDynamicLayerMarkup(ctx, layerEnabled) {
    let s = (V.worldSpeechAndHistory ? V.worldSpeechAndHistory.buildMicroclimateOverlayMarkup(ctx) : "") + drawMovementRoutes(ctx, layerEnabled);
    const walkPhase = Number(ctx.minute || 0) * 0.55;
    const passes = [
      [true, layerEnabled("last_confirmed")],
      [false, layerEnabled("confirmed")],
    ];
    const speakerCoords = new Map();
    for (const [ghost, enabled] of passes) {
      if (!enabled) continue;
      const groups = new Map();
      for (const p of ctx.placements.values()) {
        const pos = ghost ? (p.x === null ? p.last_confirmed : null) : p;
        if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) continue;
        const key = p.intradayState === "moving" ? "mv:" + p.a.id : pos.x + "," + pos.y;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push({ p, pos });
      }
      for (const arr of groups.values()) {
        arr.forEach(({ p, pos }, i) => {
          const dx = arr.length > 1 ? (i - (arr.length - 1) / 2) * 38 : 0;
          const dy = arr.length > 1 ? 14 : 0;
          if (dx || dy) {
            s += `<path d="M${pos.x} ${pos.y}L${pos.x + dx} ${pos.y + dy}" stroke="#536549" stroke-opacity=".65" stroke-width="1" stroke-dasharray="2 2"/><circle cx="${pos.x}" cy="${pos.y}" r="2.4" fill="#fff1c7" stroke="#51613f"/>`;
          }
          if (!ghost) speakerCoords.set(p.a.name, { x: pos.x + dx, y: pos.y + dy });
          const eq = ctx.spSnap?.agents?.[p.a.id]?.equipment || null;
          s += personArt(p, pos.x + dx, pos.y + dy, ghost, walkPhase + i * 1.1, eq);
        });
      }
    }
    if (V.worldSpeechAndHistory) {
      s += V.worldSpeechAndHistory.buildSpeechBubblesMarkup(ctx, speakerCoords);
    }
    return s;
  }

  function updateIntradayHud(ctx, includeEmptySummary) {
    const dayLabel = worldEl("worldDayLabel");
    if (dayLabel) {
      dayLabel.textContent =
        (V.currentTimeKey() || "") +
        " / D" +
        worldUI.day +
        (ctx.hasMovements ? " " + I.formatMinuteHHMM(worldUI.minuteOfDay) : "");
    }
    const clockEl = worldEl("worldTimeClock");
    const minSlider = worldEl("worldMinuteSlider");
    const mvSumEl = worldEl("worldMovementSummary");
    if (clockEl) clockEl.textContent = ctx.hasMovements ? I.formatMinuteHHMM(worldUI.minuteOfDay) : "日別固定";
    if (minSlider) {
      if (includeEmptySummary) minSlider.disabled = !ctx.hasMovements;
      minSlider.value = String(Math.floor(worldUI.minuteOfDay));
    }
    if (mvSumEl && (ctx.hasMovements || includeEmptySummary)) {
      const { movingNow, blockedCount } = I.summarizeDayMovements(ctx);
      mvSumEl.textContent = ctx.hasMovements
        ? "当日移動 " + ctx.dayMovements.length + "件 · 現在移動中 " + movingNow + "人" + (blockedCount ? " · 不通/取消 " + blockedCount + "件" : "")
        : "この日に経路記録なし（日別確定位置を表示・架空移動は補間しません）";
    }
  }

  function updateSpatialHeader(ctx) {
    const badge = worldEl("worldSpatialBadge");
    const sub = worldEl("worldSpatialSubtitle");
    const csInfo = worldEl("worldCoordSysInfo");
    if (ctx.hasSpatial) {
      const spMeta = V.state.bundle.spatial || {};
      const cs = ctx.spSnap.coordinate_system || {};
      const b = cs.bounds || {};
      const bMinX = Number(b.min_x ?? 0);
      const bMaxX = Number(b.max_x ?? b.width ?? 1000);
      const bMinY = Number(b.min_y ?? 0);
      const bMaxY = Number(b.max_y ?? b.height ?? 600);
      const csId = cs.id || cs.name || "world_xy_v1";
      const isPostHoc = spMeta.layout_method === "post_hoc_migration_v1";
      if (badge) {
        badge.className = "badge " + (isPostHoc ? "warn" : "ok");
        badge.textContent = isPostHoc ? "事後移行座標 (" + csId + ")" : "正式2D座標 (" + csId + ")";
      }
      if (sub) {
        sub.textContent =
          "正式な2次元世界座標系（" + (cs.unit || "world_unit") + "）から日別の確定位置と最終確認地点を投影しています。";
      }
      if (csInfo) {
        const sJp = ctx.environment && V.jp ? V.jp.season(ctx.environment.season) : ctx.environment?.season;
        const wJp = ctx.environment && V.jp ? V.jp.weather(ctx.environment.weather) : ctx.environment?.weather;
        const envTxt = ctx.environment
          ? " · " + sJp + "/" + wJp + " " + (ctx.environment.temperature_c ?? "") + "℃ 水量" + (ctx.environment.water_level ?? 1) + "x"
          : "";
        csInfo.textContent =
          "範囲 X[" + bMinX + ".." + bMaxX + "] Y[" + bMinY + ".." + bMaxY + "] · seed=" + (spMeta.layout_seed ?? "—") + envTxt;
      }
    } else {
      if (badge) {
        badge.className = "badge warn";
        badge.textContent = V.state.bundle.spatial ? "当日座標記録なし" : "模式表示（旧ワールド互換）";
      }
      const artNote = worldEl("artLayerNote");
      if (artNote) artNote.textContent = "当日の座標記録がないため模式表示です。後日の座標は使用しません。";
      if (sub) sub.textContent = "選択日の正式座標データがないため、活動記録ベースの模式表示に切り替えています。";
      if (csInfo) csInfo.textContent = "spatial_state なし";
    }
  }

  function updateWorldPanels(ctx, maxDays, onSelectDay) {
    const confirmedCount = [...ctx.placements.values()].filter(p => p.x !== null || (!ctx.hasSpatial && p.location)).length;
    const unknownList = [...ctx.placements.values()].filter(p => (ctx.hasSpatial ? p.x === null : !p.location));
    const peopleCount = worldEl("worldPeopleCount");
    if (peopleCount) peopleCount.textContent = String(ctx.agents.length);

    const dayBar = worldEl("worldDayBar");
    if (dayBar) {
      dayBar.innerHTML =
        Array.from({ length: maxDays }, (_, i) => '<button type="button" data-world-day="' + (i + 1) + '" aria-pressed="' + (i + 1 === worldUI.day) + '">D' + (i + 1) + "</button>").join("") +
        '<span class="world-day-count">確定位置 ' + confirmedCount + " / " + ctx.agents.length + " 人</span>";
      dayBar.querySelectorAll("button").forEach(b =>
        b.addEventListener("click", () => onSelectDay(Number(b.dataset.worldDay)))
      );
    }

    const unkCount = worldEl("worldUnknownCount");
    const unkList = worldEl("worldUnknownList");
    if (unkCount) unkCount.textContent = String(unknownList.length);
    if (unkList) {
      unkList.innerHTML = !unknownList.length
        ? '<span class="muted">全員の当日位置が確定しています。</span>'
        : unknownList
            .map(p => {
              const lcHint = p.last_confirmed
                ? " · 最終確認: " + (p.last_confirmed_loc?.name || p.last_confirmed.location_id || V.fmtCoord(p.last_confirmed.x, p.last_confirmed.y))
                : "";
              return (
                '<button type="button" data-world-unk-person="' + V.esc(p.a.id) + '">' +
                '<span class="dot" style="background:' + worldColor(p.a.id) + '"></span>' +
                V.esc(p.a.name) + ' <span class="muted">(' + V.esc(p.reason) + V.esc(lcHint) + ")</span></button>"
              );
            })
            .join("");
      unkList.querySelectorAll("button").forEach(b =>
        b.addEventListener("click", () => {
          const p = ctx.placements.get(b.dataset.worldUnkPerson);
          if (p) C.selectAgent(p);
        })
      );
    }

    const feed = worldEl("worldFeed");
    if (feed) {
      const trLoc = v => (V.jp ? V.jp.location(v) : v);
      const trAct = v => (V.jp ? V.jp.activityName(v) : v);
      const execHtml = ctx.executedActs
        .map(a => '<button class="world-feed-item" data-world-activity="' + V.esc(a.id) + '"><span class="badge ok">確定</span> <strong>' + V.esc(TYPE_JP[a.activity_type] || a.activity_type) + "</strong> · " + V.esc(trAct(a.activity_name || a.id)) + '<span class="muted">' + V.esc(trLoc(a.location) || "場所の記録なし") + " / " + V.esc((a.participants || []).join("、") || "参加者の記録なし") + "</span></button>")
        .join("");
      const schedHtml = ctx.scheduledActs
        .map(a => '<button class="world-feed-item" style="border-left-color:#f59e0b;border-style:dashed;" data-world-activity="' + V.esc(a.id) + '"><span class="badge warn">予定</span> <strong>' + V.esc(TYPE_JP[a.activity_type] || a.activity_type) + "</strong> · " + V.esc(trAct(a.activity_name || a.id)) + '<span class="muted">' + V.esc(trLoc(a.location) || "場所未定") + " / " + V.esc((a.participants || []).join("、") || "参加者未定") + "</span></button>")
        .join("");
      const evHtml = ctx.events
        .map(e => '<div class="world-feed-item" style="border-left-color:#c084fc;"><strong>公共イベント</strong> · ' + V.esc(e.event_name || e.id) + '<span class="muted">' + V.esc(e.description || "") + "</span></div>")
        .join("");
      feed.innerHTML = execHtml + schedHtml + evHtml || "この日の活動・イベント記録はありません。";
      feed.querySelectorAll("button").forEach(b =>
        b.addEventListener("click", () => C.selectActivity(ctx.acts.find(a => a.id === b.dataset.worldActivity)))
      );
    }
    if (V.worldSpeechAndHistory) {
      V.worldSpeechAndHistory.renderDialogueFeed(V.currentTimeKey(), worldUI.day);
    }

    const peopleEl = worldEl("worldPeople");
    if (peopleEl) {
      peopleEl.innerHTML = ctx.agents
        .map(a => {
          const p = ctx.placements.get(a.id);
          const tag = p && p.x !== null ? "" : " ?";
          return (
            '<button type="button" data-world-list-person="' + V.esc(a.id) + '" aria-pressed="' + (worldUI.selectionKind === "agent" && V.state.selectedAgentName === a.name) + '">' +
            '<span class="dot" style="background:' + worldColor(a.id) + '"></span>' + V.esc(a.name) + V.esc(tag) + "</button>"
          );
        })
        .join("");
      peopleEl.querySelectorAll("button").forEach(b =>
        b.addEventListener("click", () => C.selectAgent(ctx.placements.get(b.dataset.worldListPerson)))
      );
    }
  }

  V.worldDynamicLayer = {
    drawWeatherOverlay,
    drawMovementRoutes,
    buildDynamicLayerMarkup,
    updateIntradayHud,
    updateSpatialHeader,
    updateWorldPanels,
  };
})(window);
