"use strict";

const assert = require("node:assert/strict");
global.window = { AgentpiaViewer: { esc: value => String(value).replaceAll("<", "&lt;") } };
require("../js/cosmo/cosmo_magi_panel.js");

function render(log) {
  const panel = { querySelector: () => null };
  const history = [{ tick: 1, deliberation_log: log }];
  window.CosmoViewer.magiPanel.renderMagiPanel(panel, { world_mind: { history } }, { tick: 1 });
  return panel.innerHTML;
}

assert.ok(!render({}).includes("初期発言"));
assert.ok(!render({ dialogue_triggered: false, initial_statements: {} }).includes("初期発言"));
for (const entry of [
  { summary: "<before>", proposal: { actions: [{ kind: "<expand>" }] } },
  { summary: "<before>", actions: ["<expand>"] }
]) {
  const html = render({
    dialogue_triggered: true,
    initial_statements: { "<id>": entry },
    statements: { "<id>": { summary: "<after>", actions: [] } }
  });
  assert.ok(html.includes("初期発言 → 対話後"));
  assert.ok(html.includes("&lt;id> · &lt;before> [&lt;expand>] → &lt;after>"));
  assert.ok(!/<(id|before|expand|after)>/.test(html));
}

for (const merlin of [
  { summary: "<総括>", proposal: { actions: [{ kind: "expand" }, { kind: "<unknown>" }] } },
  { summary: "<総括>", actions: ["expand", "<unknown>"] }
]) {
  const html = render({
    result: "merlin_synthesis",
    statements: { A1: { summary: "提案", actions: [] } },
    votes: { A1: { vote: "A1", summary: "賛成" } },
    merlin
  });
  for (const value of ["⚖ マーリン総括", "🧙 マーリン総括", "&lt;総括> [空間拡張, &lt;unknown>]", "提案", "賛成"]) {
    assert.ok(html.includes(value), value);
  }
  assert.ok(!/<(総括|unknown)>/.test(html));
}
assert.ok(!render({ merlin: { error: "invalid statement" } }).includes("マーリン総括"));

const panel = { querySelector: () => null };
const decision = {
  tick: 42,
  deliberation_log: { result: "merlin_synthesis", merlin: { summary: "当時の総括", actions: ["rift"] } }
};
window.CosmoViewer.magiPanel.renderMagiPanel(panel, {}, { tick: 42, world_mind: decision });
assert.ok(panel.innerHTML.includes("当時の総括 [地殻裂開]"));

const trio = { A1: { summary: "甲" }, A2: { summary: "乙" }, A3: { summary: "丙" } };
for (const votes of [{}, undefined]) {
  const html = render({
    dialogue_triggered: true,
    initial_statements: trio,
    statements: { ...trio, A2: { summary: "再考" } },
    votes,
    merlin: { summary: "裁定", actions: ["genesis"] }
  });
  assert.ok(html.includes("三賢者の議論（初期発言 → 対話後）"));
  assert.ok(html.includes("乙 → 再考"));
  assert.ok(html.indexOf("🧙 マーリン総括") > html.indexOf("再考"));
  assert.ok(html.includes("裁定 [初期状態確立]"));
  assert.ok(!html.includes("undefined"));
}
