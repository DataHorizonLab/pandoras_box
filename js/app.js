"use strict";

// Top-level UI event bindings (tabs, timeline slider, JSON load, world switcher, watch) and bootstrap.
(function (global) {
  const V = global.AgentpiaViewer;
  let sliderSeq = 0;

  function bindCommonEvents() {
    document.querySelectorAll(".tab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
        if (btn.dataset.tab !== "worldMapTab" && V.worldView) V.worldView.stop();
        btn.classList.add("active");
        const tabId = btn.getAttribute("data-tab");
        const panel = document.getElementById(tabId);
        if (panel) panel.classList.add("active");
        if (V.renderTabIfNeeded) V.renderTabIfNeeded(tabId, false);
      });
    });

    document.getElementById("timeSlider")?.addEventListener("input", async e => {
      if (V.worldView) V.worldView.stop();
      const idx = Number(e.target.value);
      V.state.selectedTimeIdx = idx;
      const mySeq = ++sliderSeq;
      const key = V.currentTimeKey();
      if (V.webLoader && key && V.state.bundle && V.state.bundle.web_split) {
        try {
          await V.webLoader.ensureWeekLoaded(key);
        } catch (err) {
          V.setStatus("週次データの読み込みに失敗しました: " + V.esc(err.message), true);
        }
        if (mySeq !== sliderSeq) return;
      }
      V.renderAll();
    });

    document.querySelectorAll(".nodeFilter, .edgeFilter").forEach(cb => {
      cb.addEventListener("change", () => { if (V.renderGraph) V.renderGraph(); });
    });

    document.getElementById("openJsonBtn")?.addEventListener("click", () => {
      document.getElementById("fileInput")?.click();
    });
    document.getElementById("fileInput")?.addEventListener("change", async e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        V.loadBundle(JSON.parse(await f.text()), f.name);
      } catch (err) {
        V.setStatus("JSON 読み込みに失敗しました: " + V.esc(err.message), true);
      }
    });

    document.getElementById("worldSelect")?.addEventListener("change", e => {
      const wid = e.target.value;
      if (!wid) return;
      if (V.webLoader) {
        V.webLoader.loadWorldById(wid);
      }
    });

    // File System Access watch with concurrency guard
    document.getElementById("watchBtn")?.addEventListener("click", async () => {
      if (!global.showOpenFilePicker) {
        V.setStatus("このブラウザは自動監視（File System Access API）に非対応です。「JSON読込」をご利用ください。", true);
        return;
      }
      try {
        const [handle] = await global.showOpenFilePicker({
          types: [{ description: "Viewer Bundle JSON", accept: { "application/json": [".json"] } }],
        });
        V.state.watchHandle = handle;
        if (V.state.watchTimer) clearInterval(V.state.watchTimer);
        const poll = async () => {
          if (V.state.watchInFlight || !V.state.watchHandle) return;
          V.state.watchInFlight = true;
          try {
            const file = await V.state.watchHandle.getFile();
            if (file.lastModified !== V.state.lastWatchMtime) {
              V.state.lastWatchMtime = file.lastModified;
              V.loadBundle(JSON.parse(await file.text()), "自動監視: " + file.name);
            }
          } catch (_) {
            // Transient write in progress; retry next tick
          } finally {
            V.state.watchInFlight = false;
          }
        };
        await poll();
        V.state.watchTimer = setInterval(poll, 3000);
      } catch (_) {}
    });
  }

  function bootstrap() {
    bindCommonEvents();
    if (V.bindGodModeEvents) V.bindGodModeEvents();
    if (V.worldView && V.worldView.bindEvents) V.worldView.bindEvents();

    if (global.__AGENTPIA_WORLDS_INDEX__) {
      V.state.worldsIndex = global.__AGENTPIA_WORLDS_INDEX__;
    }
    if (global.__AGENTPIA_LATEST_BUNDLE__) {
      V.loadBundle(global.__AGENTPIA_LATEST_BUNDLE__, "自動ロード (inline bundle)");
    } else if (V.webLoader) {
      V.webLoader.bootstrapFromWeb();
    }
  }

  bootstrap();
})(window);
