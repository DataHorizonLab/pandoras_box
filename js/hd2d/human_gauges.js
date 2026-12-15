"use strict";

(function (V) {
  const phases = {
    awakening_disoriented: "目覚め・混乱", orientation_cautious: "周囲把握・警戒",
    survival_coping: "環境対処・模索", settlement_creative: "定住・創造",
  };
  const rhythms = { early_bird: "朝型", daytime: "昼型", night_owl: "夜型" };

  function badge(table, key) {
    return typeof key === "string" && Object.hasOwn(table, key) ? '<span class="badge">' + table[key] + "</span>" : "";
  }

  function section(title, source, fields) {
    let rows = "";
    for (const [key, label] of Object.entries(fields)) {
      const value = source?.[key];
      if (!Number.isFinite(value)) continue;
      const percent = Math.round(Math.max(0, Math.min(100, value <= 1 ? value * 100 : value)));
      const load = /strain|fatigue|anxiety|disorientation/.test(key);
      rows += '<label class="human-meter">' + label + '<progress class="' + (load ? "load" : "reserve") +
        '" max="100" value="' + percent + '"></progress>' + percent + "%</label>";
    }
    return rows ? '<div class="world-subtitle">' + title + "</div>" + rows : "";
  }

  V.visionRadius = (agent, ctx) => {
    const env = ctx?.spSnap?.environment;
    const weather = env?.biome_climate?.[agent?.biome_id]?.weather || ctx?.environment?.weather || env?.weather;
    if (["blizzard", "storm"].includes(weather)) return 450 * .55;
    return ["rain", "snow", "fog", "mist"].includes(weather) ? 450 * .78 : 450;
  };

  function awareness(agent, ctx) {
    const known = agent?.awareness;
    if (!known) return "";
    const count = ids => Array.isArray(ids) ? ids.length : 0;
    return '<div class="hd-awareness">視界半径: 約' + Math.round(V.visionRadius(agent, ctx)) +
      " / 認知済: 人 " + count(known.known_agent_ids) + "名・場所 " + count(known.known_location_ids) +
      "か所・地域 " + count(known.known_biome_ids) + "区</div>";
  }

  V.humanGauges = (detail, agent, ctx) => {
    const mental = detail?.mental;
    return badge(phases, mental?.phase) + badge(rhythms, mental?.chronotype) +
      section("身体 · BODY", detail?.health, {
        hydration: "水分", nutrition: "栄養", cold_strain: "寒冷負荷", heat_strain: "暑熱負荷", physical_fatigue: "疲労",
      }) + section("心 · HEART", mental?.heart, {
        disorientation: "戸惑い", anxiety: "不安", belonging: "帰属感", hope: "希望",
      }) + section("精神 · MIND", mental?.mind, {
        agency: "主体性", composure: "冷静さ", curiosity: "好奇心", mental_fatigue: "精神疲労",
      }) + awareness(agent, ctx);
  };
})(window.AgentpiaViewer);
