"use strict";

// Run as a test module over HTTP after the viewer has loaded the HD-2D scripts.
const limits = {
  camp_props: 160, vegetation: 279, wind_fx: 120, construction_stages: 170, sky_lighting: 170, sunbeams: 105, water_shader: 125, water_roads: 260, terrain: 245,
  vision_fx: 130, biome_palette: 160, chunk_terrain: 260, chunk_flora: 240, minimap: 230, human_gauges: 170,
  scene_core: 210, camera_hud: 220, sprite_atlas: 260, sprite_draw: 260, surface_atlas: 160, foliage_atlas: 190, sprite_equipment: 260, residents: 250,
  weather_fx: 240, speech_overlay: 200, post_fx: 240, hd2d_backend: 275,
};
const files = new Map([
  ["tests/continent_check.js", 295], ["js/world_resident_card.js", 285], ["js/world_history.js", 295],
  ["index.html", 295], ["styles/hd2d.css", 220],
  ["styles/immersive.css", 220], ["js/viewer_shell.js", 220], ["tests/shell_check.js", 295],
  ["js/world_map_input.js", 200], ["js/world_render_mode.js", 160],
  ["tests/wave1.js", 295], ["tests/wave2.js", 295], ["tests/wave2_audit.js", 295],
]);
for (const script of document.scripts) {
  const name = script.src.match(/\/js\/hd2d\/(\w+)\.js$/)?.[1];
  if (name) files.set("js/hd2d/" + name + ".js", limits[name] || 295);
}
for (const name of Object.keys(limits)) {
  if (!files.has("js/hd2d/" + name + ".js")) throw new Error("Module missing " + name);
}

for (const [path, max] of files) {
  const response = await fetch(new URL(path, document.baseURI));
  if (!response.ok) throw new Error(path);
  const source = await response.text();
  if (path === "index.html") {
    for (const [, id] of source.matchAll(/\sid="([^"]+)"/g)) {
      if (!document.getElementById(id)) throw new Error("Missing ID " + id);
    }
  }
  const lines = source.replace(/\n$/, "").split("\n");
  if (lines.length > max) throw new Error(path + " exceeds " + max);
  if (!path.endsWith(".js") && path !== "styles/immersive.css") continue;
  if (/\bvar\b|(?<![=!])[=!]=(?![=])/.test(source)) throw new Error(path + " declaration or equality");
  for (const match of source.matchAll(/^  class (\w+)[^{]*\{([\s\S]*?)^  \}/gm)) {
    const methods = match[2].match(/^    (?:static )?(?:(?:get|set|async) )?#?\w+\(/gm) || [];
    if (methods.length > 10) throw new Error(match[1] + " exceeds 10 methods");
  }
}
console.info("Wave 2 source checks passed");
