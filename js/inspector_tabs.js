"use strict";

// Inspector tabs: Agents table/detail, Locations/Positions/Events/Activities, and Life Reward & Config.
(function (global) {
  const V = global.AgentpiaViewer;

  function renderAgentsTable() {
    const tbody = document.querySelector("#agentsTable tbody");
    if (!tbody) return;
    const g = V.currentGraph();
    const agentNodes = (g.nodes || []).filter(n => n.node_type === "agent");
    tbody.innerHTML = agentNodes.map(n => {
      const st = V.resolveAgentStateAtYW ? V.resolveAgentStateAtYW(n.name, n) : n;
      const f = st.fulfillment || {};
      const fulText = [f.mood, f.material, f.social, f.esteem].map(v => v ?? "-").join(" / ");
      const activeStyle = V.state.selectedAgentName === n.name ? ' style="background:#efe4c4;cursor:pointer;"' : ' style="cursor:pointer;"';
      return (
        '<tr data-agent="' + V.esc(n.name) + '"' + activeStyle + ">" +
        "<td><strong>" + V.esc(n.name) + "</strong></td>" +
        "<td>" + V.esc(V.jp ? V.jp.position(n.position_name || "-") : (n.position_name || "-")) + "</td>" +
        '<td class="mono">' + V.esc(st.deposit ?? "-") + "</td>" +
        '<td class="mono">' + V.esc(st.vitality ?? "-") + "</td>" +
        '<td class="mono">' + V.esc(fulText) + "</td>" +
        "</tr>"
      );
    }).join("");
    tbody.querySelectorAll("tr").forEach(tr => {
      tr.addEventListener("click", () => {
        V.state.selectedAgentName = tr.getAttribute("data-agent");
        const node = (V.currentGraph().nodes || []).find(n => n.node_type === "agent" && n.name === V.state.selectedAgentName);
        V.state.selectedNodeId = node ? node.id : null;
        if (V.worldView) V.worldView.syncSelection("agent", V.state.selectedNodeId);
        if (V.renderGraph) V.renderGraph();
        renderAgentsTable();
        renderAgentDetail();
      });
    });
  }

  function renderAgentDetail() {
    const box = document.getElementById("agentDetail");
    if (!box) return;
    const g = V.currentGraph();
    const node = (g.nodes || []).find(n => n.node_type === "agent" && n.name === V.state.selectedAgentName);
    const rawAgent = (V.state.bundle.agents || []).find(a => a.name === V.state.selectedAgentName);
    if (!node) {
      box.innerHTML = '<span class="muted">住民を選択してください。</span>';
      return;
    }
    const targetYW = V.currentYW();
    const diaries = (rawAgent && rawAgent.diaries ? rawAgent.diaries : []).filter(d => {
      const yw = V.parseYearWeekFromTime(d.time);
      return !yw || V.cmpYW(yw, targetYW) <= 0;
    });
    const st = V.resolveAgentStateAtYW ? V.resolveAgentStateAtYW(node.name, node) : node;
    const jp = V.jp || {};
    const skillsHtml = Object.entries(st.skills || {})
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .map(([sk, val]) => '<span class="pill">' + V.esc(jp.skill ? jp.skill(sk) : sk) + ": <strong>" + V.esc(val) + "</strong> (" + V.esc(V.skillTierLabel(val)) + ")</span>")
      .join("") || '<span class="muted">スキル記録なし</span>';
    const possHtml = (st.possessions || [])
      .map(p => '<span class="pill">' + V.esc(typeof p === "string" ? p : p.name) + "</span>")
      .join("") || '<span class="muted">所持品なし</span>';
    const diaryHtml = diaries.length
      ? diaries.slice(-5).reverse().map(d => {
          const fallback = typeof d.content === "object" ? (d.content.summary || d.content.diary || JSON.stringify(d.content)) : (d.content || d.summary || "");
          return '<div style="border-left:2px solid #3b82f6;padding-left:8px;margin-bottom:8px;">' +
            '<div class="mono muted">' + V.esc(d.time) + "</div>" +
            "<div>" + V.esc(d.summary_ja || fallback) + "</div></div>";
        }).join("")
      : '<div class="muted">この時点までの週次日記はまだありません。</div>';

    box.innerHTML =
      "<h3>" + V.esc(node.name) + ' <span class="badge">' + V.esc(jp.gender ? jp.gender(node.gender || "-") : (node.gender || "-")) + " / 年齢 " + V.esc(node.age ?? "-") + "</span></h3>" +
      '<p class="muted">' + V.esc((rawAgent && rawAgent.brief_introduction_ja) || node.brief_introduction || "") + "</p>" +
      "<p><strong>役職:</strong> " + V.esc(jp.position ? jp.position(node.position_name || "-") : (node.position_name || "-")) + "（週収: " + V.esc(node.weekly_income ?? 0) + " / 預金: " + V.esc(st.deposit ?? 0) + "）</p>" +
      "<h3>充足度 &amp; 活力 (0-100)</h3>" +
      V.renderBarRows(jp.mapMetricKeys ? jp.mapMetricKeys({ vitality: st.vitality, ...(st.fulfillment || {}) }) : { vitality: st.vitality, ...(st.fulfillment || {}) }, 100) +
      '<h3 style="margin-top:10px;">定量性格 (0-100)</h3>' +
      V.renderBarRows(jp.mapMetricKeys ? jp.mapMetricKeys(node.personality_quantitative) : node.personality_quantitative, 100) +
      '<h3 style="margin-top:10px;">定量才能 (0-100)</h3>' +
      V.renderBarRows(jp.mapMetricKeys ? jp.mapMetricKeys(node.talents_quantitative) : node.talents_quantitative, 100) +
      '<h3 style="margin-top:10px;">スキル (0/10/30/100/300)</h3>' +
      '<div class="pill-list">' + skillsHtml + "</div>" +
      '<h3 style="margin-top:10px;">所持品 (' + V.esc((st.possessions || []).length) + "/50)</h3>" +
      '<div class="pill-list">' + possHtml + "</div>" +
      '<h3 style="margin-top:10px;">週次日記（≤ 選択時点）</h3>' +
      diaryHtml;
  }

  function renderWorldEntities() {
    const g = V.currentGraph();
    const wkey = V.currentTimeKey();
    const spWeek = (V.state.bundle?.spatial?.history_by_week && V.state.bundle.spatial.history_by_week[wkey]) || V.state.bundle?.spatial?.latest || null;
    const spLocs = (spWeek && spWeek.locations) || {};
    const locs = (g.nodes || []).filter(n => n.node_type === "location");
    const locEl = document.getElementById("locationsList");
    const jpTop = V.jp || {};
    if (locEl) {
      locEl.innerHTML = locs.length
        ? locs.map(l => {
            const sl = spLocs[l.id] || {};
            const durTxt = sl.durability !== null && sl.durability !== undefined
              ? ' · <span class="badge ' + (sl.durability < 50 ? "err" : sl.durability < 75 ? "warn" : "ok") + '">耐久 ' + Math.round(sl.durability) + "% (" + V.esc(jpTop.condition ? jpTop.condition(sl.condition || "good") : (sl.condition || "good")) + ")</span>"
              : "";
            const qualTxt = sl.material_quality !== null && sl.material_quality !== undefined
              ? ' <span class="mono muted">素材Q=' + Number(sl.material_quality).toFixed(2) + " / 技術=" + Number(sl.craftsmanship ?? 0.65).toFixed(2) + "</span>"
              : "";
            return '<div style="margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid var(--border);">' +
              "<strong>" + V.esc(jpTop.location ? jpTop.location(l.name) : l.name) + '</strong> <span class="badge">' + V.esc(jpTop.kind ? jpTop.kind(l.kind) : l.kind) + " / " + V.esc(jpTop.size ? jpTop.size(l.size) : l.size) + "</span>" +
              durTxt + qualTxt +
              (typeof l.x === "number" ? ' <span class="mono muted">' + V.esc(V.fmtCoord(l.x, l.y)) + "</span>" : "") +
              (Array.isArray(sl.built_by) && sl.built_by.length ? '<div class="muted">協力建築: ' + V.esc(sl.built_by.join(", ")) + "</div>" : "") +
              '<div class="muted">' + V.esc(sl.description_ja || l.description || "") + "</div></div>";
          }).join("")
        : '<span class="muted">場所データなし</span>';
    }

    const poss = (g.nodes || []).filter(n => n.node_type === "position");
    const posEl = document.getElementById("positionsList");
    if (posEl) {
      posEl.innerHTML = poss.length
        ? poss.map(p =>
            '<div style="margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid var(--border);">' +
            "<strong>" + V.esc(jpTop.position ? jpTop.position(p.name) : p.name) + '</strong> <span class="badge">週収 ' + V.esc(p.weekly_income) + " / 定員 " + V.esc(p.capacity ?? "-") + "</span>" +
            '<div class="muted">在籍: ' + V.esc((p.occupied_by || []).join(", ") || "空席") + "</div></div>"
          ).join("")
        : '<span class="muted">役職データなし</span>';
    }

    const pubs = (g.nodes || []).filter(n => n.node_type === "public_event");
    const acts = (g.nodes || []).filter(n => n.node_type === "activity");
    const evEl = document.getElementById("eventsActivitiesList");
    if (evEl) {
      const forests = (spWeek && spWeek.layers && spWeek.layers.forests) || [];
      const minerals = (spWeek && spWeek.layers && spWeek.layers.minerals) || [];
      const hprojs = Object.values((spWeek && spWeek.human_projects) || {});
      const stageCounts = {};
      for (const tr of forests) {
        const stg = tr.growth_stage || "mature";
        stageCounts[stg] = (stageCounts[stg] || 0) + 1;
      }
      const jp = V.jp || {};
      const ecologyHtml = (forests.length || minerals.length || hprojs.length)
        ? "<h3>世界の自然素材（森林 " + forests.length + " / 鉱脈 " + minerals.length + "）</h3>" +
          '<div class="pill-list" style="margin-bottom:8px;">' +
            Object.entries(stageCounts).map(([k, v]) => '<span class="pill">森林[' + V.esc(jp.stage ? jp.stage(k) : k) + "]: " + v + "</span>").join("") +
            minerals.map(m => '<span class="pill">' + V.esc(jp.location ? jp.location(m.name || m.id) : (m.name || m.id)) + " (" + V.esc(jp.mineral ? jp.mineral(m.deposit_type) : m.deposit_type) + " · 純度" + Number(m.purity || 0).toFixed(2) + " · 残" + V.esc(m.resource_amount) + (m.accessible === false ? " · 閉鎖" : "") + ")</span>").join("") +
          "</div>" +
          "<h3>人の協力プロジェクト (" + hprojs.length + ")</h3>" +
          (hprojs.length
            ? "<table><thead><tr><th>プロジェクト</th><th>種別</th><th>状態</th><th>発起 / 協力チーム</th><th>素材Q / 技術</th></tr></thead><tbody>" +
              hprojs.map(pr =>
                "<tr><td><strong>" + V.esc(jp.location ? jp.location(pr.display_name || pr.project_id) : (pr.display_name || pr.project_id)) + "</strong></td>" +
                '<td><span class="badge">' + V.esc(jp.projectType ? jp.projectType(pr.project_type) : pr.project_type) + "</span></td>" +
                '<td><span class="badge ' + (pr.status === "completed" ? "ok" : "warn") + '">' + V.esc(jp.projectStatus ? jp.projectStatus(pr.status) : pr.status) + " " + Math.round(Number(pr.progress || 0) * 100) + "%</span></td>" +
                "<td>" + V.esc(pr.initiator || "-") + " / " + V.esc((pr.contributors || []).join(", ")) + "</td>" +
                '<td class="mono">' + Number(pr.material_quality || 0).toFixed(2) + " / " + Number(pr.craftsmanship || 0).toFixed(2) + "</td></tr>"
              ).join("") + "</tbody></table>"
            : '<div class="muted">まだありません。</div>')
        : "";

      const historyHtml = V.worldSpeechAndHistory
        ? V.worldSpeechAndHistory.renderYearLayersAndArchiveHtml()
        : "";

      const pubJaMap = new Map((V.state.bundle?.public_events || []).map(pe => [pe.event_name, pe.event_name_ja || pe.event_name]));
      evEl.innerHTML =
        historyHtml +
        ecologyHtml +
        '<h3 style="margin-top:10px;">公共イベント (' + pubs.length + ")</h3>" +
        (pubs.map(e => '<div class="pill" style="margin:0 6px 6px 0;display:inline-block;">' + V.esc(e.event_name_ja || pubJaMap.get(e.event_name) || e.event_name) + " (Y" + V.esc(e.start_year) + "-W" + V.esc(e.start_week) + "-D" + V.esc(e.start_day) + ")</div>").join("") || '<div class="muted">なし</div>') +
        '<h3 style="margin-top:10px;">アクティビティ記録 (' + acts.length + ")</h3>" +
        "<table><thead><tr><th>時点</th><th>種別</th><th>活動名</th><th>場所</th><th>参加者</th></tr></thead><tbody>" +
        acts.map(a =>
          '<tr><td class="mono">' + V.esc(a.activity_time) + '</td><td><span class="badge">' + V.esc(jp.activityType ? jp.activityType(a.activity_type) : a.activity_type) + "</span></td>" +
          "<td>" + V.esc(jp.activityName ? jp.activityName(a.activity_name) : a.activity_name) + "</td><td>" + V.esc(jp.location ? jp.location(a.location || "-") : (a.location || "-")) + "</td><td>" + V.esc((a.participants || []).join(", ")) + "</td></tr>"
        ).join("") +
        "</tbody></table>";
    }
  }

  function renderRewardsAndConfig() {
    const targetYW = V.currentYW();
    const rows = [];
    for (const ag of (V.state.bundle.agents || [])) {
      for (const r of (ag.rewards || [])) {
        const yw = V.parseYearWeekFromTime(r.time);
        if (yw && V.cmpYW(yw, targetYW) > 0) continue;
        const totalScore = r.total_score ?? (r.total && r.total.total_score) ?? 0;
        const econScore = (r.economy && r.economy.score) ?? (r.total && r.total.economy_score) ?? 0;
        const soc = r.social || {};
        const subj = r.subjective || {};
        rows.push(
          "<tr>" +
          '<td class="mono">' + V.esc(r.time) + "</td>" +
          "<td><strong>" + V.esc(ag.name) + "</strong></td>" +
          '<td class="mono">' + V.esc(Number(totalScore).toFixed(4)) + "</td>" +
          '<td class="mono">' + V.esc(Number(soc.combined_score ?? 0).toFixed(4)) + " (aff=" + V.esc(Number(soc.affection_score ?? 0).toFixed(3)) + ", resp=" + V.esc(Number(soc.respect_score ?? 0).toFixed(3)) + ")</td>" +
          '<td class="mono">' + V.esc(Number(subj.score ?? 0).toFixed(2)) + " (pen=" + V.esc(subj.n_penalties ?? 0) + ")</td>" +
          '<td class="mono">' + V.esc(econScore) + "</td>" +
          "</tr>"
        );
      }
    }
    const wrap = document.getElementById("rewardsTableWrap");
    if (wrap) {
      wrap.innerHTML = rows.length
        ? "<table><thead><tr><th>時点</th><th>住民</th><th>Total (z-score)</th><th>Social (PageRank)</th><th>Subjective</th><th>Economy (Δ預金)</th></tr></thead><tbody>" + rows.join("") + "</tbody></table>"
        : '<div class="muted">選択時点までの年次 Life Reward はまだ計算されていません（年末 settle 後に表示されます）。</div>';
    }
    const cfgPre = document.getElementById("configPre");
    if (cfgPre) cfgPre.textContent = JSON.stringify(V.state.bundle.config || {}, null, 2);
  }

  V.renderAgentsTable = renderAgentsTable;
  V.renderAgentDetail = renderAgentDetail;
  V.renderWorldEntities = renderWorldEntities;
  V.renderRewardsAndConfig = renderRewardsAndConfig;
})(window);
