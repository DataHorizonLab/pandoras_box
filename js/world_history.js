"use strict";

// Weekly/daily snapshot extraction and building/activity/resident state projection.
(function (global) {
  const V = global.AgentpiaViewer;
  const I = V.worldInterpolation;

  const TYPE_JP = {
    joint: "共同活動",
    solo: "個人活動",
    public: "公共活動",
    encounter: "偶発的な出会い",
  };
  const STATUS_JP = {
    activity_confirmed: "確定活動位置",
    observer_confirmed: "観測者指定位置",
    observer_override: "観測者指定位置",
    location_unknown: "当日位置不明",
    ambiguous: "複数場所（曖昧）",
    unknown: "未観測",
    unobserved: "未観測",
  };
  const PRECISION_JP = {
    facility_centroid: "施設代表点",
    observer_point: "観測者指定座標",
    exact: "厳密座標",
    unknown: "未確定",
  };
  const SEASON_JP = { spring: "春", summer: "夏", autumn: "秋", winter: "冬" };
  const WEATHER_JP = {
    clear: "晴",
    cloudy: "曇",
    rain: "雨",
    storm: "嵐",
    heatwave: "猛暑",
    snow: "雪",
    blizzard: "吹雪",
  };
  const COLORS_WORLD = [
    "#a6d9ff", "#f0ce82", "#b8e3a2", "#d8bcf1", "#f1acac", "#a3e3d4", "#d8d4ff", "#ffd3a8",
  ];

  function worldHash(s) {
    let h = 2166136261;
    for (const ch of String(s)) {
      h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    }
    return h >>> 0;
  }

  function worldColor(id) {
    return COLORS_WORLD[worldHash(id) % COLORS_WORLD.length];
  }

  function worldShort(s, len) {
    const maxLen = len || 24;
    const arr = Array.from(String(s ?? ""));
    return arr.length > maxLen ? arr.slice(0, maxLen - 1).join("") + "…" : arr.join("");
  }

  function worldDayOf(time) {
    const m = /^Y(\d+)-W(\d+)-(?:activity|schedule|day)-?D(\d+)(?:$|-)/.exec(String(time || ""));
    return m ? [+m[1], +m[2], +m[3]] : null;
  }

  function worldDayKey(yw, day) {
    return (
      "Y" +
      String(yw[0]).padStart(4, "0") +
      "-W" +
      String(yw[1]).padStart(2, "0") +
      "-D" +
      String(day).padStart(2, "0")
    );
  }

  function worldSpatialSnapshot(yw, day) {
    const sp = V.state.bundle && V.state.bundle.spatial;
    if (!sp) return null;
    const dkey = worldDayKey(yw, day);
    if (sp.history_by_day && Object.hasOwn(sp.history_by_day, dkey)) return sp.history_by_day[dkey];
    // Missing daily record: do not display a later day's location as an earlier day's fact.
    return null;
  }

  function worldDays() {
    const g = V.currentGraph();
    const yw = V.currentYW();
    const observed = (g.nodes || [])
      .map(n => worldDayOf(n.activity_time))
      .filter(d => d && V.cmpYW(d, yw) === 0)
      .map(d => d[2]);
    const cfg = Number(
      V.state.bundle && V.state.bundle.config && V.state.bundle.config.time && V.state.bundle.config.time.n_day
    );
    return Math.min(366, Math.max(1, Number.isInteger(cfg) && cfg > 0 ? cfg : 5, ...observed));
  }

  function extractLocations(nodes, spSnap, hasSpatial) {
    if (!hasSpatial) {
      return nodes
        .filter(n => n.node_type === "location")
        .sort((a, b) => String(a.id).localeCompare(String(b.id)));
    }
    const graphLocById = new Map(nodes.filter(n => n.node_type === "location").map(l => [l.id, l]));
    return Object.values(spSnap.locations || {})
      .map(sl => {
        const gl = graphLocById.get(sl.location_id) || {};
        return {
          ...gl,
          id: sl.location_id,
          key: sl.location_key || sl.key || gl.key || "",
          kind: sl.kind || gl.kind || "public",
          name: sl.display_name || gl.name || sl.location_key || sl.key || sl.location_id,
          size: sl.size || gl.size || "medium",
          owner: sl.owner || gl.owner || null,
          x: sl.x,
          y: sl.y,
          width: sl.width,
          height: sl.height,
          active: sl.active !== false,
          durability: sl.durability,
          condition: sl.condition,
          material_quality: sl.material_quality,
          craftsmanship: sl.craftsmanship,
          age_days: sl.age_days,
          built_by: Array.isArray(sl.built_by) ? sl.built_by : [],
        };
      })
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }

  function buildLegacyPlacement(a, aaExec, aaSched, homeLoc, resolve, byId, yw, day) {
    const ids = new Set(aaExec.map(x => resolve(x.location)?.id || null));
    const location = ids.size === 1 && !ids.has(null) ? byId.get([...ids][0]) : null;
    const status = location ? "activity_confirmed" : ids.size > 1 ? "ambiguous" : "location_unknown";
    const reason =
      aaExec.length === 0
        ? "活動場所の記録なし"
        : location
          ? "記録された活動場所"
          : ids.size > 1
            ? "複数／不明な活動場所"
            : "活動場所の記録なし";
    return {
      a,
      acts: aaExec,
      scheduledActs: aaSched,
      location,
      home: homeLoc,
      status,
      precision: location ? "facility_centroid" : "unknown",
      x: null,
      y: null,
      intradayState: location ? "staying" : "unknown",
      facingLeft: false,
      activeMovement: null,
      destinationLoc: null,
      etaMinute: null,
      currentActivityName: null,
      movements: [],
      blockedMovements: [],
      windows: [],
      observed_at: location ? worldDayKey(yw, day) : null,
      source: location ? "activity_log" : null,
      last_confirmed: null,
      last_confirmed_loc: null,
      candidate_location_ids: [],
      reason,
    };
  }

  const projectedSnapshots = new WeakMap();
  function spatialWithBounds(recorded, coordinates) {
    if (!recorded || recorded.coordinate_system?.bounds || !coordinates?.bounds) return recorded;
    if (projectedSnapshots.get(recorded)?.coordinate_system !== coordinates) {
      projectedSnapshots.set(recorded, { ...recorded, coordinate_system: coordinates });
    }
    return projectedSnapshots.get(recorded);
  }

  function projectWorldState(day, minuteOfDay) {
    const g = V.currentGraph();
    const yw = V.currentYW();
    const nodes = g.nodes || [];
    const edges = g.edges || [];
    const recorded = worldSpatialSnapshot(yw, day);
    const coordinates = V.state.bundle?.spatial?.coordinate_system;
    const spSnap = spatialWithBounds(recorded, coordinates);
    const hasSpatial = Boolean(spSnap && spSnap.coordinate_system && spSnap.locations);
    const locs = extractLocations(nodes, spSnap, hasSpatial);
    const agents = nodes
      .filter(n => n.node_type === "agent")
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const allDayActs = nodes
      .filter(n => n.node_type === "activity")
      .filter(n => {
        const t = worldDayOf(n.activity_time);
        return t && V.cmpYW(t, yw) === 0 && t[2] === day;
      });
    const executedActs = allDayActs.filter(a => a.execution_status !== "scheduled");
    const scheduledActs = allDayActs.filter(a => a.execution_status === "scheduled");
    const events = nodes.filter(
      n =>
        n.node_type === "public_event" &&
        Number(n.start_year) === yw[0] &&
        Number(n.start_week) === yw[1] &&
        Number(n.start_day) === day
    );
    const homes = new Map(edges.filter(e => e.edge_type === "OWNS_HOME").map(e => [e.src, e.dst]));
    const byId = new Map(locs.map(l => [l.id, l]));
    const resolve = v => {
      if (!v || typeof v !== "string") return null;
      const matches = locs.filter(l => [l.id, l.key, l.name].some(k => k === v));
      return matches.length === 1 ? matches[0] : null;
    };

    const placements = new Map();
    const byLoc = new Map(locs.map(l => [l.id, []]));
    const ghostByLoc = new Map(locs.map(l => [l.id, []]));
    const dayMovements = hasSpatial && Array.isArray(spSnap.movements) ? spSnap.movements : [];
    const dayWindows = hasSpatial && Array.isArray(spSnap.activity_windows) ? spSnap.activity_windows : [];
    const minute = Number(minuteOfDay || 0);
    const hasMovements = I.validTimedMovements(dayMovements).length > 0;

    for (const a of agents) {
      const aaExec = executedActs.filter(x => (x.participants || []).includes(a.name));
      const aaSched = scheduledActs.filter(x => (x.participants || []).includes(a.name));
      const homeLoc = byId.get(homes.get(a.id)) || null;
      const agentMovements = dayMovements
        .filter(m => m.agent_id === a.id)
        .sort((m1, m2) => Number(m1.start_minute || 0) - Number(m2.start_minute || 0));
      const agentWindows = dayWindows
        .filter(w => w.agent_id === a.id)
        .sort((w1, w2) => Number(w1.start_minute || 0) - Number(w2.start_minute || 0));

      if (hasSpatial) {
        const sa = (spSnap.agents || {})[a.id] || null;
        const r = I.resolveAgentIntradayState(sa, agentMovements, agentWindows, byId, minute, STATUS_JP);
        const lc = sa?.last_confirmed || null;
        const lcLoc = lc?.location_id ? byId.get(lc.location_id) || null : null;
        const p = {
          a, acts: aaExec, scheduledActs: aaSched,
          location: r.px !== null ? r.locObj : null, home: homeLoc, status: r.status,
          precision: r.intradayState === "moving" ? "exact" : sa?.precision || "unknown",
          x: r.px, y: r.py, intradayState: r.intradayState, facingLeft: r.facingLeft,
          activeMovement: r.activeMovement, destinationLoc: r.destinationLoc, etaMinute: r.etaMinute,
          currentActivityName: r.currentActivityName, movements: agentMovements,
          blockedMovements: r.blockedMovements, windows: agentWindows,
          observed_at: sa?.observed_at || null, source: sa?.source || null,
          last_confirmed: lc, last_confirmed_loc: lcLoc,
          candidate_location_ids: sa?.candidate_location_ids || [], reason: r.stateLabel,
        };
        placements.set(a.id, p);
        if (r.px !== null && r.locObj && byLoc.has(r.locObj.id)) byLoc.get(r.locObj.id).push(p);
        else if (r.px === null && lc && lcLoc && ghostByLoc.has(lcLoc.id)) ghostByLoc.get(lcLoc.id).push(p);
      } else {
        const p = buildLegacyPlacement(a, aaExec, aaSched, homeLoc, resolve, byId, yw, day);
        placements.set(a.id, p);
        if (p.location) byLoc.get(p.location.id).push(p);
      }
    }

    const environment = hasSpatial && spSnap.environment ? spSnap.environment : null;
    const humanProjects = hasSpatial && spSnap.human_projects ? Object.values(spSnap.human_projects) : [];
    return {
      day, g, yw, spSnap, hasSpatial, hasMovements, dayMovements, dayWindows, minute,
      environment, humanProjects, locs, agents, acts: allDayActs,
      executedActs, scheduledActs, events, placements, byLoc, ghostByLoc, resolve,
    };
  }

  V.worldHistory = {
    TYPE_JP,
    STATUS_JP,
    PRECISION_JP,
    SEASON_JP,
    WEATHER_JP,
    worldHash,
    worldColor,
    worldShort,
    worldDayOf,
    worldDayKey,
    worldSpatialSnapshot,
    worldDays,
    projectWorldState,
  };
})(window);
