"use strict";

(function (G) {
  function increment(map, key) {
    map[key] = (map[key] ?? 0) + 1;
  }

  function statsAt(source, tick) {
    if (!source || source.steps.length < tick) return null;
    let base = {};
    for (const checkpoint of source.checkpoints) {
      if (checkpoint.total_steps > tick) break;
      base = checkpoint;
    }
    const accepted = { ...base.accepted_by_type };
    const rejected = { ...base.rejected_by_type };
    const reasons = { ...base.rejected_by_reason };
    let failures = base.ruling_failures ?? 0;
    let yes = base.indexed_outcomes_accepted ?? 0;
    let no = base.indexed_outcomes_rejected ?? 0;
    for (let i = base.total_steps ?? 0; i < tick; i++) {
      const [failed, ...changes] = source.patterns[source.steps[i]];
      if (failed) failures++;
      for (const [kind, code] of changes) {
        if (code === null) {
          yes++;
          increment(accepted, kind);
        } else {
          no++;
          increment(rejected, kind);
          increment(reasons, kind + ":" + code);
        }
      }
    }
    return {
      total_steps: tick, merlin_valid_steps: tick - failures, ruling_failures: failures,
      indexed_outcomes_total: yes + no, indexed_outcomes_accepted: yes, indexed_outcomes_rejected: no,
      accepted_by_type: accepted, rejected_by_type: rejected, rejected_by_reason: reasons,
    };
  }

  function sliceAt(meta, ep) {
    const tick = ep.tick;
    const data = meta?.analytics;
    if (!data) return { tick, available: false };
    const settings = {};
    for (const change of data.settings_history) {
      if (change.tick > tick) break;
      settings[change.kind] = change.value;
    }
    let matterStock = null;
    for (const snap of data.stock_history || []) {
      if (snap.tick > tick) break;
      matterStock = snap.stock;
    }
    return {
      tick, available: true, settings, matterStock,
      matterTypes: data.matter_types.filter(item => item.defined_tick <= tick),
      interactions: data.interactions.filter(item => item.defined_tick <= tick),
      milestones: data.milestones.filter(event => event.tick <= tick && (event.published_tick ?? event.tick) <= tick),
      samples: data.samples.filter(row => row[0] <= tick),
      stats: statsAt(data.ruling_stats, tick),
      runConfig: data.run_config,
    };
  }

  G.analytics = { sliceAt };
})(window.GenesisViewer);
