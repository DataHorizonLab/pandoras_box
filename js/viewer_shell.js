"use strict";

(() => {
  const byId = id => document.getElementById(id);
  const find = selector => document.querySelector(selector);
  const world = byId("worldMapTab");
  const map = byId("worldMapWrap");
  const tabs = find(".tabs");
  const home = tabs.querySelector('[data-tab="worldMapTab"]');
  const play = byId("worldPlay");
  const selector = byId("worldSelect");

  function element(tag, parent, label = "") {
    const node = document.createElement(tag);
    node.textContent = label;
    parent.append(node);
    return node;
  }

  function button(parent, label, action) {
    const node = element("button", parent, label);
    node.type = "button";
    node.addEventListener("click", action);
    return node;
  }

  const nav = element("nav", document.body);
  nav.id = "immersiveNav";
  nav.setAttribute("aria-label", "世界の観測");
  const brand = element("strong", nav, "VOID GARDEN");
  const clock = element("span", nav);
  clock.className = "shell-clock";
  const quick = button(nav, "▶", () => play.click());
  const reveal = button(document.body, "☰", () => setCompact(false));
  reveal.className = "shell-reveal";
  reveal.setAttribute("aria-label", "ナビゲーションを表示");
  const back = button(find("header"), "← VOID GARDEN", () => home.click());
  back.className = "shell-return";
  const toast = button(document.body, "", () => {
    toggle("info");
    panels.get("info").panel.scrollTop = 0;
  });
  toast.className = "shell-toast";
  toast.hidden = true;
  const panels = new Map();
  let current = null;

  function toggle(name) {
    toast.hidden = true;
    current = current === name ? null : name;
    for (const [key, { trigger, panel }] of panels) {
      const open = current === key;
      trigger.setAttribute("aria-expanded", String(open));
      panel.inert = !open;
      panel.classList.toggle("is-open", open);
    }
  }

  function close() {
    const previous = panels.get(current);
    toggle(null);
    previous?.trigger.focus();
  }

  function drawer(name, icon, label) {
    const trigger = button(nav, icon, () => toggle(name));
    trigger.dataset.drawer = name;
    trigger.title = label;
    trigger.setAttribute("aria-label", label);
    element("span", trigger, " " + label);
    const panel = element("aside", world);
    panel.id = "shell-" + name;
    panel.className = "shell-panel";
    panel.setAttribute("aria-label", label);
    trigger.setAttribute("aria-controls", panel.id);
    const head = element("div", panel, icon + " " + label);
    head.className = "shell-head";
    button(head, "✕", close).setAttribute("aria-label", "閉じる");
    panels.set(name, { trigger, panel });
    return panel;
  }

  const info = drawer("info", "👤", "詳細・住民");
  const controls = drawer("controls", "🎛️", "操作・設定");
  const menu = drawer("tabs", "📊", "タブ・分析");
  const collapse = button(nav, "⌃", () => setCompact(true));
  collapse.setAttribute("aria-label", "ナビゲーションを隠す");
  collapse.title = "ナビゲーションを隠す";

  function setCompact(compact) {
    if (compact) toggle(null);
    document.body.classList.toggle("shell-compact", compact);
  }
  info.append(byId("worldDetail").closest(".card").parentElement,
    byId("worldUnknownCard"), byId("worldFeed").closest(".card"));

  // Keep exact insertion points for the shared dashboard nodes.
  const shared = [selector, find("header .toolbar"), byId("statusBanner"),
    byId("kpiGrid"), find(".timeline-bar"), tabs].map(node => {
    const anchor = document.createComment("dashboard");
    node.before(anchor);
    return { node, anchor };
  });
  const [, toolbar, status, kpis, timeline] = shared.map(item => item.node);
  const settings = element("div", controls);
  settings.className = "card";
  settings.append(find(".world-head"), byId("worldDayBar"), byId("worldIntradayBar"),
    byId("worldFilterBar"), find(".world-map-footer"), byId("artLayerNote"));

  function syncView() {
    const active = world.classList.contains("active");
    document.body.classList.toggle("immersive-world", active);
    setCompact(false);
    toggle(null);
    if (active) {
      brand.after(selector);
      settings.before(toolbar, status, timeline);
      controls.append(kpis);
      menu.append(tabs);
    } else {
      for (const { node, anchor } of shared) anchor.after(node);
    }
  }

  function syncClock() {
    const day = byId("worldDayLabel").textContent.match(/D\d+/)?.[0] || "—";
    const time = [byId("timeLabel").textContent, day, byId("worldTimeClock").textContent].join(" ");
    if (clock.textContent !== time) clock.textContent = time;
    const playing = play.getAttribute("aria-pressed") === "true";
    quick.textContent = playing ? "Ⅱ" : "▶";
    quick.title = play.textContent;
    quick.setAttribute("aria-label", playing ? "停止" : "再生");
    quick.setAttribute("aria-pressed", String(playing));
    quick.disabled = play.disabled;
  }

  const observer = new MutationObserver(syncClock);
  for (const id of ["timeLabel", "worldDayLabel", "worldTimeClock", "worldPlay"]) {
    observer.observe(byId(id), { childList: true, subtree: true, characterData: true,
      attributeFilter: ["aria-pressed", "disabled"] });
  }
  tabs.addEventListener("click", event => {
    if (event.target.closest(".tab-btn")) syncView();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && current) close();
  });

  // Only show a prompt if the map click actually rendered a new detail.
  let timeout;
  map.addEventListener("click", () => {
    const previous = find("#worldDetail .world-detail-title");
    requestAnimationFrame(() => {
      const title = find("#worldDetail .world-detail-title");
      if (current || !title || title === previous) return;
      toast.textContent = title.textContent + " の詳細を見る ▸";
      toast.hidden = false;
      clearTimeout(timeout);
      timeout = setTimeout(() => { toast.hidden = true; }, 5000);
    });
  }, true);

  syncClock();
  syncView();
  // Leave a small menu handle after the initial preview, unless already in use.
  const preview = setTimeout(() => {
    if (!current && world.classList.contains("active")) setCompact(true);
  }, 3500);
  for (const type of ["pointerdown", "keydown", "focusin", "click"]) {
    document.addEventListener(type, () => clearTimeout(preview), { once: true, capture: true });
  }
})();
