"use strict";

(function (G) {
  function add(parent, tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    parent.append(node);
    return node;
  }

  function card(parent, title) {
    const section = add(parent, "section", undefined, "ga-card");
    add(section, "h2", title);
    return section;
  }

  function fields(parent, values) {
    const list = add(parent, "dl");
    for (const [key, value] of Object.entries(values)) {
      add(list, "dt", key);
      add(list, "dd", (value === null || value === undefined) ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value));
    }
  }

  function details(parent, title) {
    const box = add(parent, "details");
    add(box, "summary", title);
    return box;
  }

  function tab(id, title, render) {
    let root, button, label, previous;
    let legacy = [];

    function sync(data, ...args) {
      const host = document.getElementById(id);
      if (!host) return;
      if (!root) {
        button = document.querySelector('[data-tab="' + id + '"]');
        if (button) {
          label = button.textContent;
          button.textContent = title;
        }
        legacy = Array.from(host.children, node => [node, node.style.display]);
        for (const [node] of legacy) node.style.display = "none";
        root = add(host, "div", undefined, "ga-grid");
      }
      if (previous === data) return;
      root.replaceChildren();
      if (data.available) {
        add(root, "strong", title + " · T" + data.tick, "ga-wide");
        render(root, data, ...args);
      } else add(root, "p", "この世界には分析データがありません。", "ga-card");
      previous = data;
    }

    function reset() {
      root?.remove();
      for (const [node, display] of legacy) node.style.display = display;
      if (button) button.textContent = label;
      legacy = [];
      root = button = previous = null;
    }

    return { sync, reset };
  }

  G.tabDom = { add, card, fields, details, tab };
})(window.GenesisViewer);
