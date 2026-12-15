"use strict";

// Resident daily detail card (equipment slots, health/vitals, mental/inner state, planned vs actual schedule)
// and layered SVG equipment rendering for map sprites (forward-compatible with future HD-2D sprite layers).
(function (global) {
  const V = global.AgentpiaViewer;

  const SLOT_LABELS = [
    ["outfit", "服装・鎧"],
    ["head", "頭装備"],
    ["main_hand", "右手（道具・武器）"],
    ["off_hand", "左手・副装備"],
    ["accessory", "装飾"],
  ];

  const TAG_JP = {
    starter: "初期",
    worn: "傷み",
    durable: "丈夫",
    workwear: "作業着",
    warm: "防寒",
    rainproof: "防水",
    chopping: "伐採",
    clearing: "開墾",
    mining: "採掘",
    digging: "掘削",
    canal: "治水",
    building: "建築",
    repair: "修繕",
    light: "光源",
    defense: "防御",
    heavy: "重装",
    combat: "戦闘",
  };

  function pad2(n) {
    return String(Number(n || 0)).padStart(2, "0");
  }

  function makeDayKey(ctx) {
    if (!ctx || !Array.isArray(ctx.yw)) return "";
    const d = Number(V.worldContext?.worldUI?.day || 1);
    return "Y" + String(ctx.yw[0]).padStart(4, "0") + "-W" + pad2(ctx.yw[1]) + "-D" + pad2(d);
  }

  function resolveDayDetail(personName, ctx) {
    const dk = makeDayKey(ctx);
    const byDay = V.state.bundle?.resident_daily?.by_day;
    if (!dk || !byDay || !byDay[dk]) return null;
    return byDay[dk][personName] || null;
  }

  function fmtPctOrDash(val) {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
    const num = Number(val);
    return (num <= 1.0 && num >= 0.0 ? Math.round(num * 100) : Math.round(num)) + "%";
  }

  function buildEquipmentHtml(eq) {
    if (eq === null || eq === undefined) {
      return '<div class="muted" style="font-size:12px;">装備データなし（旧ワールド／未管理）</div>';
    }
    return (
      '<div class="world-detail-grid">' +
      SLOT_LABELS.map(([slot, label]) => {
        const item = eq[slot];
        if (!item) {
          return '<div class="world-detail-stat"><span class="muted">' + V.esc(label) + '</span><strong class="muted">未装備</strong></div>';
        }
        const swatch = Array.isArray(item.color_palette) && item.color_palette[0]
          ? '<span class="dot" style="background:' + V.esc(item.color_palette[0]) + ';display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px;vertical-align:middle;"></span>'
          : "";
        const dur = item.durability !== undefined && item.durability !== null ? Math.round(Number(item.durability)) + "%" : "—";
        const tags = (item.tags || []).slice(0, 3).map(t => TAG_JP[t] || t).join("・");
        return (
          '<div class="world-detail-stat"><span class="muted">' + V.esc(label) + "</span>" +
          "<strong>" + swatch + V.esc(item.display_name || item.visual_key || "装備") + "</strong>" +
          '<span class="muted" style="font-size:11px;">耐久 ' + V.esc(dur) + (tags ? " · " + V.esc(tags) : "") + "</span></div>"
        );
      }).join("") +
      "</div>"
    );
  }

  function buildHealthHtml(health, settlementCtx) {
    if (!health) return "";
    const jp = V.jp || {};
    const illBadge = health.waterborne_illness === true
      ? '<span class="badge err">発症中 (' + V.esc(fmtPctOrDash(health.illness_severity)) + ")</span>"
      : health.waterborne_illness === false
        ? '<span class="badge ok">健康</span>'
        : '<span class="muted">—</span>';
    const shelter = health.shelter_asset_key
      ? (jp.location ? jp.location(health.shelter_asset_key) : health.shelter_asset_key)
      : "—";
    const hazMap = { wood_rot: "木材腐敗", mold: "カビ", damp: "湿気" };
    const hazList = Array.isArray(health.home_hazards) && health.home_hazards.length
      ? health.home_hazards.map(h => '<span class="badge warn">' + V.esc(hazMap[h] || h) + "</span>").join(" ")
      : '<span class="badge ok">なし</span>';
    const ctxLine = settlementCtx
      ? '<div class="muted" style="font-size:11px;margin-top:4px;">集落参考: 平均睡眠 ' +
        V.esc(fmtPctOrDash(settlementCtx.avg_sleep_quality)) +
        " · 食料備蓄 " + V.esc(settlementCtx.food_stock ?? "—") +
        " · 集落水質リスク " + (settlementCtx.water_health_risk === true ? "あり" : settlementCtx.water_health_risk === false ? "なし" : "—") +
        "</div>"
      : "";
    return (
      '<div class="world-subtitle">体調・サバイバル（個人実測）</div>' +
      '<div class="world-detail-grid">' +
      '<div class="world-detail-stat"><span class="muted">体力 (Vitality)</span><strong>' + V.esc(health.vitality ?? "—") + "</strong></div>" +
      (Number.isFinite(health.hydration) || Number.isFinite(health.nutrition) ? "" :
        '<div class="world-detail-stat"><span class="muted">水分 / 栄養</span><strong>' + V.esc(fmtPctOrDash(health.hydration)) + " / " + V.esc(fmtPctOrDash(health.nutrition)) + "</strong></div>") +
      '<div class="world-detail-stat"><span class="muted">睡眠の質</span><strong>' + V.esc(fmtPctOrDash(health.sleep_quality)) + "</strong></div>" +
      '<div class="world-detail-stat"><span class="muted">住居状態</span><strong>' + V.esc(shelter) + "</strong></div>" +
      '<div class="world-detail-stat"><span class="muted">水系疾患</span>' + illBadge + "</div>" +
      '<div class="world-detail-stat"><span class="muted">住環境リスク</span>' + hazList + "</div>" +
      "</div>" + ctxLine
    );
  }

  function buildMentalHtml(mental, personName, ctx) {
    if (!mental) return "";
    const dk = makeDayKey(ctx);
    const dayDlgs = (V.state.bundle?.dialogues?.by_day?.[dk] || []).filter(
      d => d.speaker === personName && (d.kind === "solo" || d.kind === "encounter")
    );
    const thoughts = dayDlgs.length
      ? dayDlgs.slice(0, 2).map(d => d.text_ja || d.text || "")
      : (mental.reflections || []).slice(0, 2);
    const rels = (mental.top_relationships || []).slice(0, 4);
    const relHtml = rels.length
      ? '<div class="pill-list" style="margin-top:4px;">' +
        rels.map(r => '<span class="pill">' + V.esc(r.peer) + " 好意:" + V.esc(r.affection ?? "—") + " 尊敬:" + V.esc(r.respect ?? "—") + "</span>").join("") +
        "</div>"
      : "";
    const thoughtHtml = thoughts.length
      ? thoughts.map(t => '<div class="world-feed-item" style="border-left-color:#a78bfa;">' + V.esc(t) + "</div>").join("")
      : '<div class="muted" style="font-size:12px;">当日の内省・独り言記録なし</div>';
    const diaryHtml = mental.diary_summary
      ? '<div class="muted" style="font-size:11px;margin-top:4px;">前週までの日記: ' + V.esc(mental.diary_summary) + "</div>"
      : "";
    return '<div class="world-subtitle">精神・内情（心の声・人間関係）</div>' + thoughtHtml + relHtml + diaryHtml;
  }

  function buildScheduleHtml(detail) {
    if (!detail) return "";
    const jp = V.jp || {};
    const planned = detail.planned || [];
    const unplanned = detail.unplanned || [];
    if (!planned.length && !unplanned.length) {
      return '<div class="world-subtitle">1日のスケジュール（予定 vs 実績）</div><div class="muted" style="font-size:12px;">当日のスケジュール記録なし</div>';
    }
    let html = '<div class="world-subtitle">1日のスケジュール（予定 ' + planned.length + "件 / 予定外 " + unplanned.length + "件）</div>";
    for (const item of planned) {
      const cls = item.executed ? "ok" : "warn";
      const lbl = item.executed ? "予定・実行済" : "予定・未実行";
      const nm = jp.activityName ? jp.activityName(item.activity_name || item.type) : (item.activity_name || item.type);
      html +=
        '<div class="world-feed-item"><span class="badge ' + cls + '">' + lbl + "</span> " +
        V.esc(nm) +
        '<span class="muted">' + V.esc(item.location ? (jp.location ? jp.location(item.location) : item.location) : "場所未定") + "</span></div>";
    }
    for (const item of unplanned) {
      const nm = jp.activityName ? jp.activityName(item.activity_name || item.type) : (item.activity_name || item.type);
      const dv = item.delta_vitality !== null && item.delta_vitality !== undefined ? " · 体力 " + (item.delta_vitality >= 0 ? "+" : "") + item.delta_vitality : "";
      html +=
        '<div class="world-feed-item" style="border-left-color:#38bdf8;"><span class="badge">自律・予定外</span> ' +
        V.esc(nm) + '<span class="muted">' + V.esc((item.summary || "").slice(0, 70)) + V.esc(dv) + "</span></div>";
    }
    return html;
  }

  function buildResidentSectionsHtml(person, p, ctx) {
    const detail = resolveDayDetail(person.name, ctx);
    const spAgent = ctx?.spSnap?.agents?.[person.id] || null;
    const eq = detail?.equipment !== undefined ? detail.equipment : (spAgent?.equipment ?? null);
    return (
      '<div class="world-subtitle">装備（服装・道具・防具）</div>' +
      buildEquipmentHtml(eq) +
      V.humanGauges(detail, spAgent, ctx) +
      buildHealthHtml(detail?.health || null, detail?.settlement_context || null) +
      buildMentalHtml(detail?.mental || null, person.name, ctx) +
      buildScheduleHtml(detail)
    );
  }

  function getOutfitColor(eq, fallback) {
    const col = eq?.outfit?.color_palette?.[0];
    return typeof col === "string" && col.startsWith("#") ? col : fallback;
  }

  function renderPersonEquipmentSvg(eq, swing) {
    if (!eq || typeof eq !== "object") return "";
    let svg = "";
    const outfitKey = String(eq.outfit?.visual_key || "");
    if (outfitKey.includes("winter")) {
      svg += '<path d="M-7 -14q7 4 14 0" stroke="#f3ead8" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
    } else if (outfitKey.includes("armor")) {
      svg += '<path d="M-6 -13h12l1 7h-14z" fill="none" stroke="#dbeafe" stroke-width="1.2" opacity=".75"/>';
    }
    const headKey = String(eq.head?.visual_key || "");
    if (headKey.includes("helm")) {
      svg += '<path d="M-8.5 -22q8.5 -12 17 0z" fill="#94a3b8" stroke="#334155" stroke-width="1"/>';
    } else if (headKey.includes("cap") || headKey.includes("hat")) {
      const hc = eq.head?.color_palette?.[0] || "#7d5a50";
      svg += '<path d="M-8.5 -24q8.5 -9 17 0z" fill="' + V.esc(hc) + '" stroke="#47382e" stroke-width=".9"/>';
    }
    const handKey = String(eq.main_hand?.visual_key || "");
    const hx = (10 + (swing || 0) * 0.4).toFixed(1);
    if (handKey.includes("axe")) {
      svg += `<g transform="translate(${hx} -9)"><line x1="0" y1="6" x2="0" y2="-8" stroke="#7c5a3c" stroke-width="1.8"/><path d="M0 -8l5 -1.5v5l-5 -1.5z" fill="#94a3b8" stroke="#334155" stroke-width=".7"/></g>`;
    } else if (handKey.includes("pickaxe")) {
      svg += `<g transform="translate(${hx} -9)"><line x1="0" y1="6" x2="0" y2="-7" stroke="#7c5a3c" stroke-width="1.8"/><path d="M-5 -6q5 -4 10 0" stroke="#64748b" stroke-width="2.2" fill="none" stroke-linecap="round"/></g>`;
    } else if (handKey.includes("shovel")) {
      svg += `<g transform="translate(${hx} -9)"><line x1="0" y1="5" x2="0" y2="-8" stroke="#8a6644" stroke-width="1.8"/><path d="M-2.8 4h5.6l-1 4h-3.6z" fill="#94a3b8" stroke="#334155" stroke-width=".7"/></g>`;
    } else if (handKey.includes("hammer")) {
      svg += `<g transform="translate(${hx} -9)"><line x1="0" y1="6" x2="0" y2="-6" stroke="#8c6542" stroke-width="1.8"/><rect x="-3.5" y="-8.5" width="7" height="3.2" rx=".8" fill="#64748b" stroke="#334155" stroke-width=".7"/></g>`;
    } else if (handKey.includes("sword")) {
      svg += `<g transform="translate(${hx} -9)"><line x1="0" y1="4" x2="0" y2="-11" stroke="#cbd5e1" stroke-width="2.1"/><line x1="-3" y1="0" x2="3" y2="0" stroke="#a16207" stroke-width="1.6"/></g>`;
    }
    const offKey = String(eq.off_hand?.visual_key || "");
    if (offKey.includes("lantern")) {
      svg += '<g transform="translate(-11 -8)"><circle cx="0" cy="0" r="4.5" fill="#fde047" opacity=".32"/><rect x="-2" y="-2.5" width="4" height="5" rx="1" fill="#facc15" stroke="#475569" stroke-width=".8"/></g>';
    } else if (offKey.includes("shield")) {
      svg += '<path d="M-13 -12h6v6l-3 3-3-3z" fill="#8b5a2b" stroke="#3f2a1d" stroke-width=".9"/>';
    }
    return svg;
  }

  V.worldResidentCard = {
    resolveDayDetail,
    buildResidentSectionsHtml,
    getOutfitColor,
    renderPersonEquipmentSvg,
  };
})(window);
