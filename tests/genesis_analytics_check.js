"use strict";

// Run from the Viewer root with Node. All epochs and scripts are served in memory.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const elements = new Map();
function element(tag) {
  const children = [];
  const events = {};
  const node = {
    tag, children, childNodes: children, style: {}, dataset: {}, textContent: "",
    classList: { toggle() {}, add() {}, contains() { return false; } },
    append(...items) {
      for (const child of items) {
        children.push(child);
        if (typeof child !== "string") child.remove = () => children.splice(children.indexOf(child), 1);
      }
    },
    prepend(child) { children.unshift(child); },
    replaceChildren(...items) { children.splice(0, children.length, ...items); },
    setAttribute(key, value) { node[key] = value; },
    addEventListener(key, handler) { events[key] = handler; },
    click() { events.click(); },
    querySelector(key) { return byId(key.slice(1)); },
    before() {}, after() {}, getAttribute(key) { return node[key]; },
    closest() { return { style: {}, parentElement: element("card"), after(child) { node.append(child); } }; },
    querySelectorAll() {
      return node.modes ??= Array.from(node.innerHTML.matchAll(/data-mode="(\w+)"/g), match => {
        const button = element("button");
        button.dataset.mode = match[1];
        return button;
      });
    },
  };
  return node;
}

function byId(id) {
  if (!elements.has(id)) elements.set(id, element(id));
  return elements.get(id);
}

function all(node) {
  return [node, ...node.children.flatMap(all)];
}

function text(node) {
  return all(node).map(item => item.textContent).join(" ");
}

const world = byId("worldTab");
const rewards = byId("rewardsTab");
const titles = ["worldTab", "rewardsTab"].map(id => byId('[data-tab="' + id + '"]'));
for (const host of [world, rewards]) {
  const legacy = element("section");
  legacy.style.display = "flex";
  host.append(legacy);
}
titles[0].textContent = "場所";
titles[1].textContent = "報酬";

const bundle = { world_id: "sample", format: "genesis_v2" };
const V = {
  state: { bundle }, setStatus() {}, esc: String, loadBundle() {},
  renderTabIfNeeded() { assert.fail("legacy render"); },
};
const G = {};
let playing = false;
const document = {
  body: element("body"),
  createComment: element,
  getElementById: byId, querySelector: byId, createElement: element,
  createElementNS: (_, tag) => element(tag), addEventListener() {},
  head: {
    appendChild(node) {
      if (!node.src) {
        if (node.id === "genesisAnalyticsStyles") assert.match(node.href, /20261225i$/);
        return;
      }
      assert.ok(node.src.endsWith("?v=20261225i"));
      if (/genesis_(pointer|entities|surface|scene3d|graph|graph_inspector|analytics|tab_dom|matter_card|world_tab|statistics_tab)\.js/.test(node.src)) {
        execute(node.src.split("?")[0]);
      }
      node.onload();
    },
  },
};
const classes = new Set();
document.body.classList.toggle = (name, on) => on ? classes.add(name) : classes.delete(name);
const back = byId("header .shell-return");
back.textContent = "← VOID GARDEN";
const graphRoot = byId("graphSvg");
let viewport;
graphRoot.before = wrapper => {
  assert.equal(viewport, undefined);
  viewport = wrapper;
  wrapper.replaceWith = child => {
    assert.equal(child, graphRoot);
    viewport = undefined;
  };
};
byId("graphTab").querySelectorAll = () => [byId("nodes"), byId("edges")];
byId("nodeInspector").previousElementSibling = element("h2");

for (const id of ["worldPeople", "timeSlider", "timeLabel", "worldFeed"]) {
  byId(id).previousElementSibling = { ...element("heading"), firstChild: element("title") };
  byId(id).nextElementSibling = element("aside");
}
const context = vm.createContext({
  MutationObserver: class { observe() {} }, setTimeout() {}, requestAnimationFrame() { return 1; },
  document,
  window: { GenesisViewer: G, AgentpiaViewer: V, THREE: {}, addEventListener() {} },
  setInterval() { playing = true; return 1; },
  clearInterval() { playing = false; },
  async fetch(url) {
    const tick = Number(url.match(/E(\d+)/)[1]);
    const frame = {
      sites: tick === 2 ? [{ q: 0, r: 0 }] : [],
      edges: [], structures: [], totals: { energy_j: tick * 10 },
    };
    return { ok: true, json: async () => ({ tick, frame }) };
  },
});

