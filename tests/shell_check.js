"use strict";

// Run from World View after bootstrap.
(() => {
  const find = selector => document.querySelector(selector);
  const immersive = () => document.body.classList.contains("immersive-world");
  const ids = new Map();
  function check(condition, label) {
    if (!condition) throw new Error(label);
  }
  for (const node of document.querySelectorAll("[id]")) {
    if (node.tagName !== "svg" && node.closest("svg")) continue;
    if (node.id !== "worldDetail" && node.closest("#worldDetail")) continue;
    if (node.id === "graphClearSelBtn") continue;
    check(!ids.has(node.id), "Duplicate " + node.id);
    ids.set(node.id, node);
  }
  function verifyIds() {
    for (const [id, node] of ids) {
      check(document.getElementById(id) === node, "Missing or replaced " + id);
    }
  }
  check(immersive(), "Default World View");
  if (document.body.classList.contains("shell-compact")) find(".shell-reveal").click();
  find("#immersiveNav").querySelector('[aria-label="ナビゲーションを隠す"]').click();
  check(document.body.classList.contains("shell-compact"), "Collapse navigation");
  find(".shell-reveal").click();
  check(!document.body.classList.contains("shell-compact"), "Restore navigation");
  const groups = {
    info: "worldDetail worldPeople worldDialogueFeed worldUnknownCard worldFeed",
    controls: "timeSlider worldDayBar worldIntradayBar worldFilterBar worldFxPreview worldRenderMode " +
      "kpiGrid statusBanner openJsonBtn watchBtn artLayerNote worldPlay",
    tabs: "",
  };
  for (const [name, contents] of Object.entries(groups)) {
    const trigger = find('[data-drawer="' + name + '"]');
    const panel = find("#shell-" + name);
    const transition = panel.style.transition;
    panel.style.transition = "none";
    for (const id of contents.split(" ").filter(Boolean)) {
      check(panel.contains(ids.get(id)), "Missing " + id);
    }
    trigger.click();
    check(!panel.inert && panel.classList.contains("is-open"), name + " open");
    if (panel.getBoundingClientRect) {
      const rect = panel.getBoundingClientRect();
      check(rect.left >= -1 && rect.right <= innerWidth + 1 && rect.top >= 0 && rect.height > 0, name + " bounds");
    }
    panel.style.transition = transition;
    trigger.click();
    check(panel.inert && !panel.classList.contains("is-open"), name + " close");
    trigger.click();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    check(panel.inert, name + " Escape");
  }
  find('[data-drawer="tabs"]').click();
  find('[data-tab="graphTab"]').click();
  check(!immersive() && find("header").contains(ids.get("worldSelect")), "Graph dashboard");
  verifyIds();
  find(".shell-return").click();
  check(immersive() && find("#immersiveNav").contains(ids.get("worldSelect")), "World return");
  verifyIds();
  console.info("Shell checks passed");
})();
