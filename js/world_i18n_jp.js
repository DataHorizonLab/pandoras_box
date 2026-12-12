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
    dig_canal: "用水路・導水路開削",
    dredge_canal: "水路浚渫・排水整備",
    repair_structure: "建物修繕",
    repair_bridge: "橋修繕",
    upgrade_road: "道路改修",
    lean_to: "枝の差し掛け小屋",
    hearth: "共同焚き火場・炉",
    crude_shelter: "掘っ立て小屋",
    well: "井戸",
    garden: "共同菜園",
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

  const GENDER_JP = { male: "男性", female: "女性", nonbinary: "ノンバイナリー", other: "その他" };
  const SIZE_JP = { small: "小", medium: "中", large: "大" };
  const KIND_JP = { public: "公共", private: "住居" };
  const MOVE_STATUS_JP = { completed: "到着済", in_progress: "移動中", blocked: "通行止め", cancelled: "中止" };
  const METRIC_JP = {
    vitality: "活力", mood: "気分", material: "物質", social: "社交", esteem: "自尊",
    openness: "開放性", conscientiousness: "誠実性", extraversion: "外向性", agreeableness: "協調性", neuroticism: "繊細さ",
    creativity: "創造力", leadership: "指導力", analytical: "分析力", physical: "身体力", social_grace: "社交力",
    craftsmanship: "工芸力", resilience: "回復力", empathy: "共感力", intellect: "知性", charisma: "魅力",
    athletics: "運動", artistry: "芸術", logic: "論理", diplomacy: "交渉", endurance: "耐久",
  };
  const SKILL_JP = {
    carpentry: "木工", masonry: "石工", smithing: "鍛冶", metalwork: "金工", surveying: "測量",
    architecture: "建築設計", forestry: "林業", mining: "採掘", farming: "農業", baking: "製パン",
    cooking: "料理", medicine: "医療", herbalism: "薬草学", mediation: "調停", logistics: "物流",
    accounting: "会計", teaching: "教育", storytelling: "物語・記録", crafting: "工芸", engineering: "工学",
  };

  const LOCATION_PHRASE_MAP = [
    [/^home\//i, "自宅："],
    [/^loc:/i, ""],
    [/Campfire Clearing/gi, "焚き火の野営広場"],
    [/Crude Shelter/gi, "掘っ立て小屋"],
    [/Timber House/gi, "木造家屋"],
    [/Stone-Foundation House/gi, "石基礎の家"],
    [/Bivouac/gi, "野営地"],
    [/Stockpile/gi, "資材置場"],
    [/Workbench/gi, "作業場"],
    [/Stone Well|Well/gi, "井戸"],
    [/Village Garden|Garden/gi, "共同菜園"],
    [/Stone Foundation for New Workshop/gi, "新工房の石基礎"],
    [/Stone Foundation for Riverside Workshop/gi, "川辺工房の石基礎"],
    [/Stone Foundation for New Tavern/gi, "新酒場の石基礎"],
    [/Stone Granary/gi, "石造穀物庫"],
    [/Valley Cafe/gi, "渓谷カフェ"],
    [/Village Smithy/gi, "村の鍛冶場"],
    [/Timber Mill/gi, "製材所"],
    [/Lumber Yard/gi, "材木置場"],
    [/Quarry Depot/gi, "採石場"],
    [/Market Square/gi, "市場広場"],
    [/Market Hall/gi, "市場ホール"],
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
    [/Arrival Glade/gi, "未開の原野"],
    [/Branch Lean-To/gi, "枝の差し掛け小屋"],
    [/Mirror Lake/gi, "自然の湖"],
    [/Mountain Spring/gi, "山の湧水"],
    [/Lower Outflow River/gi, "下流河川"],
    [/Eastern Bay & Sea/gi, "海・入り江"],
    [/Canal/gi, "用水路"],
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

  const POSITION_PHRASE_MAP = [
    [/Camp\/Pioneer/gi, "開拓団 / 開拓者"],
    [/Settlement\/Water Keeper/gi, "集落 / 水守"],
    [/Settlement\/Toolmaker/gi, "集落 / 道具職人"],
    [/Settlement\/Carpenter/gi, "集落 / 大工"],
    [/Settlement\/Blacksmith/gi, "集落 / 鍛冶師"],
    [/Settlement\/Grower/gi, "集落 / 農夫"],
    [/Settlement\/Provisioner/gi, "集落 / 物資管理"],
    [/Settlement\/Healer/gi, "集落 / 治療師"],
    [/Settlement\/Innkeeper/gi, "集落 / 宿・酒場主"],
    [/Silverbrook Valley Builders Guild\//gi, "銀渓谷 建築ギルド / "],
    [/Silverbrook Valley Smiths Guild\//gi, "銀渓谷 鍛冶ギルド / "],
    [/Silverbrook Valley Scholars Guild\//gi, "銀渓谷 学者ギルド / "],
    [/Silverbrook Valley Mediators Guild\//gi, "銀渓谷 調停ギルド / "],
    [/Silverbrook Valley Provisioners Guild\//gi, "銀渓谷 調達ギルド / "],
    [/Bridgewright and Architect/gi, "橋梁技師・建築家"],
    [/Master Timber Framer/gi, "木造棟梁"],
    [/Master Blacksmith/gi, "鍛冶師親方"],
    [/Stone Mason/gi, "石工"],
    [/Quarry Master/gi, "採石責任者"],
    [/Valley Surveyor/gi, "渓谷測量士"],
    [/Village Mediator and Factor/gi, "村の調停役・交易掛"],
    [/Healer|Physician/gi, "医師・治療師"],
    [/Baker/gi, "パン職人"],
    [/Farmer|Grower/gi, "農夫"],
    [/Forester|Lumberjack/gi, "林業師"],
    [/Miner/gi, "鉱夫"],
    [/Archivist|Chronicler/gi, "記録官"],
    [/Merchant|Trader/gi, "商人"],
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

  function trPosition(name) {
    let s = String(name ?? "").trim();
    if (!s) return "";
    for (const [re, rep] of POSITION_PHRASE_MAP) {
      s = s.replace(re, rep);
    }
    return s;
  }

  function mapMetricKeys(obj) {
    const out = {};
    for (const [k, v] of Object.entries(obj || {})) {
      out[lookup(METRIC_JP, k)] = v;
    }
    return out;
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
    gender: v => lookup(GENDER_JP, v),
    size: v => lookup(SIZE_JP, v),
    kind: v => lookup(KIND_JP, v),
    moveStatus: v => lookup(MOVE_STATUS_JP, v),
    metric: v => lookup(METRIC_JP, v),
    skill: v => lookup(SKILL_JP, v),
    mapMetricKeys,
    position: trPosition,
    location: trLocation,
    activityName: trActivityName,
    dialogueText: trDialogueText,
  };
})(window);
