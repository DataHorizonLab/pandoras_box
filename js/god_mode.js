"use strict";

// Observer / God Mode intervention queue builder (including spatial interventions) and audit viewer.
(function (global) {
  const V = global.AgentpiaViewer;

  function showGodError(msg) {
    const el = document.getElementById("godError");
    if (!el) return;
    if (!msg) {
      el.style.display = "none";
      el.textContent = "";
      return;
    }
    el.style.display = "block";
    el.textContent = msg;
  }

  function populateGodTargets() {
    if (!V.state.bundle) return;
    const opSel = document.getElementById("godOpSelect");
    const targetSel = document.getElementById("godTargetSelect");
    const subWrap = document.getElementById("godSubKeyWrap");
    const valInput = document.getElementById("godValueInput");
    if (!opSel || !targetSel || !subWrap || !valInput) return;

    const op = opSel.value;
    subWrap.style.display = (op === "adjust_fulfillment" || op === "adjust_skills" || op === "set_agent_location") ? "flex" : "none";

    if (op === "set_param") {
      const specs = V.state.bundle.observer_param_specs || {};
      targetSel.innerHTML = Object.entries(specs)
        .map(([k, s]) => '<option value="' + V.esc(k) + '">' + V.esc(k) + " (現在: " + V.esc(s.current) + ", " + V.esc(s.min) + "~" + V.esc(s.max) + ")</option>")
        .join("");
      valInput.placeholder = "例: 0.12";
    } else if (op === "set_profile_update_preset") {
      targetSel.innerHTML =
        '<option value="official">official (性格 ±5 / 才能 ±3)</option>' +
        '<option value="paper_b15">paper_b15 (性格 ±3 / 才能 ±5)</option>';
      valInput.placeholder = "（値不要）";
    } else if (op === "move_location") {
      const slocs = (V.state.bundle.spatial && V.state.bundle.spatial.latest && V.state.bundle.spatial.latest.locations) || {};
      const entries = Object.values(slocs).filter(l => l.active !== false);
      targetSel.innerHTML = entries.length
        ? entries.map(l => '<option value="' + V.esc(l.location_id) + '">' + V.esc(l.display_name || l.location_id) + " (" + V.esc(l.x) + ", " + V.esc(l.y) + ")</option>").join("")
        : '<option value="">（空間座標未初期化）</option>';
      valInput.placeholder = "x,y または x,y,w,h (例: 420,210)";
    } else if (op === "set_world_bounds") {
      const b = (V.state.bundle.spatial && V.state.bundle.spatial.coordinate_system && V.state.bundle.spatial.coordinate_system.bounds) || { width: 1000, height: 600 };
      targetSel.innerHTML = '<option value="world">世界境界 (現在: ' + V.esc(b.width) + " × " + V.esc(b.height) + ")</option>";
      valInput.placeholder = "width,height (例: 1200,800)";
    } else if (op === "set_agent_location") {
      targetSel.innerHTML = (V.state.bundle.agents || [])
        .map(a => '<option value="' + V.esc(a.name) + '">' + V.esc(a.name) + "</option>")
        .join("");
      valInput.placeholder = "（値不要・上の欄へ施設IDを入力、空で不明に設定）";
    } else if (op === "close_road" || op === "reopen_road") {
      const roads = (V.state.bundle.spatial && V.state.bundle.spatial.latest && V.state.bundle.spatial.latest.layers && V.state.bundle.spatial.latest.layers.roads) || [];
      targetSel.innerHTML = roads.length
        ? roads.map(r => '<option value="' + V.esc(r.id) + '">' + V.esc(r.id) + " (" + V.esc(r.surface || "dirt") + (r.passable === false ? " · 閉鎖中" : " · 通行可") + ")</option>").join("")
        : '<option value="">（道路データなし）</option>';
      valInput.placeholder = "（値不要）";
    } else if (op === "close_bridge" || op === "repair_bridge") {
      const bridges = (V.state.bundle.spatial && V.state.bundle.spatial.latest && V.state.bundle.spatial.latest.layers && V.state.bundle.spatial.latest.layers.bridges) || [];
      targetSel.innerHTML = bridges.length
        ? bridges.map(b => '<option value="' + V.esc(b.id) + '">' + V.esc(b.id) + (b.passable === false ? "（閉鎖中）" : "（通行可）") + "</option>").join("")
        : '<option value="">（橋データなし）</option>';
      valInput.placeholder = "（値不要）";
    } else {
      targetSel.innerHTML = (V.state.bundle.agents || [])
        .map(a => '<option value="' + V.esc(a.name) + '">' + V.esc(a.name) + "</option>")
        .join("");
      valInput.placeholder = "例: 500 または -10";
    }
  }

  function renderGodPanel() {
    const widEl = document.getElementById("godWorldId");
    if (widEl) widEl.textContent = V.state.bundle ? V.state.bundle.world_id : "-";
    const q = V.getWorldQueue();
    const listEl = document.getElementById("pendingOpsList");
    if (listEl) {
      listEl.innerHTML = q.length
        ? q.map((op, i) =>
            '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;border-bottom:1px solid var(--border);">' +
            '<span class="mono">' + V.esc(JSON.stringify(op)) + "</span>" +
            '<button type="button" data-rm="' + i + '">削除</button></div>'
          ).join("")
        : '<span class="muted">まだ操作がありません。</span>';
      listEl.querySelectorAll("button[data-rm]").forEach(btn => {
        btn.addEventListener("click", () => {
          q.splice(Number(btn.getAttribute("data-rm")), 1);
          renderGodPanel();
        });
      });
    }

    const audit = (V.state.bundle && V.state.bundle.observer_audit) || [];
    const auditEl = document.getElementById("auditLogWrap");
    if (auditEl) {
      auditEl.innerHTML = audit.length
        ? "<table><thead><tr><th>Seq</th><th>時点</th><th>操作</th><th>詳細</th></tr></thead><tbody>" +
          audit.slice().reverse().map(a =>
            '<tr><td class="mono">' + V.esc(a.seq) + '</td><td class="mono">' + V.esc(a.time_str) + '</td><td><span class="badge">' + V.esc(a.op) + "</span></td>" +
            '<td class="mono">' + V.esc(JSON.stringify(a)) + "</td></tr>"
          ).join("") + "</tbody></table>"
        : '<span class="muted">監査ログはまだありません。</span>';
    }
  }

  function bindGodModeEvents() {
    const opSel = document.getElementById("godOpSelect");
    const addBtn = document.getElementById("addOpBtn");
    const clearBtn = document.getElementById("clearQueueBtn");
    const exportBtn = document.getElementById("exportQueueBtn");
    if (!opSel || !addBtn) return;

    opSel.addEventListener("change", populateGodTargets);
    addBtn.addEventListener("click", () => {
      showGodError("");
      if (!V.state.bundle) { showGodError("ワールドを先に読み込んでください。"); return; }
      const op = opSel.value;
      const target = document.getElementById("godTargetSelect").value;
      const subKey = document.getElementById("godSubKeyInput").value.trim();
      const rawVal = document.getElementById("godValueInput").value.trim();
      const reason = document.getElementById("godReasonInput").value.trim();

      let entry = null;
      if (op === "set_param") {
        const spec = (V.state.bundle.observer_param_specs || {})[target];
        const num = Number(rawVal);
        if (!rawVal || !Number.isFinite(num)) { showGodError("有限の数値を入力してください。"); return; }
        if (spec && spec.type === "int" && !Number.isInteger(num)) { showGodError("整数を入力してください。"); return; }
        if (spec && spec.min !== null && num < spec.min) { showGodError("最小値 " + spec.min + " 以上にしてください。"); return; }
        if (spec && spec.max !== null && num > spec.max) { showGodError("最大値 " + spec.max + " 以下にしてください。"); return; }
        entry = { op, path: target, value: num, reason };
      } else if (op === "set_profile_update_preset") {
        entry = { op, preset: target, reason };
      } else if (op === "adjust_deposit" || op === "adjust_vitality") {
        const num = Number(rawVal);
        if (!rawVal || !Number.isFinite(num) || !Number.isInteger(num)) { showGodError("整数の増減値を入力してください。"); return; }
        entry = { op, agent: target, delta: num, reason };
      } else if (op === "adjust_fulfillment" || op === "adjust_skills") {
        const num = Number(rawVal);
        if (!subKey) { showGodError("次元名またはスキル名を入力してください。"); return; }
        if (op === "adjust_fulfillment" && !["mood", "material", "social", "esteem"].includes(subKey)) {
          showGodError("充足度次元は mood / material / social / esteem のいずれかです。");
          return;
        }
        if (!rawVal || !Number.isFinite(num) || !Number.isInteger(num)) { showGodError("整数の増減値を入力してください。"); return; }
        entry = { op, agent: target, deltas: { [subKey]: num }, reason };
      } else if (op === "move_location") {
        if (!target) { showGodError("移動対象の施設がありません。"); return; }
        const nums = rawVal.split(/[,\s]+/).filter(Boolean).map(Number);
        if (nums.length !== 2 && nums.length !== 4) { showGodError("x,y または x,y,width,height を入力してください。"); return; }
        if (nums.some(n => !Number.isFinite(n))) { showGodError("有限の数値を入力してください。"); return; }
        const b = (V.state.bundle.spatial && V.state.bundle.spatial.coordinate_system && V.state.bundle.spatial.coordinate_system.bounds) || { width: 1000, height: 600 };
        if (nums[0] < 0 || nums[0] > b.width || nums[1] < 0 || nums[1] > b.height) {
          showGodError("座標は世界境界 (0.." + b.width + ", 0.." + b.height + ") 内に指定してください。");
          return;
        }
        entry = { op, location_id: target, x: nums[0], y: nums[1], reason };
        if (nums.length === 4) {
          if (nums[2] <= 0 || nums[3] <= 0) { showGodError("幅・高さは正の値にしてください。"); return; }
          entry.width = nums[2];
          entry.height = nums[3];
        }
      } else if (op === "set_world_bounds") {
        const nums = rawVal.split(/[,\s]+/).filter(Boolean).map(Number);
        if (nums.length !== 2 || nums.some(n => !Number.isFinite(n) || n <= 0)) {
          showGodError("正の数値で width,height（例: 1200,800）を入力してください。");
          return;
        }
        entry = { op, width: nums[0], height: nums[1], reason };
      } else if (op === "set_agent_location") {
        entry = { op, agent: target, location_id: subKey || null, reason };
      } else if (op === "close_road" || op === "reopen_road") {
        if (!target) { showGodError("対象の道路がありません。"); return; }
        entry = { op, road_id: target, reason };
      } else if (op === "close_bridge" || op === "repair_bridge") {
        if (!target) { showGodError("対象の橋がありません。"); return; }
        entry = { op, bridge_id: target, reason };
      }
      if (entry) {
        V.getWorldQueue().push(entry);
        renderGodPanel();
      }
    });

    clearBtn?.addEventListener("click", () => {
      if (!V.state.bundle) return;
      V.state.pendingQueuesByWorld[V.state.bundle.world_id] = [];
      renderGodPanel();
    });

    exportBtn?.addEventListener("click", () => {
      showGodError("");
      if (!V.state.bundle) { showGodError("ワールド未読込です。"); return; }
      const q = V.getWorldQueue();
      if (!q.length) { showGodError("保留中の操作がありません。"); return; }
      const payload = {
        world_id: V.state.bundle.world_id,
        batch_id: "ui-" + new Date().toISOString().replace(/[:.]/g, "-"),
        created_at_utc: new Date().toISOString(),
        operations: q,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "pending_interventions.json";
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }

  V.showGodError = showGodError;
  V.populateGodTargets = populateGodTargets;
  V.renderGodPanel = renderGodPanel;
  V.bindGodModeEvents = bindGodModeEvents;
})(window);
