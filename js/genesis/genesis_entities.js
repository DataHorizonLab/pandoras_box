"use strict";

(function (G) {
  const byId = id => document.getElementById(id);
  const fields = ["structure_id", "organism_id", "agent_id", "cells", "age", "maintenance", "throughput",
    "localization", "mobility", "complexity", "parent_id", "offspring", "heritability", "evidence"];
  const originals = new Map();
  let selected = null;
  let tabList, tabDetail;

  function element(tag, text, className = "") {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
  }

  function records(frame) {
    return ["structure", "organism", "agent"].flatMap(type =>
      (frame[type + "s"] || []).map(data => {
        const id = data[type + "_id"] ?? data.id ?? data.structure_id;
        return { key: type + ":" + id, id, data };
      }).filter(item => item.id != null)
    );
  }

  function describe(data, mind) {
    const lines = [];
    if (mind) {
      lines.push("思考  " + (mind.thought || "—"));
      lines.push("行動  " + JSON.stringify(mind.action) + " (" + (mind.accepted ? "受理" : mind.code) + ")");
      if (mind.accepted && mind.action?.type === "signal" && mind.detail?.content) {
        lines.push("発信 → " + mind.detail.target + "  「" + mind.detail.content + "」");
      }
      lines.push("");
    }
    for (const key of fields) {
      if (!Object.hasOwn(data, key)) continue;
      lines.push(key === "cells" ? "cells.length  " + data.cells.length : key + "  " + JSON.stringify(data[key]));
    }
    return lines.join("\n");
  }

  function mount() {
    const legacy = byId("agentsTable").closest(".split");
    const split = element("div", "", "split");
    const left = element("div", "", "card");
    const right = element("div", "", "card");
    tabList = element("div", "", "scroll-box world-person-list");
    tabDetail = element("div", "", "scroll-box");
    left.append(element("h2", "観測された構造・生物"), tabList);
    right.append(element("h2", "観測値と証拠"), tabDetail);
    split.append(left, right);
    legacy.after(split);
    const people = byId("worldPeople");
    const feed = byId("worldFeed");
    const title = people.previousElementSibling.firstChild;
    const timeline = byId("timeSlider");
    const heading = timeline.previousElementSibling;
    const hidden = [legacy, byId("worldUnknownCard"), people.nextElementSibling,
      byId("kpiGrid"), byId("timeLabel").nextElementSibling];
    const displays = hidden.map(el => el.style.display);
    const play = byId("worldPlay");
    const wasDisabled = play.disabled;
    play.disabled = true;
    const label = title.textContent;
    for (const el of [heading, people, feed, feed.previousElementSibling, byId("worldDetail"), byId("worldPeopleCount")]) {
      originals.set(el, [...el.childNodes]);
    }
    hidden.forEach(el => { el.style.display = "none"; });
    heading.textContent = "観測時点";
    title.textContent = "観測対象一覧 ";
    feed.previousElementSibling.textContent = "円卓の茶会 · マーリンの裁定";
    return () => {
      split.remove();
      play.disabled = wasDisabled;
      title.textContent = label;
      hidden.forEach((el, i) => { el.style.display = displays[i]; });
      for (const [el, children] of originals) el.replaceChildren(...children);
      originals.clear();
    };
  }

  let unmount;
  function sync(ep) {
    unmount ??= mount();
    const items = records(ep.frame || {});
    const sites = ep.frame?.sites || [];
    const edges = ep.frame?.edges?.length ?? 0;
    const state = sites.every(site => site.phase?.cohesion < 0.5) ? "・低凝集状態" : "";
    const empty = sites.length
      ? `高凝集の持続構造・生物：0件（現在 ${sites.length}領域・${edges}接続${state}／登録物質は「世界・年表」で確認）`
      : "0件 · 空間領域・持続構造はまだありません";
    const active = items.find(item => item.key === selected) || items[0];
    selected = active?.key ?? null;
    byId("worldPeopleCount").textContent = items.length + "件";
    const ruling = ep.council?.merlin;
    byId("worldFeed").textContent = ruling
      ? [ruling.purpose, ruling.statement, JSON.stringify(ruling.actions)].filter(Boolean).join(" · ")
      : "この時点の裁定記録はありません";
    for (const list of [byId("worldPeople"), tabList]) {
      list.replaceChildren();
      if (!items.length) list.textContent = empty;
      for (const item of items) {
        const size = item.data.cells ? " · cells " + item.data.cells.length : "";
        const button = element("button", item.key + size);
        button.type = "button";
        button.setAttribute("aria-pressed", String(item === active));
        button.addEventListener("click", () => {
          selected = item.key;
          sync(ep);
        });
        list.append(button);
      }
    }
    const minds = new Map((ep.organisms || []).map(o => [o.structure_id, o]));
    for (const detail of [byId("worldDetail"), tabDetail]) {
      const body = element("div", active ? describe(active.data, minds.get(active.id)) : empty, "mono");
      body.style.whiteSpace = "pre-wrap";
      body.style.overflowWrap = "anywhere";
      detail.replaceChildren(body);
    }
  }

  function reset() {
    unmount?.();
    unmount = null;
    selected = null;
    tabList = tabDetail = null;
  }

  G.entities = { sync, reset, records, describe };
})(window.GenesisViewer);
