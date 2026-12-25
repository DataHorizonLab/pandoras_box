"use strict";

// Plan 2 (`genesis_v2`) Roundtable & Inspector Panel (strict textContent rendering, zero fabricated text).
(function (global) {
  const G = (global.GenesisViewer = global.GenesisViewer || {});

  const SPEAKER_JP = {
    melchior: "メルキオール",
    balthasar: "バルタザール",
    casper: "カスパー",
    merlin: "⚖ マーリン裁定",
  };
  const ACTION_JP = {
    define: "物質定義",
    combine: "複合生成",
    interact: "反応規則",
    seed: "初期投入",
    exchange: "拡散設定",
    topology: "空間則",
    emission: "放射源",
    define_time_concept: "時間定義",
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function actionSummary(actions) {
    if (!Array.isArray(actions) || !actions.length) return "静観 []";
    return actions.map(a => ACTION_JP[a.type] || a.type || "?").join(" + ");
  }

  function renderHeader(cardEl, title, onClose) {
    cardEl.replaceChildren();
    const head = el("div", "cosmo-card-head");
    head.appendChild(el("strong", "", title));
    const closeBtn = el("button", "cosmo-close", "×");
    closeBtn.type = "button";
    closeBtn.addEventListener("click", onClose);
    head.appendChild(closeBtn);
    cardEl.appendChild(head);
  }

  function renderRoundBlock(cardEl, title, group) {
    cardEl.appendChild(el("div", "cosmo-row", title));
    for (const key of ["melchior", "balthasar", "casper"]) {
      const entry = group && group[key];
      const name = SPEAKER_JP[key] || key;
      if (!entry) {
        cardEl.appendChild(el("div", "cosmo-sub", name + "：発言不成立"));
        continue;
      }
      const line = name + " [" + actionSummary(entry.actions) + "] " + (entry.statement || entry.purpose || "");
      cardEl.appendChild(el("div", "cosmo-sub", line));
    }
  }

  function renderCouncilPanel(cardEl, epoch, onClose) {
    if (!cardEl || !epoch) return;
    renderHeader(cardEl, "🫖 円卓の茶会 · Step " + epoch.tick, onClose);
    const frame = epoch.frame || {};
    const totals = frame.totals || {};
    const charges = Array.isArray(totals.charges) ? totals.charges.join(",") : "0,0,0,0";
    cardEl.appendChild(el(
      "div",
      "cosmo-sub",
      "保存基底 Q=[" + charges + "] · 自由 " + (totals.free_j || 0) + "J · 熱 " + (totals.thermal_j || 0) +
      "J · 運動 " + (totals.kinetic_j || 0) + "J · 弾性 " + (totals.elastic_j || 0) + "J"
    ));

    const council = epoch.council || {};
    renderRoundBlock(cardEl, "第1巡（独立提案）", council.round1);
    renderRoundBlock(cardEl, "第2巡（相互吟味）", council.round2);

    const merlin = council.merlin;
    if (merlin) {
      cardEl.appendChild(el(
        "div",
        "cosmo-row",
        SPEAKER_JP.merlin + " [" + actionSummary(merlin.actions) + "]"
      ));
      cardEl.appendChild(el("div", "cosmo-sub", "目的：" + (merlin.purpose || "—")));
      cardEl.appendChild(el("div", "cosmo-sub", merlin.statement || "—"));
    } else {
      cardEl.appendChild(el("div", "cosmo-row", SPEAKER_JP.merlin + "：不成立（自然更新のみ）"));
    }

    const outcomes = epoch.outcomes || [];
    if (outcomes.length) {
      cardEl.appendChild(el("div", "cosmo-row", "物理監査・判定結果"));
      for (const o of outcomes.slice(0, 6)) {
        const tag = o.accepted ? "受理 OK" : "棄却 " + (o.code || "ERR");
        const extra = o.shortfall !== null && o.shortfall !== undefined
          ? " (必要:" + JSON.stringify(o.required) + " 実測:" + JSON.stringify(o.actual) + ")"
          : "";
        cardEl.appendChild(el("div", "cosmo-sub", "#" + o.index + " " + tag + " " + (o.path || "") + extra));
      }
    }
    const errs = council.errors || [];
    if (errs.length) {
      const summary = errs.slice(0, 6).map(e => "R" + e.round + ":" + e.speaker + "(" + (e.detail || e.code) + ")").join(" / ");
      cardEl.appendChild(el("div", "cosmo-sub", "形式再試行記録: " + summary));
    }
  }

  function renderInspectPanel(cardEl, hit, epoch, onClose) {
    if (!cardEl || !hit) return;
    if (hit.structure) {
      const st = hit.structure;
      renderHeader(cardEl, "検出構造 " + st.structure_id + " · Step " + epoch.tick, onClose);
      cardEl.appendChild(el("div", "cosmo-sub", "領域数: " + (st.cells ? st.cells.length : 0) + " · 持続: " + st.age + "歩 · 親: " + (st.parent_id || "なし")));
      cardEl.appendChild(el("div", "cosmo-sub", "自己維持: " + st.maintenance + " · 通過量: " + st.throughput + " · 局在度: " + st.localization));
      cardEl.appendChild(el("div", "cosmo-sub", "移動: " + st.mobility + " · 複雑度: " + st.complexity + " · 子数: " + st.offspring + " · 継承度: " + (st.heritability === null ? "—" : st.heritability)));
      const evs = (st.evidence || []).slice(-6).map(e => "T" + e.step + ":" + e.kind).join(", ");
      cardEl.appendChild(el("div", "cosmo-sub", "根拠: " + (evs || "—")));
      const mind = (epoch.organisms || []).find(o => o.structure_id === st.structure_id);
      if (mind) {
        cardEl.appendChild(el("div", "cosmo-row", "個体推論 (Gemma)"));
        cardEl.appendChild(el("div", "cosmo-sub", "思考: " + (mind.thought || "—")));
        cardEl.appendChild(el("div", "cosmo-sub", "行動: " + JSON.stringify(mind.action) + " [" + (mind.accepted ? "OK" : mind.code) + "]"));
        if (mind.accepted && mind.action?.type === "signal" && mind.detail?.content) {
          cardEl.appendChild(el("div", "cosmo-sub", "発信 → " + mind.detail.target + ": 「" + mind.detail.content + "」"));
        }
      }
      return;
    }
    const s = hit.site;
    if (!s) return;
    const p = s.phase || {};
    renderHeader(cardEl, "空間点 (" + s.q + ", " + s.r + ") · Step " + epoch.tick, onClose);
    cardEl.appendChild(el("div", "cosmo-sub", "凝集性 cohesion: " + p.cohesion));
    cardEl.appendChild(el("div", "cosmo-sub", "流動性 mobility: " + p.mobility));
    cardEl.appendChild(el("div", "cosmo-sub", "放射率 emissivity: " + p.emissivity));
    cardEl.appendChild(el("div", "cosmo-sub", "不透明度 opacity: " + p.opacity));
    cardEl.appendChild(el("div", "cosmo-sub", "エネルギー密度: " + p.energy_density + " J/単位"));
  }

  G.panel = { renderCouncilPanel, renderInspectPanel };
})(window);
