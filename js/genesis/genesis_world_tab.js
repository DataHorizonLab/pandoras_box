"use strict";

(function (G) {
  const PAGE_SIZE = 100;
  const { add, card, fields, details, tab } = G.tabDom;

  function matter(root, data, onJumpToTick, frame) {
    if (G.matterCard) {
      G.matterCard.render(root, data, onJumpToTick, frame);
      return;
    }
    const section = card(root, "登録済み物質 · " + data.matterTypes.length);
    for (const item of data.matterTypes) {
      const { matter_id, defined_tick, binding_j, ...properties } = item;
      const heading = matter_id + " · T" + defined_tick + " · 結合 " + binding_j + " J";
      fields(details(section, heading), properties);
    }
  }

  function rules(root, data) {
    const section = card(root, "反応規則・世界設定");
    section.classList.add("ga-wide");
    add(section, "h3", "登録済み反応規則 · " + data.interactions.length);
    for (const item of data.interactions) {
      const { rule_id, defined_tick, ...parameters } = item;
      fields(details(section, rule_id + " · T" + defined_tick), parameters);
    }
    const settings = data.settings;
    fields(section, { 時間概念: settings.time_concept, 放射設定: settings.emission });
    for (const [key, title] of [["exchange", "拡散"], ["topology", "空間"], ["outflow", "外部流出"]]) {
      const box = details(section, title + " · " + key);
      if (settings[key]) fields(box, settings[key]);
      else add(box, "p", "未設定");
    }
  }

  function chronicle(root, data, onJumpToTick) {
    const section = card(root, "世界マイルストーン年表（新しい順）");
    section.classList.add("ga-wide");
    if (!data.milestones.length) add(section, "p", "記録なし");
    const list = add(section, "div", undefined, "ga-events");
    let cursor = data.milestones.length;
    function showMore() {
      const stop = Math.max(0, cursor - PAGE_SIZE);
      while (cursor > stop) {
        const event = data.milestones[--cursor];
        const row = add(list, "button", undefined, "ga-event");
        row.type = "button";
        add(row, "strong", "T" + event.tick);
        add(row, "span", event.label);
        add(row, "span", event.detail);
        row.addEventListener("click", () => onJumpToTick(event.tick));
      }
      if (cursor) {
        const more = add(list, "button", "以前の記録を表示");
        more.type = "button";
        more.addEventListener("click", () => {
          more.remove();
          showMore();
        });
      }
    }
    showMore();
  }

  G.worldTab = tab("worldTab", "世界・年表", (root, data, onJumpToTick, frame) => {
    matter(root, data, onJumpToTick, frame);
    rules(root, data);
    chronicle(root, data, onJumpToTick);
  });
})(window.GenesisViewer);
