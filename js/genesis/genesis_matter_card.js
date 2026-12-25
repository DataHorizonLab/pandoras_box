"use strict";

// Matter compendium ("物質図鑑") renderer for the Genesis world tab.
(function (G) {
  const { add, card, fields } = G.tabDom;
  const TEXTURE_KEYS = [
    ["cohesion", "凝集性", "0.50以上で構造維持に寄与"],
    ["mobility", "流動性", "空間移動・拡散しやすさ"],
    ["emissivity", "放射・発光性", "光・熱放射のしやすさ"],
    ["opacity", "不透明度", "光の遮蔽度合い"],
  ];
  const FILTERS = [
    ["all", "すべて"],
    ["present", "世界内に存在"],
    ["composite", "複合のみ"],
    ["reactive", "反応に関与"],
  ];

  const num = value => (typeof value === "number" && Number.isFinite(value) ? value : null);
  const fmt = value => (num(value) === null ? "—" : value.toFixed(3));
  const formulaMap = map => {
    const entries = Object.entries(map || {});
    return entries.length ? entries.map(([id, n]) => id + "×" + n).join(" + ") : "—";
  };

  function profileReading(item) {
    const c = num(item.cohesion), m = num(item.mobility);
    const e = num(item.emissivity), o = num(item.opacity);
    if (c === null || m === null || e === null || o === null) return "物性パラメータ未記録";
    const parts = [
      c >= 0.7 ? "強くまとまり" : c >= 0.4 ? "ほどよくまとまり" : "まとまりにくく",
      m >= 0.7 ? "動きやすく" : m >= 0.35 ? "適度に動き" : "動きにくく",
      o >= 0.7 ? "光を通しにくい" : o >= 0.35 ? "半ば光を通す" : "光を通しやすい",
    ];
    const glow = e >= 0.5 ? "・自ら強く放射する" : e >= 0.2 ? "・わずかに放射する" : "";
    return parts.join("、") + "性質" + glow;
  }

  function traitTags(item) {
    const tags = [];
    const c = num(item.cohesion), m = num(item.mobility);
    const e = num(item.emissivity), o = num(item.opacity);
    if (c !== null) tags.push(c >= 0.65 ? "高凝集" : c >= 0.35 ? "中凝集" : "低凝集");
    if (m !== null) tags.push(m >= 0.65 ? "高流動" : m <= 0.25 ? "低流動" : "中流動");
    if (e !== null && e >= 0.5) tags.push("強発光");
    else if (o !== null) tags.push(o >= 0.7 ? "不透明" : o <= 0.3 ? "透過" : "半透明");
    return tags;
  }

  function buildIndexes(data, frame) {
    const stock = new Map();
    const sites = Array.isArray(frame?.sites) ? frame.sites : [];
    let grandTotal = 0;
    for (const site of sites) {
      for (const [mid, amount] of Object.entries(site.amounts || {})) {
        if (!amount) continue;
        grandTotal += amount;
        const rec = stock.get(mid) || { total: 0, sites: 0, peak: 0, coord: null };
        rec.total += amount;
        rec.sites += 1;
        if (amount > rec.peak) {
          rec.peak = amount;
          rec.coord = [site.q, site.r];
        }
        stock.set(mid, rec);
      }
    }
    if (!stock.size && data.matterStock) {
      for (const [mid, row] of Object.entries(data.matterStock)) {
        if (!Array.isArray(row) || !row[0]) continue;
        grandTotal += row[0];
        stock.set(mid, { total: row[0], sites: row[1], peak: row[2], coord: [row[3], row[4]] });
      }
    }
    const derived = new Map();
    for (const item of data.matterTypes) {
      for (const partId of Object.keys(item.parts || {})) {
        if (!derived.has(partId)) derived.set(partId, []);
        derived.get(partId).push(item.matter_id);
      }
    }
    const reactions = new Map();
    for (const rule of data.interactions) {
      const link = (mid, role) => {
        if (!reactions.has(mid)) reactions.set(mid, []);
        reactions.get(mid).push({ role, rule });
      };
      for (const mid of Object.keys(rule.reactants || {})) link(mid, "原料");
      for (const mid of Object.keys(rule.products || {})) link(mid, "生成");
      if (rule.catalyst) link(rule.catalyst, "触媒");
    }
    return { stock, grandTotal, siteCount: sites.length, derived, reactions };
  }

  function formatRule(rule) {
    const delta = num(rule.delta_free_j);
    const sign = delta === null ? "—" : (delta >= 0 ? "+" + delta : String(delta)) + " J";
    const extras = [
      rule.activation_j !== undefined ? "活性 " + rule.activation_j + " J" : null,
      delta !== null ? "自由収支 " + sign : null,
      rule.rate !== undefined ? "率 " + rule.rate : null,
      rule.catalyst ? "触媒 " + rule.catalyst : null,
    ].filter(Boolean);
    return rule.rule_id + ": " + formulaMap(rule.reactants) + " → " + formulaMap(rule.products) +
      (extras.length ? "（" + extras.join(" · ") + "）" : "");
  }

  function renderTexture(body, item) {
    const block = add(body, "div", undefined, "ga-m-sec");
    add(block, "h3", "質感（基本物性）");
    add(block, "p", profileReading(item), "ga-m-lead");
    for (const [key, label, hint] of TEXTURE_KEYS) {
      const value = num(item[key]);
      const row = add(block, "div", undefined, "ga-m-bar");
      const head = add(row, "div", undefined, "ga-m-bar-head");
      add(head, "span", label + "（" + hint + "）");
      add(head, "strong", fmt(value));
      const meter = add(row, "meter");
      meter.min = 0;
      meter.max = 1;
      meter.value = value ?? 0;
      meter.setAttribute("aria-label", label);
    }
  }

  function renderMutability(body, item, linked, tick) {
    const block = add(body, "div", undefined, "ga-m-sec");
    add(block, "h3", "変質性（熱・結合・反応）");
    const phaseTemp = num(item.phase_temp_j);
    fields(block, {
      "熱変質しきい値 (phase_temp_j)": phaseTemp === null ? "—" : phaseTemp + " J（熱がこの水準で凝集・不透明度が半減）",
      "結合エネルギー (binding_j)": num(item.binding_j) === null ? "—" : item.binding_j + " J",
      "保存荷 (charges)": Array.isArray(item.charges) ? "[" + item.charges.join(", ") + "]" : "—",
    });
    if (!linked.length) {
      add(block, "p", "関与する反応規則なし（T" + tick + " 時点）");
      return;
    }
    const list = add(block, "ul", undefined, "ga-m-list");
    for (const { role, rule } of linked) {
      const li = add(list, "li");
      add(li, "span", role, "ga-pill");
      add(li, "span", " " + formatRule(rule));
    }
  }

  function renderLineageAndStock(body, item, idx, tick) {
    const block = add(body, "div", undefined, "ga-m-sec ga-m-full");
    add(block, "h3", "系譜・存在状況（T" + tick + " 時点）");
    const rec = idx.stock.get(item.matter_id);
    const presence = rec
      ? "総量 " + rec.total + (idx.grandTotal ? "（" + (100 * rec.total / idx.grandTotal).toFixed(1) + "%）" : "") +
        " · " + rec.sites + " / " + idx.siteCount + " 領域" +
        (rec.coord ? " · 最大 (" + rec.coord[0] + "," + rec.coord[1] + ") に " + rec.peak : "")
      : "未生成（設計のみ登録・世界内 0）";
    const children = idx.derived.get(item.matter_id) || [];
    fields(block, {
      "構成元 (parts)": item.parts ? formulaMap(item.parts) : "基本物質（直接定義）",
      "派生物質": children.length ? children.join(", ") : "なし",
      "世界内の存在": presence,
    });
  }

  function renderOrigin(body, item, onJumpToTick) {
    const block = add(body, "div", undefined, "ga-m-sec ga-m-full");
    add(block, "h3", "創世の記録（T" + item.defined_tick + " のマーリン裁定）");
    if (item.origin && (item.origin.purpose || item.origin.statement)) {
      fields(block, {
        "目的": item.origin.purpose || "—",
        "裁定発言": item.origin.statement || "—",
      });
    } else {
      add(block, "p", "登録時裁定の抜粋は未記録（以降の公開データから自動収録）");
    }
    if (typeof onJumpToTick === "function") {
      const jump = add(block, "button", "T" + item.defined_tick + " の世界を開く", "ga-jump");
      jump.type = "button";
      jump.addEventListener("click", () => onJumpToTick(item.defined_tick));
    }
  }

  function renderCard(list, item, idx, tick, onJumpToTick) {
    const box = add(list, "details", undefined, "ga-matter");
    const summary = add(box, "summary", undefined, "ga-m-head");
    add(summary, "strong", item.matter_id);
    add(summary, "span", item.parts ? "複合" : "基本", "ga-pill");
    const rec = idx.stock.get(item.matter_id);
    add(summary, "span", rec ? "実在 " + rec.total + " · " + rec.sites + "領域" : "設計のみ",
      rec ? "ga-pill ga-pill-live" : "ga-pill ga-pill-dim");
    for (const tag of traitTags(item)) add(summary, "span", tag, "ga-pill");
    add(summary, "span", "T" + item.defined_tick, "ga-m-tick");
    const body = add(box, "div", undefined, "ga-m-body");
    renderTexture(body, item);
    renderMutability(body, item, idx.reactions.get(item.matter_id) || [], tick);
    renderLineageAndStock(body, item, idx, tick);
    renderOrigin(body, item, onJumpToTick);
  }

  function render(root, data, onJumpToTick, frame) {
    const items = data.matterTypes || [];
    const section = card(root, "物質図鑑 · " + items.length + " 種");
    section.classList.add("ga-wide");
    if (!items.length) {
      add(section, "p", "この時点ではまだ物質が登録されていません。");
      return;
    }
    const idx = buildIndexes(data, frame);
    const presentCount = items.filter(m => idx.stock.has(m.matter_id)).length;
    const compositeCount = items.filter(m => Boolean(m.parts)).length;
    const reactiveCount = items.filter(m => (idx.reactions.get(m.matter_id) || []).length > 0).length;
    add(section, "p", "実在 " + presentCount + " 種 · 設計のみ " + (items.length - presentCount) +
      " 種 · 複合 " + compositeCount + " 種 · 反応関与 " + reactiveCount + " 種", "ga-m-lead");
    const bar = add(section, "div", undefined, "ga-chips");
    const list = add(section, "div");
    let active = "all";
    const buttons = FILTERS.map(([key, label]) => {
      const btn = add(bar, "button", label, "ga-chip");
      btn.type = "button";
      btn.addEventListener("click", () => { active = key; draw(); });
      return [key, btn];
    });
    function matches(item) {
      if (active === "present") return idx.stock.has(item.matter_id);
      if (active === "composite") return Boolean(item.parts);
      if (active === "reactive") return (idx.reactions.get(item.matter_id) || []).length > 0;
      return true;
    }
    function draw() {
      for (const [key, btn] of buttons) btn.setAttribute("aria-pressed", String(key === active));
      list.replaceChildren();
      const shown = items.filter(matches);
      if (!shown.length) {
        add(list, "p", "条件に一致する物質はありません。");
        return;
      }
      for (const item of shown) renderCard(list, item, idx, data.tick, onJumpToTick);
    }
    draw();
  }

  G.matterCard = { render, profileReading, traitTags };
})(window.GenesisViewer);
