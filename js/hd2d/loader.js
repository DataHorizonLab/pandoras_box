"use strict";

(function (global) {
  const V = global.AgentpiaViewer;
  const H = V.hd2d = {};
  const modules = [
    "palette", "surface_atlas", "foliage_atlas", "plant_geometry", "wind_fx", "biome_palette", "terrain", "chunk_terrain", "chunk_flora", "vision_fx", "minimap",
    "water_shader", "spring", "water_roads", "camp_props", "vegetation",
    "construction_stages", "diorama_props", "sunbeams", "sky_lighting", "scene_core", "camera_hud", "sprite_equipment",
    "sprite_face", "sprite_draw", "sprite_atlas", "wildlife_fx", "residents", "weather_fx", "speech_overlay", "post_fx", "hd2d_backend",
  ];
  let pending;

  function supported() {
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      return Boolean(gl);
    } catch (error) {
      console.warn("WebGL2 probe", error);
      return false;
    }
  }

  function script(name) {
    return new Promise((resolve, reject) => {
      const tag = document.createElement("script");
      tag.src = new URL("js/hd2d/" + name + ".js", document.baseURI).href;
      tag.onload = resolve;
      tag.onerror = () => reject(new Error("Failed to load " + name));
      document.head.append(tag);
    });
  }

  async function initialize() {
    if (!supported()) throw new Error("WebGL2 unavailable");
    const mod = await import(new URL("vendor/three.module.min.js", document.baseURI).href);
    H.THREE = mod;
    global.THREE = mod;
    for (const name of modules) await script(name);
    if (!H.createBackend) throw new Error("HD-2D backend unavailable");
    return H;
  }

  V.hd2dLoader = {
    supported,
    load() {
      pending ??= initialize().catch(error => {
        pending = null;
        throw error;
      });
      return pending;
    },
  };
})(window);
