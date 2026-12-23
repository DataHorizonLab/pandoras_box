"use strict";

// Split-JSON web loader for GitHub Pages / HTTP hosting (meta.json + on-demand per-week JSON).
(function (global) {
  const V = global.AgentpiaViewer;
  const loadedWeeksByWorld = new Map();
  const inFlightWeeks = new Map();
  let activeWorldMeta = null;

  function mergeWeekSlice(bundle, wdata) {
    if (!bundle || !wdata || !wdata.week_key) return;
    const wkey = wdata.week_key;
    if (!bundle.history_graphs) bundle.history_graphs = {};
    if (wdata.history_graph) bundle.history_graphs[wkey] = wdata.history_graph;

    if (bundle.spatial && typeof bundle.spatial === "object") {
      if (!bundle.spatial.history_by_week) bundle.spatial.history_by_week = {};
      if (!bundle.spatial.history_by_day) bundle.spatial.history_by_day = {};
      if (!bundle.spatial.daily_events) bundle.spatial.daily_events = {};
      if (wdata.spatial_week) bundle.spatial.history_by_week[wkey] = wdata.spatial_week;
      for (const [dk, dv] of Object.entries(wdata.spatial_days || {})) {
        bundle.spatial.history_by_day[dk] = dv;
      }
      for (const [dk, dv] of Object.entries(wdata.daily_events || {})) {
        bundle.spatial.daily_events[dk] = dv;
      }
    }

    if (!bundle.dialogues || typeof bundle.dialogues !== "object") {
      bundle.dialogues = { by_week: {}, by_day: {}, total_count: 0 };
    }
    if (!bundle.dialogues.by_week) bundle.dialogues.by_week = {};
    if (!bundle.dialogues.by_day) bundle.dialogues.by_day = {};
    if (Array.isArray(wdata.dialogues_week)) {
      bundle.dialogues.by_week[wkey] = wdata.dialogues_week;
    }
    for (const [dk, dv] of Object.entries(wdata.dialogues_days || {})) {
      bundle.dialogues.by_day[dk] = dv;
    }

    if (wdata.resident_daily_days && typeof wdata.resident_daily_days === "object") {
      if (!bundle.resident_daily || typeof bundle.resident_daily !== "object") {
        bundle.resident_daily = { by_day: {} };
      }
      if (!bundle.resident_daily.by_day) bundle.resident_daily.by_day = {};
      for (const [dk, dv] of Object.entries(wdata.resident_daily_days)) {
        bundle.resident_daily.by_day[dk] = dv;
      }
    }
  }

  async function fetchJson(url) {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) throw new Error("HTTP " + res.status + " (" + url + ")");
    return await res.json();
  }

  function getLoadedSet(wid) {
    if (!loadedWeeksByWorld.has(wid)) loadedWeeksByWorld.set(wid, new Set());
    return loadedWeeksByWorld.get(wid);
  }

  async function fetchWeekSlice(worldMeta, wkey) {
    const wid = worldMeta.world_id;
    const loaded = getLoadedSet(wid);
    if (loaded.has(wkey)) return null;
    const cacheKey = wid + "::" + wkey;
    if (inFlightWeeks.has(cacheKey)) return await inFlightWeeks.get(cacheKey);
    const weeksDir = (worldMeta.weeks_dir_rel || ("data/" + wid + "/weeks")).replace(/\/+$/, "");
    const promise = fetchJson(weeksDir + "/" + encodeURIComponent(wkey) + ".json")
      .then(data => {
        loaded.add(wkey);
        return data;
      })
      .finally(() => inFlightWeeks.delete(cacheKey));
    inFlightWeeks.set(cacheKey, promise);
    return await promise;
  }

  async function ensureWeekLoaded(wkey) {
    const b = V.state.bundle;
    if (!b || !b.web_split || !activeWorldMeta || !wkey) return false;
    const wid = b.world_id;
    if (getLoadedSet(wid).has(wkey)) return false;
    V.setStatus("週次データ読込中: <code>" + V.esc(wkey) + "</code>…", false);
    const wdata = await fetchWeekSlice(activeWorldMeta, wkey);
    if (wdata && V.state.bundle && V.state.bundle.world_id === wid) {
      mergeWeekSlice(V.state.bundle, wdata);
      V.setStatus(
        "読込済み: <strong>" + V.esc(wid) + "</strong>（" +
        V.esc(wkey) + " · Web分割読込）",
        false
      );
      return true;
    }
    return false;
  }

  async function loadWorldByMeta(worldMeta) {
    if (!worldMeta || !worldMeta.world_id) return;
    const wid = worldMeta.world_id;
    const metaUrl = worldMeta.meta_rel || ("data/" + wid + "/meta.json");
    V.setStatus("ワールド読込中: <code>" + V.esc(wid) + "</code>…", false);
    const meta = await fetchJson(metaUrl);
    if (worldMeta.format === "genesis_v2" || meta.format === "genesis_v2") {
      if (global.CosmoViewer && global.CosmoViewer.loader) global.CosmoViewer.loader.setActive(false);
      activeWorldMeta = worldMeta;
      V.state.bundle = { world_id: wid, format: "genesis_v2", timeline_keys: meta.epochs || [], latest_year: 0, latest_week: meta.latest_tick || 0 };
      V.refreshWorldSelectorSelection();
      if (global.GenesisViewer && global.GenesisViewer.loader) {
        await global.GenesisViewer.loader.loadGenesisWorld(worldMeta, meta);
      }
      return;
    }
    if (global.GenesisViewer && global.GenesisViewer.loader) {
      global.GenesisViewer.loader.setActive(false);
    }
    if (worldMeta.format === "cosmo_split_v1" || meta.format === "cosmo_split_v1") {
      activeWorldMeta = worldMeta;
      V.state.bundle = { world_id: wid, format: "cosmo_split_v1", timeline_keys: meta.epoch_keys || [], latest_year: 0, latest_week: meta.latest_tick || 0 };
      V.refreshWorldSelectorSelection();
      if (global.CosmoViewer && global.CosmoViewer.loader) {
        await global.CosmoViewer.loader.loadCosmoWorld(worldMeta, meta);
      }
      return;
    }
    if (global.CosmoViewer && global.CosmoViewer.loader) {
      global.CosmoViewer.loader.setActive(false);
    }
    loadedWeeksByWorld.set(wid, new Set());
    activeWorldMeta = worldMeta;

    const keys = meta.timeline_keys || [];
    const latestKey = keys.length ? keys[keys.length - 1] : "";
    if (latestKey) {
      const wdata = await fetchWeekSlice(worldMeta, latestKey);
      if (wdata) mergeWeekSlice(meta, wdata);
    }
    V.loadBundle(meta, "公開データ (" + wid + " / " + (latestKey || "meta") + ")");
  }

  async function loadWorldById(wid) {
    const worlds = (V.state.worldsIndex && V.state.worldsIndex.worlds) || [];
    const meta = worlds.find(w => w.world_id === wid);
    if (!meta) {
      V.setStatus("指定されたワールドが見つかりません: " + V.esc(wid), true);
      return;
    }
    try {
      await loadWorldByMeta(meta);
    } catch (err) {
      V.setStatus("ワールドデータの読み込みに失敗しました: " + V.esc(err.message), true);
    }
  }

  async function bootstrapFromWeb() {
    if (global.location && global.location.protocol === "file:") {
      V.setStatus(
        "ローカル直開き（<code>file://</code>）ではブラウザ制限により分割 JSON の自動取得ができません。" +
        "GitHub Pages または簡易 HTTP サーバーで開くか、右上の「JSON読込」から <code>viewer_bundle.json</code> を選択してください。",
        false
      );
      return false;
    }
    try {
      const idx = await fetchJson("data/worlds_index.json");
      V.state.worldsIndex = idx;
      const worlds = (idx && idx.worlds) || [];
      if (!worlds.length) {
        V.setStatus("公開ワールドが <code>data/worlds_index.json</code> に登録されていません。", false);
        return false;
      }
      const params = new URLSearchParams(global.location ? global.location.search : "");
      const reqWorld = params.get("world");
      const target = worlds.find(w => w.world_id === reqWorld) || worlds[0];
      await loadWorldByMeta(target);
      return true;
    } catch (err) {
      V.setStatus(
        "公開データの自動読込に失敗しました（" + V.esc(err.message) + "）。右上の「JSON読込」から手動読込できます。",
        true
      );
      return false;
    }
  }

  V.webLoader = {
    bootstrapFromWeb,
    loadWorldById,
    ensureWeekLoaded,
  };
})(window);
