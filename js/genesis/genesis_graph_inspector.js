"use strict";

(function (G) {
  const labels = new Map([
    ["ADOPTED", "裁定に採用（完全一致）"], ["ALIGNED", "一致"], ["CONTESTED", "相違"],
    ["REPLICATED_FROM", "複製元"], ["TRANSFERRED_TO", "物質移動"], ["TARGETED_CELL", "セル指定"],
  ]);
  const types = new Map([
    ["roundtable", "円卓の茶会"], ["structure", "構造"], ["organism", "生物"], ["agent", "エージェント"],
  ]);
  const title = type => labels.get(type) ?? type;
  const key = e => JSON.stringify([e.src, e.dst, e.edge_type, e.directed]);
  const arrow = e => e.directed ? "→" : "↔";

  function element(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }

  function details(host, heading, value) {
    const section = document.createElement("details");
    section.append(element("summary", heading), element("div", JSON.stringify(value, null, 2)));
    host.append(section);
  }

  function validation(row) {
    return row.edge_type === "ADOPTED"
      ? `（環境検証 受理 ${row.accepted_count} / 却下 ${row.rejected_count}）` : "";
  }

  function partners(host, rows, id, name) {
    const groups = new Map();
    for (const row of rows) {
      const outgoing = row.src === id;
      const direction = row.directed && !outgoing ? "←" : arrow(row);
      const heading = direction + " " + title(row.edge_type);
      if (!groups.has(heading)) {
        groups.set(heading, { edge_type: row.edge_type, count: 0, accepted_count: 0, rejected_count: 0, items: [] });
      }
      const group = groups.get(heading);
      group.count += row.count;
      group.accepted_count += row.accepted_count ?? 0;
      group.rejected_count += row.rejected_count ?? 0;
      group.items.push({ row, direction, partner: name(outgoing ? row.dst : row.src) });
    }
    if (!groups.size) host.append(element("div", "関係なし"));
    for (const [heading, group] of groups) {
      host.append(element("strong", `${heading} ${group.count}件${validation(group)}`));
      for (const { row, direction, partner } of group.items.sort((a, b) => b.row.count - a.row.count)) {
        host.append(element("div", `${direction} ${partner} ${row.count}件（最終 T${row.last_tick}）`));
      }
    }
  }

  function observations(host, node, ep) {
    if (node.node_type !== "roundtable") {
      const item = G.entities.records(ep.frame || {}).find(record => record.key === node.id);
      if (item) host.append(element("div", G.entities.describe(item.data)));
      if (node.active === false) host.append(element("div", `最終観測 T${node.last_seen_tick}`));
      return item?.data;
    }
    const speaker = node.id.split(":")[1];
    const c = ep.council || {};
    return speaker === "merlin" ? { 裁定: c.merlin, 環境検証: ep.outcomes }
      : { 第1巡: c.round1?.[speaker], 第2巡: c.round2?.[speaker] };
  }

  function events(host, edges, node, name) {
    if (node?.id === "roundtable:merlin" && !edges.some(e => e.edge_type === "ADOPTED")) {
      host.append(element("div", "この歩では、マーリンの裁定と完全一致する第2巡の提案はありません。"));
    } else if (!edges.length) {
      host.append(element("div", "該当する関係はありません。"));
    }
    for (const e of edges) {
      const result = e.edge_type === "ADOPTED" ? (e.evidence.accepted ? " · 受理" : " · 却下") : "";
      const round = e.evidence?.round;
      const when = round ? `第${round}巡` : `発生 T${e.tick}`;
      const pair = `${name(e.src)} ${arrow(e)} ${name(e.dst)}`;
      host.append(element("div", `${pair} · ${title(e.edge_type)} · ${when}${result}`));
    }
  }

  function evidence(host, ep, node, edges, observed, name) {
    const section = document.createElement("details");
    section.append(element("summary", "この1歩の根拠・発言"));
    function statement(label, data, index) {
      if (!data) return;
      section.append(element("strong", label));
      if (data.statement) section.append(element("div", data.statement));
      if (data.purpose) section.append(element("div", "目的 · " + data.purpose));
      const actions = index == null ? data.actions : data.actions?.[index];
      if (actions) section.append(element("div", JSON.stringify(actions, null, 2)));
    }
    if (node && node.node_type !== "roundtable" && observed?.evidence) {
      section.append(element("div", JSON.stringify(observed.evidence, null, 2)));
    }
    if (node?.node_type === "roundtable") {
      for (const [label, data] of Object.entries(observed)) {
        if (label !== "環境検証") statement(label, data);
      }
    }
    for (const edge of edges) {
      const proof = edge.evidence;
      section.append(element("strong", `${name(edge.src)} ${arrow(edge)} ${name(edge.dst)} · ${title(edge.edge_type)}`));
      if (!node && proof?.round) {
        const round = ep.council?.["round" + proof.round];
        const source = edge.edge_type === "ADOPTED" ? ep.council?.merlin : round?.[edge.src.split(":")[1]];
        statement(name(edge.src), source, proof.ruling_index ?? proof.src_index);
        statement(name(edge.dst), round?.[edge.dst.split(":")[1]], proof.proposal_index ?? proof.dst_index);
      }
      section.append(element("div", JSON.stringify(proof, null, 2)));
    }
    if (section.childNodes.length === 1) section.append(element("div", "この歩の根拠・発言はありません。"));
    host.append(section);
  }

  function render(ep, selection, clear) {
    const panel = document.getElementById("nodeInspector");
    panel.replaceChildren();
    const graph = ep.graph;
    if (!graph) return;
    if (!selection) {
      panel.textContent = "ノードまたは関係バッジをタップすると、累計・単歩の関係と根拠を表示します。";
      return;
    }
    const names = new Map(graph.nodes.map(n => [n.id, n.name]));
    const name = id => names.get(id) ?? id;
    const node = selection.node_type ? selection : null;
    const match = e => node ? e.src === node.id || e.dst === node.id : key(e) === key(selection);
    const rows = graph.aggregates?.filter(match);
    const edges = graph.edges.filter(match);
    const host = document.createElement("div");
    host.style.whiteSpace = "pre-wrap";
    host.style.overflowWrap = "anywhere";
    const button = element("button", "選択解除");
    button.addEventListener("click", clear);
    const heading = node
      ? [node.name, types.get(node.node_type) ?? node.node_type, node.role].filter(Boolean).join(" ／ ")
      : `${name(selection.src)} ${arrow(selection)} ${name(selection.dst)} ／ ${title(selection.edge_type)}`;
    host.append(element("h3", heading), button);
    const observed = node && observations(host, node, ep);
    if (rows) {
      host.append(element("h4", `累計（T1〜T${graph.tick}）`));
      if (node) partners(host, rows, node.id, name);
      else for (const row of rows) {
        host.append(element("div", `${row.count}件 · T${row.first_tick}〜T${row.last_tick}${validation(row)}`),
          element("div", `根拠の最終掲載 T${row.last_published_tick}`));
      }
    }
    host.append(element("h4", `この1歩（T${graph.tick}）`));
    events(host, edges, node, name);
    evidence(host, ep, node, edges, observed, name);
    details(host, "詳細データ (JSON)", { node, observed, aggregates: rows, edges });
    panel.append(host);
  }

  G.graphInspector = { render, key, title, types };
})(window.GenesisViewer);
