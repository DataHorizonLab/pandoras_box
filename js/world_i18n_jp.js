"use strict";

// Japanese display translation layer for Viewer UI (keeps underlying AI simulation data untouched).
(function (global) {
  const V = global.AgentpiaViewer;

  const SEASON_JP = {
    spring: "春",
    summer: "夏",
    autumn: "秋",
    fall: "秋",
    winter: "冬",
  };

  const WEATHER_JP = {
    clear: "晴れ",
    cloudy: "曇り",
    rain: "雨",
    storm: "嵐",
    snow: "雪",
    blizzard: "吹雪",
    heatwave: "猛暑",
  };

  const STAGE_JP = {
    sapling: "苗木",
    young: "若木",
    mature: "成木",
    old_growth: "古木",
  };

  const MINERAL_JP = {
    stone: "石材",
    iron: "鉄鉱石",
    rare_ore: "希少鉱石",
    clay: "粘土",
    coal: "石炭",
  };

  const CONDITION_JP = {
    pristine: "良好",
    good: "普通",
    fair: "やや摩耗",
    worn: "摩耗",
    damaged: "破損",
    ruined: "損壊",
    collapsed: "崩壊",
  };

  const SURFACE_JP = {
    dirt: "土道",
    gravel: "砂利道",
    paved: "舗装路",
    cobble: "石畳",
    stone: "石造",
    timber: "木造",
    wood: "木造",
    iron: "鉄骨",
    composite: "石木複合",
  };

  const PROJECT_TYPE_JP = {
    build_structure: "新築",
    repair_structure: "建物修繕",
    repair_bridge: "橋修繕",
    upgrade_road: "道路改修",
    workshop: "工房",
    granary: "穀物庫",
    smithy: "鍛冶場",
    clinic: "診療所",
    tavern: "酒場",
    plaza: "広場",
    watchtower: "見張り塔",
  };

  const PROJECT_STATUS_JP = {
    proposed: "提案中",
    recruiting: "仲間募集中",
    gathering_materials: "資材調達中",
    under_construction: "建築中",
    completed: "完成",
    cancelled: "中止",
  };

  const ACTIVITY_TYPE_JP = {
    solo: "単独行動・独り言",
    joint: "共同活動",
    encounter: "偶然の出会い",
    public: "公共イベント",
    contact: "会話・連絡",
  };

  const CATEGORY_JP = {
    creation: "創造・建築",
    achievement: "偉業・実績",
    crime: "犯罪・違反",
    disaster: "災害・異変",
    lifecycle: "世代・人生",
    custom: "出来事",
  };

  const LOCATION_PHRASE_MAP = [
    [/^home\//i, "自宅："],
    [/^loc:/i, ""],
    [/Valley Cafe/gi, "渓谷カフェ"],
    [/Village Smithy/gi, "村の鍛冶場"],
    [/Timber Mill/gi, "製材所"],
    [/Quarry Depot/gi, "採石場"],
    [/Market Square/gi, "市場広場"],
    [/Town Hall/gi, "村役場"],
    [/Community Hall/gi, "集会所"],
    [/River Crossing/gi, "川の渡し場"],
    [/East Bridge/gi, "東の橋"],
    [/West Bridge/gi, "西の橋"],
    [/North-East Ridge/gi, "北東の山地"],
    [/West Upland Terrace/gi, "西の高台"],
    [/South Marsh Basin/gi, "南の低湿地"],
    [/Granary/gi, "穀物庫"],
    [/Workshop/gi, "工房"],
    [/Clinic/gi, "診療所"],
    [/Bakery/gi, "パン屋"],
    [/Tavern/gi, "酒場"],
    [/Library/gi, "図書館"],
    [/Coffee Shop/gi, "コーヒー店"],
    [/Watchtower/gi, "見張り塔"],
    [/Plaza/gi, "広場"],
    [/Park/gi, "公園"],
    [/Bridge/gi, "橋"],
    [/Cottage/gi, "小屋"],
    [/House/gi, "家"],
    [/Home/gi, "自宅"],
  ];

  function lookup(map, val) {
    const key = String(val ?? "").trim().toLowerCase();
    return map[key] || String(val ?? "");
  }

  function trLocation(name) {
    let s = String(name ?? "").trim();
    if (!s) return "";
    for (const [re, rep] of LOCATION_PHRASE_MAP) {
      s = s.replace(re, rep);
    }
    return s;
  }

  function trActivityName(name) {
    let s = String(name ?? "").trim();
    if (!s) return "";
    s = s.replace(/^Encounter-/i, "偶然の出会い：");
    s = s.replace(/^Solo Activity/i, "単独活動");
    s = s.replace(/^Joint Activity/i, "共同活動");
    return trLocation(s);
  }

  function trDialogueText(text, kind) {
    const raw = String(text ?? "").trim();
    if (!raw) return "";
    // Already contains Japanese characters -> return as-is
    if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(raw)) return raw;
    if (/^Mock solo activity/i.test(raw)) return "（単独で作業や身の回りの整理を進めた）";
    if (/^Let's cooperate to build/i.test(raw)) return "「村のためになる施設を一緒に協力して建てよう」";
    if (/cooperate|collaborat/i.test(raw) && /bridge|repair/i.test(raw)) {
      return "「橋や施設の修繕について協力しよう」（原文: " + raw + "）";
    }
    if (kind === "solo") return "💭 " + raw;
    return raw;
  }

  V.jp = {
    season: v => lookup(SEASON_JP, v),
    weather: v => lookup(WEATHER_JP, v),
    stage: v => lookup(STAGE_JP, v),
    mineral: v => lookup(MINERAL_JP, v),
    condition: v => lookup(CONDITION_JP, v),
    surface: v => lookup(SURFACE_JP, v),
    projectType: v => lookup(PROJECT_TYPE_JP, v),
    projectStatus: v => lookup(PROJECT_STATUS_JP, v),
    activityType: v => lookup(ACTIVITY_TYPE_JP, v),
    category: v => lookup(CATEGORY_JP, v),
    location: trLocation,
    activityName: trActivityName,
    dialogueText: trDialogueText,
  };
})(window);
