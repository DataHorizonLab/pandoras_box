"use strict";

const assert = require("node:assert/strict");
global.window = { AgentpiaViewer: { esc: value => String(value).replaceAll("<", "&lt;") } };
require("../js/cosmo/cosmo_magi_panel.js");

function render(row) {
  const panel = { querySelector: () => null };
  const history = [{ tick: 1, ...row }];
  window.CosmoViewer.magiPanel.renderMagiPanel(panel, { world_mind: { history } }, { tick: 1 });
  return panel.innerHTML;
}

const labels = ["melchior", "balthasar", "casper", "<custom>", null];
const members = labels.map((label, index) => ({ id: "A" + index, label }));
const votes = Object.fromEntries(members.map(({ id }) => [id, { vote: "A0", summary: "賛成" }]));
const html = render({
  purpose: "Keep <old>",
  action: [{ kind: "expand" }, { type: "geology" }, "<other>"],
  rejection: "no majority",
  deliberation_log: {
    members, votes,
    dialogue_triggered: true,
    initial_statements: { A0: { summary: "案", actions: ["convert"] } },
    statements: { A0: { summary: "修正", proposal: { actions: [{ kind: "emission" }] } } }
  }
});
for (const expected of [
  "A0 (メルキオール)", "A1 (バルタザール)", "A2 (カスパー)", "A3 (&lt;custom>)", "A4</strong>",
  "Keep &lt;old>", "空間拡張, 弾性変換, &lt;other>", "過半数未達（膠着）", "案 [弾性変換] → 修正 [光源変容]"
]) {
  assert.ok(html.includes(expected), expected);
}
assert.ok(render({}).includes("静観"));
assert.ok(render({ rejection: "<unknown>" }).includes("&lt;unknown>"));