function execute(path) {
  vm.runInContext(fs.readFileSync(path, "utf8"), context, { filename: path });
}

const meta = {
  epochs: ["E0001", "E0002"],
  analytics: {
    matter_types: [{
      matter_id: "future", defined_tick: 2, binding_j: 1, phase_temp_j: 8, charges: [1, 0, 0, 0],
      cohesion: 0.8, mobility: 0.2, emissivity: 0.1, opacity: 0.9,
      origin: { purpose: "基礎粒子を登録", statement: "高凝集の物質を定義する。" },
    }],
    interactions: [{ rule_id: "future-rule", defined_tick: 2, reactants: { future: 2 }, products: { future: 1 }, rate: 0.5 }],
    settings_history: [
      { tick: 1, kind: "time_concept", value: "early" },
      { tick: 2, kind: "time_concept", value: "future-time" },
    ],
    stock_history: [{ tick: 1, stock: {} }, { tick: 2, stock: { future: [7, 1, 7, 0, 0] } }],
    milestones: [
      { tick: 1, label: "初出", detail: "<img>" },
      { tick: 1, published_tick: 2, label: "複製", detail: "future-child" },
      { tick: 2, label: "登録", detail: "future-event" },
    ],
    samples: [[1, 0, 0, 0, 0, 10, 2], [2, 0, 0, 0, 1, 20, 5]],
    ruling_stats: {
      checkpoints: [], steps: [0, 1],
      patterns: [[false, ["define", null]], [false, ["interact", "CONSERVATION_MISMATCH"]]],
    },
    run_config: { model: "mock" },
  },
};

function checkCheckpoint() {
  const source = {
    steps: [...Array(50).fill(0), 1, 2],
    patterns: [[false, ["exchange", null]], [true], [false, ["interact", "CONSERVATION_MISMATCH"]]],
    checkpoints: [{
      total_steps: 50, ruling_failures: 0, indexed_outcomes_accepted: 50,
      accepted_by_type: { exchange: 50 },
    }],
  };
  const input = { analytics: { ...meta.analytics, ruling_stats: source } };
  const at = tick => G.analytics.sliceAt(input, { tick }).stats;
  assert.equal(at(52).rejected_by_reason["interact:CONSERVATION_MISMATCH"], 1);
  assert.equal(at(51).indexed_outcomes_rejected, 0);
  assert.equal(at(51).ruling_failures, 1);
  assert.equal(at(50).ruling_failures, 0);
  assert.equal(at(49).accepted_by_type.exchange, 49);
  assert.equal(at(0).indexed_outcomes_total, 0);
}

