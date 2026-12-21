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
