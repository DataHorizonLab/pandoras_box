"use strict";

// Cosmogenesis Roundtable Deliberation Panel (zero fabricated lore: renders actual Gemma logs).
(function (global) {
  const C = (global.CosmoViewer = global.CosmoViewer || {});
  const V = global.AgentpiaViewer;

  const MEMBERS = new Map([
    ["melchior", "メルキオール"],
    ["balthasar", "バルタザール"],
    ["casper", "カスパー"]
  ]);
  const ACTIONS = new Map([
    ["genesis", "初期状態確立"],
    ["expand", "空間拡張"],
    ["rift", "地殻裂開"],
    ["contract", "収縮"],
    ["convert", "弾性変換"],
    ["geology", "弾性変換"],
    ["boundary", "境界入力"],
    ["evolve_law", "法則進化"],
    ["emission", "光源変容"],
    ["evolve_light_source", "光源変容"],
    ["define_time_concept", "時間定義"],
    ["bifurcate_multiverse", "分岐"],
    ["observe", "静観"],
    ["none", "静観"]
  ]);
  const RESULTS = new Map([
    ["unanimous", "全会一致"],
    ["majority", "多数決"],
    ["merlin_synthesis", "⚖ マーリン総括"]
  ]);
  const REJECTIONS = new Map([
    ["spatial conditions unmet", "空間条件未達"],
    ["no valid synthesis", "総括不成立"],
    ["genesis already established", "初期状態確立済み"],
    ["no majority", "過半数未達（膠着）"],
    ["phase conditions unmet", "相転移条件未達"],
    ["insufficient elastic energy", "弾性エネルギー不足"],
    ["no incident radiation", "入射放射なし"],
    ["no valid proposals", "有効提案なし"],
    ["proposal rejected", "提案却下"]
  ]);

  function actionText(action) {
    const kind = typeof action === "string" ? action : action.kind || action.type || "?";
    return ACTIONS.get(kind) || kind;
  }

  function statementText(entry) {
    if (!entry || !entry.summary) return "—";
    const actions = entry.proposal ? entry.proposal.actions : entry.actions;
    const kinds = (actions || []).map(actionText).join(", ");
    return V.esc(entry.summary.slice(0, 48) + (kinds ? " [" + kinds + "]" : ""));
  }

  function dialogueHtml(dl) {
    if (!dl.dialogue_triggered || !dl.initial_statements) {
      if (!dl.merlin) return "";
      return Object.entries(dl.statements || {}).map(([id, entry]) =>
        '<div class="cosmo-sub">' + V.esc(id) + " · " + statementText(entry) + "</div>"
      ).join("");
    }
    const finals = dl.statements || {};
    const lines = Object.entries(dl.initial_statements).map(([id, initial]) =>
      '<div class="cosmo-sub">' + V.esc(id) + " · " + statementText(initial) +
      " → " + statementText(finals[id]) + "</div>"
    );
    const title = dl.merlin && lines.length === 3 ? "三賢者の議論（初期発言 → 対話後）" : "初期発言 → 対話後";
    return '<div class="cosmo-sub">' + title + "</div>" + lines.join("");
  }

  function merlinHtml(entry) {
    if (!entry || entry.error || !(entry.summary || entry.proposal)) return "";
    const summary = entry.summary || entry.proposal.purpose || "—";
    return '<div class="cosmo-row"><strong class="cosmo-pill">🧙 マーリン総括</strong> ' +
      statementText({ ...entry, summary }) + "</div>";
  }

  function renderMagiPanel(panelEl, meta, epoch) {
    if (!panelEl) return;
    const wm = (meta && meta.world_mind) || null;
    const hist = (wm && wm.history) || [];
    const epTick = epoch ? Number(epoch.tick || 0) : 0;
    const visible = hist.filter(h => Number(h.tick || 0) <= epTick);
    const decision = epoch && epoch.world_mind;
    if (decision && decision.tick === epTick && decision.deliberation_log && decision.deliberation_log.merlin) {
      if (visible.length && visible[visible.length - 1].tick === epTick) visible.pop();
      visible.push(decision);
    }
    const latest = visible.length ? visible[visible.length - 1] : null;
    const parentId = meta && meta.parent_world_id;
    const tc = (epoch && epoch.time_concept) || (meta && meta.time_concept) || null;
    const ls = (epoch && epoch.light_sources) || (meta && meta.light_sources) || null;
    const tcHtml = tc
      ? '<div class="cosmo-row" style="color:#93c5fd;">⏱ 世界定義の時間: ' + V.esc(tc.era_name || "-") +
        " / 1" + V.esc(tc.unit_name || "周期") + "=" + V.esc(tc.steps_per_cycle) + "step · 束幅" + V.esc(tc.steps_per_bundle) + "step</div>"
      : "";
    const lsHtml = Array.isArray(ls)
      ? '<div class="cosmo-row" style="color:#fcd34d;">☀ 光源(' + ls.length + "): " +
        (ls.length ? ls.map(s => V.esc(s.source_id) + " " + Math.round(Number(s.color_temp_k || 5700)) + "K").join(", ") : "無恒星（熱水光のみ）") + "</div>"
      : "";
    const mvHtml = (parentId
      ? '<div class="cosmo-row" style="color:#c4b5fd;">🌌 分岐宇宙（親: ' + V.esc(parentId) + " / T" + V.esc(meta.branch_tick || 0) + "）</div>"
      : "") + tcHtml + lsHtml;

    if (!hist.length && !visible.length) {
      panelEl.innerHTML =
        '<div class="cosmo-card-head"><strong>🫖 円卓の茶会</strong>' +
        '<button type="button" class="cosmo-close" id="cosmoCloseMagi">×</button></div>' +
        mvHtml +
        '<div class="cosmo-sub">このワールドは純物理モード（WorldMind なし）で生成されています。「円卓の茶会 宇宙」を選ぶと合議ログを閲覧できます。</div>';
    } else {
      const purpose = (latest && latest.purpose) || (wm && wm.current_purpose) || "（未形成）";
      const rows = visible.slice(-5).reverse().map(h => {
        const dl = h.deliberation_log || {};
        const acts = (h.action || []).map(actionText).join(", ") || ACTIONS.get("none");
        const resLbl = RESULTS.get(dl.result) || dl.result || "-";
        const aspTxt = dl.before !== undefined && dl.after !== undefined ? dl.before + "→" + dl.after + "体" : "";
        const members = Array.isArray(dl.members) ? dl.members : [];
        const votesHtml = Object.entries(dl.votes || {}).map(([aid, v]) => {
          const member = members.find(m => m && m.id === aid);
          const name = member && member.label ? `${aid} (${MEMBERS.get(member.label) || member.label})` : aid;
          const sum = (v && v.summary) || "";
          const vt = (v && v.vote) || "?";
          return '<div class="cosmo-sub">· <strong>' + V.esc(name) + "</strong> (→" + V.esc(vt) + "): " + V.esc(sum) + "</div>";
        }).join("");
        const rejection = REJECTIONS.get(h.rejection) || h.rejection;
        const rejHtml = rejection
          ? '<div class="cosmo-sub" style="color:#fca5a5;">拒否: ' + V.esc(rejection) + "</div>"
          : "";
        return (
          '<div class="cosmo-sec"><strong>T' + V.esc(h.tick) + "</strong> · " + V.esc(resLbl) +
          (aspTxt ? " · " + V.esc(aspTxt) : "") +
          ' <span class="cosmo-pill">' + V.esc(acts) + "</span>" +
          (h.purpose ? '<div class="cosmo-row">目的: ' + V.esc(h.purpose) + "</div>" : "") +
          dialogueHtml(dl) + votesHtml + merlinHtml(dl.merlin) + rejHtml + "</div>"
        );
      }).join("");

      const laws = (latest && latest.laws) || {};
      const lawHtml = Object.keys(laws).length
        ? '<div class="cosmo-stats">' +
          "<span>膨張係数 " + Number(laws.expansion_coupling || 1).toFixed(2) + "</span>" +
          "<span>裂開閾値 " + Number(laws.rift_strain_threshold || 0.92).toFixed(2) + "</span>" +
          "<span>熱拡散 " + Number(laws.thermal_diffusion_rate || 0).toFixed(2) + "</span>" +
          "<span>触媒 " + Number(laws.catalysis_coupling || 1).toFixed(2) + "</span></div>"
        : "";

      panelEl.innerHTML =
        '<div class="cosmo-card-head"><strong>🫖 円卓の茶会</strong>' +
        '<button type="button" class="cosmo-close" id="cosmoCloseMagi">×</button></div>' +
        mvHtml +
        '<div class="cosmo-row" style="color:#fde68a;">現在の自己目的: ' + V.esc(purpose) + "</div>" +
        lawHtml +
        (rows || '<div class="cosmo-sub">この時点（T' + V.esc(epTick) + "）より後の合議記録があります。時間を進めてご覧ください。</div>");
    }
    const closeBtn = panelEl.querySelector("#cosmoCloseMagi");
    if (closeBtn) closeBtn.addEventListener("click", () => { panelEl.hidden = true; });
  }

  C.magiPanel = { renderMagiPanel };
})(window);