async function test() {
  const html = fs.readFileSync("index.html", "utf8");
  assert.ok(html.includes("<title>VOID GARDEN · agentpia</title>"));
  assert.ok(html.includes('VOID GARDEN <span class="world-identity">agentpia</span>'));
  assert.doesNotMatch(html, /Agentopia 公式準拠/);
  execute("js/viewer_shell.js");
  assert.match(text(document.body), /VOID GARDEN/);
  assert.match(text(byId("header")), /← VOID GARDEN/);
  const source = fs.readFileSync("vendor/three.module.min.js", "utf8");
  const THREE = await import("data:text/javascript," + encodeURIComponent(source));
  context.window.THREE = { ...THREE, WebGLRenderer: class {
    setPixelRatio() {}
    setSize() {}
    render(scene, camera) {
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
    }
  } };
  execute("js/genesis/genesis_loader.js");
  await G.loader.loadGenesisWorld(bundle, meta);
  assert.ok(classes.has("genesis-mode"));
  assert.equal(back.textContent, "← 3D観測へ");
  const modes = byId("worldMapTab").children[0].modes;
  assert.deepEqual(modes.map(button => button.dataset.mode), ["field", "lattice", "phase"]);
  const scene = new G.scene3d.GenesisScene3D(context.window.THREE, byId("genesisCanvas"));
  const sites = [0, 0.5, 1].map((cohesion, q) => ({
    q, r: 0, phase: { cohesion, opacity: cohesion, emissivity: cohesion, energy_density: q }
  }));
  const frame = { sites, edges: [[[0, 0], [1, 0]]], structures: [] };
  const graph = { tick: 2, nodes: [], edges: [] };
  G.graph.sync({ graph, frame });
  G.entities.sync({ frame });
  assert.match(text(graphRoot), /3領域 · 1接続/);
  assert.match(text(graphRoot), /3歩維持）：0件/);
  assert.match(text(byId("worldDetail")), /3領域・1接続/);
  assert.doesNotMatch(text(graphRoot), /低凝集/);
  G.graph.sync({ graph, frame: { sites: [] } });
  assert.match(text(graphRoot), /0領域（無）/);
  scene.syncFrame(frame);
  for (const button of modes) {
    button.click();
    assert.equal(button["aria-pressed"], "true");
    scene.setViewMode(button.dataset.mode);
    const mesh = scene.surfaceMesh;
    if (scene.viewMode === "lattice") {
      assert.equal(mesh.count, 3);
      assert.equal(scene.worldGroup.children.length, 2);
    } else {
      assert.equal(scene.worldGroup.children.length, 1);
      const { position, color } = mesh.geometry.attributes;
      const mid = scene.sitePts[1].wx / 2;
      const xs = Array.from(position.array).filter((_, i) => i % 3 === 0);
      assert.ok(xs.some(x => Math.abs(x - mid) < 0.001));
      assert.ok(xs.every(x => Math.abs(x - mid * 3) > 1));
      assert.equal(mesh.children.length, scene.viewMode === "field" ? 1 : 0);
      assert.ok(color.getY(color.count / 3) > color.getY(0));
    }
    for (const p of scene.sitePts) {
      const v = new THREE.Vector3(p.wx, p.st.height, p.wz).project(scene.camera);
      assert.equal(scene.pick((v.x + 1) * 400, (1 - v.y) * 260).site, p.s);
    }
  }
  assert.equal(viewport.children[0], graphRoot);
  assert.equal(viewport.style.width, "100%");
  assert.equal(viewport.style.maxWidth, "100%");
  assert.equal(viewport.style.overflowX, "auto");
  assert.equal(viewport.style.webkitOverflowScrolling, "touch");
  assert.equal(graphRoot.style.minWidth, "560px");
  const nodes = ["a", "b"].map(id => ({ id, name: id, node_type: "structure", active: true }));
  const edges = [{ src: "a", dst: "b", edge_type: "REPLICATED_FROM" }];
  G.graph.sync({ graph: { tick: 2, nodes, edges } });
  assert.ok(all(graphRoot).some(item => item.tag === "rect" && item.fill === "#0d182d"));
  assert.ok(all(graphRoot).some(item => item.tag === "line" && item.stroke === "#253a5c"));
  checkCheckpoint();
  for (const host of [world, rewards]) {
    V.renderTabIfNeeded(host.tag);
    assert.equal(host.children[0].style.display, "none");
  }
  assert.match(text(world), /future-rule/);
  assert.match(text(world), /強くまとまり、動きにくく、光を通しにくい性質/);
  assert.match(text(world), /実在 7 · 1領域/);
  assert.match(text(world), /基礎粒子を登録/);
  assert.match(text(world), /高凝集の物質を定義する/);
  assert.match(text(rewards), /interact:CONSERVATION_MISMATCH/);
  assert.equal(all(rewards).filter(node => node.tag === "svg").length, 4);
  const rows = all(world).filter(node => node.className === "ga-event");
  assert.match(text(rows[0]), /T2/);
  assert.match(text(rows[2]), /<img>/);
  byId("genesisPlayBtn").click();
  assert.ok(playing);
  rows[2].click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(playing, false);
  assert.equal(byId("timeLabel").textContent, "Step 1");
  assert.doesNotMatch(text(world), /future/);
  assert.match(text(world), /early/);
  assert.doesNotMatch(text(rewards), /CONSERVATION|〜 20/);
  assert.match(text(rewards), /1 \/ 1/);
  const slice = G.analytics.sliceAt(meta, { tick: 1 });
  assert.equal(slice.samples.length, 1);
  assert.equal(slice.stats.indexed_outcomes_rejected, 0);
  await G.loader.loadGenesisWorld(bundle, { epochs: meta.epochs });
  for (const host of [world, rewards]) assert.match(text(host), /分析データがありません/);
  G.loader.setActive(false);
  assert.equal(classes.has("genesis-mode"), false);
  assert.equal(back.textContent, "← VOID GARDEN");
  assert.equal(viewport, undefined);
  assert.equal(graphRoot.style.minWidth, "");
  for (const host of [world, rewards]) {
    assert.equal(host.children.length, 1);
    assert.equal(host.children[0].style.display, "flex");
  }
  assert.deepEqual(titles.map(node => node.textContent), ["場所", "報酬"]);
  console.log("Genesis analytics DOM checks passed");
}

test().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
