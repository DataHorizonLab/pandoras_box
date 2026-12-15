"use strict";

// World View right-hand observation target detail inspector panel (locations, activities, residents, providence).
(function (global) {
  const V = global.AgentpiaViewer;
  const C = V.worldContext;
  const I = V.worldInterpolation;
  const H = V.worldHistory;
  const { worldUI, worldEl } = C;

  function buildLocationDetailHtml(loc, ctx, agentButtons) {
    const people = ctx.byLoc.get(loc.id) || [];
    const ghosts = ctx.ghostByLoc.get(loc.id) || [];
    const owner = loc.kind === "private" ? ctx.agents.find(a => ctx.placements.get(a.id)?.home?.id === loc.id) : null;
    const hasWidth = loc.width !== null && loc.width !== undefined;
    const hasDur = loc.durability !== null && loc.durability !== undefined;
    const hasMat = loc.material_quality !== null && loc.material_quality !== undefined;
    const jp = V.jp || {};
    return (
      '<div class="world-detail-title">' + V.esc(jp.location ? jp.location(loc.name) : loc.name) + "</div>" +
      '<div class="muted">' + V.esc(loc.kind === "private" ? "住居" : "公共施設") + " · " + V.esc(jp.size ? jp.size(loc.size || "") : (loc.size || "")) + (loc.active === false ? ' · <span class="badge err">廃止済</span>' : "") + "</div>" +
      '<div class="world-detail-grid">' +
        '<div class="world-detail-stat"><span class="muted">世界座標 (x, y)</span><strong class="mono">' + V.esc(V.fmtCoord(loc.x, loc.y)) + "</strong></div>" +
        '<div class="world-detail-stat"><span class="muted">占有領域 (W × H)</span><strong class="mono">' + (hasWidth ? V.esc(loc.width + " × " + loc.height) : "模式表示") + "</strong></div>" +
        (hasDur ? '<div class="world-detail-stat"><span class="muted">耐久 / 状態（世界の風化）</span><strong class="mono">' + V.esc(Math.round(loc.durability) + "% · " + (jp.condition ? jp.condition(loc.condition || "good") : (loc.condition || "good"))) + "</strong></div>" : "") +
        (hasMat ? '<div class="world-detail-stat"><span class="muted">素材品質 / 施工技術</span><strong class="mono">' + V.esc(Number(loc.material_quality).toFixed(2) + " / " + Number(loc.craftsmanship ?? 0.65).toFixed(2)) + "</strong></div>" : "") +
      "</div>" +
      (loc.built_by?.length ? '<div class="muted" style="margin-bottom:6px;">協力建築チーム: <strong>' + V.esc(loc.built_by.join(", ")) + "</strong></div>" : "") +
      (owner ? '<div class="muted" style="margin-bottom:6px;">所有者: <strong>' + V.esc(owner.name) + "</strong></div>" : "") +
      '<p class="world-description">' + V.esc(loc.description_ja || loc.description || "説明なし") + "</p>" +
      '<div class="world-subtitle">当日確定の活動参加者 (' + people.length + ")</div>" +
      (people.length ? agentButtons(people.map(p => p.a.name)) : '<div class="muted">この日の確定滞在記録なし</div>') +
      (ghosts.length ? '<div class="world-subtitle">最終確認地点がこの場所の住民 (' + ghosts.length + ")</div>" + agentButtons(ghosts.map(p => p.a.name)) : "") +
      '<div class="world-subtitle">設備・オブジェクト</div><div class="pill-list">' + (loc.objects || []).map(v => '<span class="pill">' + V.esc(typeof v === "string" ? v : JSON.stringify(v)) + "</span>").join("") + "</div>" +
      '<div class="world-controls" style="margin-top:12px">' +
        (ctx.hasSpatial ? '<button id="worldMoveLocBtn" type="button">観測者介入で座標移動</button>' : "") +
        '<button id="worldToGraph" type="button">Graphで見る</button></div>'
    );
  }

  function buildPersonDetailHtml(person, p, ctx) {
    const st = V.resolveAgentStateAtYW ? V.resolveAgentStateAtYW(person.name, person) : person;
    const bars = V.renderBarRows(
      { 活力: st.vitality, 気分: st.fulfillment?.mood, 物質: st.fulfillment?.material, 社会: st.fulfillment?.social, 尊厳: st.fulfillment?.esteem },
      100
    );
    const lcText = p.last_confirmed
      ? (p.last_confirmed_loc?.name || p.last_confirmed.location_id || "自由座標") + " " + V.fmtCoord(p.last_confirmed.x, p.last_confirmed.y) + " (" + (p.last_confirmed.observed_at || "—") + ")"
      : "記録なし";
    const jp = V.jp || {};
    return (
      '<div class="world-detail-title">' + V.esc(person.name) + "</div>" +
      '<div class="muted">' + V.esc(person.age ?? "—") + "歳 · " + V.esc(jp.gender ? jp.gender(person.gender || "") : (person.gender || "")) + ' · <span class="badge ' + (p.x !== null ? "ok" : "warn") + '">' + V.esc(p.reason) + "</span></div>" +
      '<div class="world-description" style="margin-top:8px">' + V.esc(jp.position ? jp.position(person.position_name || "役職不明") : (person.position_name || "役職不明")) + "</div>" +
      '<div class="world-detail-grid">' +
        '<div class="world-detail-stat"><span class="muted">現在座標 (精度: ' + V.esc(H.PRECISION_JP[p.precision] || p.precision) + ')</span><strong class="mono">' + V.esc(V.fmtCoord(p.x, p.y)) + "</strong></div>" +
        '<div class="world-detail-stat"><span class="muted">確定活動場所</span><strong>' + V.esc(jp.location && p.location?.name ? jp.location(p.location.name) : (p.location?.name || "未確定")) + "</strong></div>" +
        '<div class="world-detail-stat"><span class="muted">最終確認地点</span><strong>' + V.esc(lcText) + "</strong></div>" +
        '<div class="world-detail-stat"><span class="muted">所有住居</span><strong>' + V.esc(jp.location && p.home?.name ? jp.location(p.home.name) : (p.home?.name || "記録なし")) + "</strong></div>" +
        '<div class="world-detail-stat"><span class="muted">預金</span><strong>' + V.esc(st.deposit ?? "—") + "</strong></div>" +
        '<div class="world-detail-stat"><span class="muted">週収</span><strong>' + V.esc(person.weekly_income ?? "—") + "</strong></div>" +
      "</div>" +
      (p.candidate_location_ids?.length ? '<div class="muted" style="margin-bottom:6px;">複数候補場所: ' + V.esc(p.candidate_location_ids.join(", ")) + "</div>" : "") +
      '<div class="world-subtitle">状態（選択週終了時点）</div>' + bars +
      (V.worldResidentCard ? V.worldResidentCard.buildResidentSectionsHtml(person, p, ctx) : "") +
      '<div class="world-subtitle">当日の移動履歴 (' + (p.movements?.length || 0) + ")</div>" +
      (p.movements?.length
        ? p.movements.map(m => {
            const badgeCls = m.status === "completed" ? "ok" : m.status === "blocked" ? "err" : "warn";
            return (
              '<div class="world-feed-item"><span class="badge ' + badgeCls + '">' + V.esc(jp.moveStatus ? jp.moveStatus(m.status) : m.status) + "</span> " +
              V.esc(I.formatMinuteHHMM(m.start_minute)) + "→" + V.esc(I.formatMinuteHHMM(m.end_minute)) + " · " + V.esc(jp.location ? jp.location(m.to_location_id || "—") : (m.to_location_id || "—")) +
              '<span class="muted">距離 ' + V.esc(m.distance ?? 0) + " / " + V.esc(jp.activityName ? jp.activityName(m.activity_name || m.reason || "") : (m.activity_name || m.reason || "")) + "</span></div>"
            );
          }).join("")
        : '<div class="muted">当日の移動記録なし</div>') +
      '<div class="world-subtitle">当日の確定活動 (activity.jsonl)</div>' +
      (p.acts.length
        ? p.acts.map(a => '<div class="world-feed-item">' + V.esc(a.activity_name || a.id) + '<span class="muted">' + V.esc(H.TYPE_JP[a.activity_type] || a.activity_type) + " · " + V.esc(a.location || "場所不明") + "</span></div>").join("")
        : '<div class="muted">確定活動記録なし</div>') +
      (p.scheduledActs.length
        ? '<div class="world-subtitle">当日の予定のみ (schedule.jsonl)</div>' + p.scheduledActs.map(a => '<div class="world-feed-item" style="border-left-color:#f59e0b;border-style:dashed;">' + V.esc(a.activity_name || a.id) + '<span class="muted">予定 · ' + V.esc(a.location || "場所未定") + "</span></div>").join("")
        : "") +
      '<div class="world-subtitle">プロフィール（選択週終了時点）</div><div class="world-description">' + V.esc((V.state.agentByName.get(person.name)?.brief_introduction_ja) || person.brief_introduction || "") + "</div>" +
      '<div class="world-controls" style="margin-top:12px">' +
        '<button id="worldToAgent" type="button">人格・才能・日記を見る</button>' +
        '<button id="worldToGraph" type="button">Graphで見る</button>' +
        (ctx.hasSpatial ? '<button id="worldSetAgentLocBtn" type="button">位置を介入設定</button>' : "") +
      "</div>"
    );
  }

  function buildProvidenceExtraHtml(ctx) {
    const env = ctx.environment;
    const projs = ctx.humanProjects || [];
    if (!env && !projs.length) return "";
    let extra = '<div style="margin-top:14px;padding-top:10px;border-top:1px solid rgba(148,163,184,.25);">';
    if (env) {
      extra +=
        '<div class="world-subtitle">世界の摂理（自然・生態）</div><div class="pill-list" style="margin-bottom:8px;">' +
        '<span class="pill">季節: ' + V.esc(H.SEASON_JP[env.season] || env.season || "—") + "</span>" +
        '<span class="pill">天候: ' + V.esc(H.WEATHER_JP[env.weather] || env.weather || "—") + "</span>" +
        '<span class="pill">気温: ' + V.esc(env.temperature_c ?? "—") + "℃</span>" +
        '<span class="pill">水量: ' + V.esc(env.water_level ?? 1.0) + "x</span></div>";
    }
    if (projs.length) {
      extra += '<div class="world-subtitle">人の摂理（協力建設・修繕プロジェクト ' + projs.length + "件）</div>";
      extra += projs.map(pr => {
        const pct = Math.round(Number(pr.progress || 0) * 100);
        const cls = pr.status === "completed" ? "ok" : "warn";
        const outreachNote = pr.outreach_logs && pr.outreach_logs.length
          ? '<div class="muted" style="font-size:11px;margin-top:2px;">Graph仲介: ' + V.esc(pr.outreach_logs[0].note || "") + "</div>"
          : "";
        const jpP = V.jp || {};
        return (
          '<div class="world-feed-item"><span class="badge ' + cls + '">' + V.esc(jpP.projectStatus ? jpP.projectStatus(pr.status) : pr.status) + " " + pct + "%</span> " +
          "<strong>" + V.esc(jpP.location ? jpP.location(pr.display_name || pr.project_type) : (pr.display_name || pr.project_type)) + "</strong>" +
          '<div class="muted" style="font-size:11px;">発起: ' + V.esc(pr.initiator || "—") +
          " · 協力: " + V.esc((pr.contributors || []).join(", ")) +
          " · 素材品質 " + V.esc(Number(pr.material_quality || 0).toFixed(2)) +
          " / 技術 " + V.esc(Number(pr.craftsmanship || 0).toFixed(2)) + "</div>" + outreachNote + "</div>"
        );
      }).join("");
    }
    return extra + "</div>";
  }

  function renderWorldDetail(ctx) {
    const box = worldEl("worldDetail");
    if (!box) return;
    const person = ctx.agents.find(a => a.name === V.state.selectedAgentName);
    const loc = ctx.locs.find(l => l.id === worldUI.selectedLocation);
    const act = ctx.acts.find(a => a.id === worldUI.selectedActivity);
    const agentButtons = names =>
      '<div class="world-person-list">' +
      names.map(n => {
        const a = ctx.agents.find(item => item.name === n);
        return a ? '<button data-world-detail-person="' + V.esc(a.id) + '">' + V.esc(n) + "</button>" : '<span class="pill">' + V.esc(n) + "</span>";
      }).join("") + "</div>";

    if (worldUI.selectionKind === "location" && loc) {
      box.innerHTML = buildLocationDetailHtml(loc, ctx, agentButtons);
      worldEl("worldMoveLocBtn")?.addEventListener("click", () =>
        C.openGodWithSpatial("move_location", loc.id, (loc.x ?? 500) + "," + (loc.y ?? 300))
      );
    } else if (worldUI.selectionKind === "activity" && act) {
      const isSched = act.execution_status === "scheduled";
      const resolvedLoc = ctx.resolve(act.location);
      const hasX = resolvedLoc && resolvedLoc.x !== null && resolvedLoc.x !== undefined;
      box.innerHTML =
        '<div class="world-detail-title">' + V.esc(act.activity_name || act.id) + "</div>" +
        '<div class="muted"><span class="badge ' + (isSched ? "warn" : "ok") + '">' + (isSched ? "予定のみ (schedule)" : "確定実行 (activity)") + "</span> · " + V.esc(H.TYPE_JP[act.activity_type] || act.activity_type) + " · " + V.esc(act.activity_time) + "</div>" +
        "<p>場所：" + V.esc(resolvedLoc?.name || act.location || "記録なし") + (hasX ? ' <span class="mono muted">' + V.esc(V.fmtCoord(resolvedLoc.x, resolvedLoc.y)) + "</span>" : "") + "</p>" +
        '<div class="world-subtitle">参加者</div>' + agentButtons(act.participants || []);
    } else if (person) {
      const p = ctx.placements.get(person.id);
      box.innerHTML = buildPersonDetailHtml(person, p, ctx);
      worldEl("worldSetAgentLocBtn")?.addEventListener("click", () =>
        C.openGodWithSpatial("set_agent_location", person.name, "", p.location?.id || "")
      );
    } else {
      box.textContent = "住民や場所を選択してください。";
    }

    const extra = buildProvidenceExtraHtml(ctx);
    if (extra) box.insertAdjacentHTML("beforeend", extra);

    box.querySelectorAll("[data-world-detail-person]").forEach(b =>
      b.addEventListener("click", () => {
        const p = ctx.placements.get(b.dataset.worldDetailPerson);
        if (p) C.selectAgent(p);
      })
    );
    worldEl("worldToAgent")?.addEventListener("click", () => document.querySelector('[data-tab="agentsTab"]')?.click());
    worldEl("worldToGraph")?.addEventListener("click", () => document.querySelector('[data-tab="graphTab"]')?.click());
  }

  V.worldDetailPanel = { renderWorldDetail };
  V.worldContext.renderWorldDetail = renderWorldDetail;
})(window);
