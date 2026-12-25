"use strict";

(function (G) {
  const { add, card, details, fields, tab } = G.tabDom;
  const SVG = "http://www.w3.org/2000/svg";
  const pools = { 自由: "free_j", 熱: "thermal_j", 運動: "kinetic_j", 弾性: "elastic_j", 結合: "binding_j" };

  function quantities(root, frame) {
    const totals = frame.totals ?? {};
    const strip = add(root, "div", undefined, "ga-strip ga-wide");
    const values = {
      領域: frame.sites.length, 接続: frame.edges.length, 構造: frame.structures.length,
      "総エネルギー (J)": totals.energy_j,
    };
    for (const [label, value] of Object.entries(values)) {
      const tile = add(strip, "div", undefined, "ga-card");
      add(tile, "span", label);
      add(tile, "strong", value ?? "—");
    }
    const section = card(root, "エネルギー内訳");
    for (const [label, key] of Object.entries(pools)) {
      const value = totals[key];
      add(section, "div", label + " · " + (value ?? "—") + " J");
      const bar = add(section, "meter");
      bar.setAttribute("aria-label", label);
      bar.max = totals.energy_j || 1;
      bar.value = value ?? 0;
    }
  }

  function sparkline(parent, samples, column, name) {
    const values = samples.map(row => row[column]);
    const low = Math.min(...values);
    const high = Math.max(...values);
    const start = samples[0][0];
    const span = samples.at(-1)[0] - start;
    add(parent, "div", name + " · " + low + " 〜 " + high);
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 300 40");
    svg.setAttribute("preserveAspectRatio", "none");
    const path = document.createElementNS(SVG, "polyline");
    const points = samples.map(([tick], i) => {
      const x = 2 + 296 * (tick - start) / (span || 1);
      const y = high === low ? 20 : 37 - 34 * (values[i] - low) / (high - low);
      return x + "," + y;
    });
    if (!span) points.push("3,20");
    path.setAttribute("points", points.join(" "));
    svg.append(path);
    parent.append(svg);
  }

  function trends(root, samples) {
    const section = card(root, "推移ミニグラフ");
    if (!samples.length) return;
    add(section, "p", "記録点 T" + samples[0][0] + " 〜 T" + samples.at(-1)[0]);
    sparkline(section, samples, 5, "総エネルギー (J)");
    sparkline(section, samples, 6, "自由エネルギー (J)");
    sparkline(section, samples, 1, "領域数");
    sparkline(section, samples, 4, "登録物質数");
  }

  function rate(count, total) {
    const percent = total ? (100 * count / total).toFixed(1) + "%" : "—";
    return percent + " (" + count + " / " + total + ")";
  }

  function counts(parent, values) {
    if (Object.keys(values).length) fields(parent, values);
    else add(parent, "p", "該当なし");
  }

  function rulings(root, stats) {
    const section = card(root, "マーリン裁定統計");
    if (!stats) return;
    fields(section, {
      有効裁定率: rate(stats.merlin_valid_steps, stats.total_steps),
      "裁定失敗（自然反応の不足を含む）": stats.ruling_failures,
      行動受理率: rate(stats.indexed_outcomes_accepted, stats.indexed_outcomes_total),
    });
    add(section, "h3", "受理された行動");
    counts(section, stats.accepted_by_type);
    add(section, "h3", "拒否された行動");
    counts(section, stats.rejected_by_type);
    counts(details(section, "拒否理由別内訳"), stats.rejected_by_reason);
  }

  G.statisticsTab = tab("rewardsTab", "世界統計", (root, data, frame) => {
    quantities(root, frame);
    trends(root, data.samples);
    rulings(root, data.stats);
    const { sampling_policy, model, seed, enable_thinking } = data.runConfig;
    fields(card(root, "実行設定"), { sampling_policy, model, seed, enable_thinking });
  });
})(window.GenesisViewer);
