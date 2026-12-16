"use strict";

(function (H) {
  const T = H.THREE;
  const FRAMES = 4;
  const INK = "#1b1622";

  const SPECS = {
    hare: { body: "#edf4fc", shade: "#b8c9dc", accent: "#f2b8b5", w: 7, h: 5.5, speed: 16, kind: "hare" },
    deer: { body: "#c9854a", shade: "#8c542b", accent: "#f5e3c2", w: 12, h: 10.5, speed: 13, kind: "deer" },
    goat: { body: "#d5cbbd", shade: "#8f8578", accent: "#4c433e", w: 10, h: 8.5, speed: 11, kind: "goat" },
    boar: { body: "#6c4335", shade: "#3f241d", accent: "#f3e2bf", w: 10.5, h: 8, speed: 12, kind: "boar" },
    wolf: { body: "#7a8999", shade: "#45505e", accent: "#dce6f0", w: 11.5, h: 8.5, speed: 18, kind: "wolf" },
    bear: { body: "#634433", shade: "#38241a", accent: "#9e7758", w: 14, h: 11, speed: 9.5, kind: "bear" },
    white_bear: { body: "#e8f0f7", shade: "#aebed0", accent: "#ffffff", w: 14.5, h: 11.5, speed: 9.5, kind: "bear" },
    cougar: { body: "#c9975b", shade: "#8c6134", accent: "#f5dec0", w: 12, h: 8.5, speed: 19, kind: "cat" },
    jaguar: { body: "#35313d", shade: "#1d1a24", accent: "#d99d3b", w: 12, h: 8.5, speed: 20, kind: "cat" },
    fox: { body: "#df6a2c", shade: "#993c18", accent: "#fff1d9", w: 9.5, h: 7, speed: 15, kind: "wolf" },
    hyena: { body: "#a68558", shade: "#644b2f", accent: "#3d2f24", w: 11, h: 8.5, speed: 16, kind: "wolf" },
    viper: { body: "#7f8f41", shade: "#475422", accent: "#e8c454", w: 8.5, h: 4.5, speed: 10, kind: "viper" },
  };

  function resolveSpec(species) {
    const s = String(species || "").toLowerCase();
    if (/white_bear|polar/.test(s)) return SPECS.white_bear;
    if (/bear/.test(s)) return SPECS.bear;
    if (/jaguar|panther/.test(s)) return SPECS.jaguar;
    if (/cougar|puma|leopard/.test(s)) return SPECS.cougar;
    if (/hyena/.test(s)) return SPECS.hyena;
    if (/wolf/.test(s)) return SPECS.wolf;
    if (/viper|snake/.test(s)) return SPECS.viper;
    if (/fox/.test(s)) return SPECS.fox;
    if (/boar/.test(s)) return SPECS.boar;
    if (/goat/.test(s)) return SPECS.goat;
    if (/deer|gazelle/.test(s)) return SPECS.deer;
    return SPECS.hare;
  }

  function makeTexture(spec, predator) {
    const canvas = document.createElement("canvas");
    canvas.width = 32 * FRAMES;
    canvas.height = 24;
    const ctx = canvas.getContext("2d");
    for (let f = 0; f < FRAMES; f++) {
      const ox = f * 32;
      const step = [0, 1, 0, -1][f];
      const bob = f % 2;
      const rect = (x, y, w, h, c) => {
        ctx.fillStyle = c;
        ctx.fillRect(ox + x, y + bob, w, h);
      };
      if (spec.kind === "viper") {
        for (let i = 0; i < 6; i++) {
          const sx = 5 + i * 4;
          const sy = 16 + Math.round(Math.sin(i * 1.2 + f * 1.5) * 2);
          rect(sx, sy, 5, 4, INK);
          rect(sx + 1, sy + 1, 3, 2, i % 2 ? spec.body : spec.accent);
        }
        rect(25, 14, 5, 5, INK);
        rect(26, 15, 3, 3, spec.body);
        rect(28, 15, 1, 1, "#ff4d3b");
        continue;
      }
      const legH = spec.kind === "deer" ? 8 : spec.kind === "hare" ? 4 : 6;
      const by = 22 - legH - (spec.kind === "bear" ? 9 : 7);
      const bh = spec.kind === "bear" ? 10 : spec.kind === "hare" ? 6 : 7;
      const bw = spec.kind === "hare" ? 11 : spec.kind === "bear" ? 17 : 15;
      // Legs with animated stride
      for (const [lx, d] of [[9, step], [12, -step], [18, -step], [21, step]]) {
        rect(lx + d, 22 - legH, 3, legH, INK);
        rect(lx + d + 1, 22 - legH, 1, Math.max(1, legH - 1), spec.shade);
      }
      // Tail
      const tx = spec.kind === "hare" ? 5 : 4;
      rect(tx, by + 1 - step, spec.kind === "hare" ? 4 : 6, 3, INK);
      rect(tx + 1, by + 2 - step, spec.kind === "hare" ? 2 : 4, 1, spec.accent);
      // Body
      rect(7, by, bw, bh, INK);
      rect(8, by + 1, bw - 2, bh - 2, spec.body);
      rect(8, by + bh - 3, bw - 2, 2, spec.shade);
      if (spec.kind === "cat") {
        for (const sx of [10, 14, 18]) rect(sx, by + 2, 2, 2, spec.accent);
      }
      // Head
      const hx = 6 + bw - 2;
      const hy = spec.kind === "deer" ? by - 6 : spec.kind === "boar" ? by + 1 : by - 3;
      rect(hx, hy, 8, 7, INK);
      rect(hx + 1, hy + 1, 6, 5, spec.body);
      rect(hx + 6, hy + 3, 3, 3, spec.accent);
      // Ears / antlers / tusks
      if (spec.kind === "hare") {
        rect(hx + 1, hy - 5, 3, 6, INK);
        rect(hx + 2, hy - 4, 1, 4, spec.accent);
      } else if (spec.kind === "deer") {
        rect(hx + 1, hy - 5, 2, 5, "#6b4226");
        rect(hx + 3, hy - 4, 2, 3, "#6b4226");
      } else if (spec.kind === "goat") {
        rect(hx, hy - 4, 3, 4, spec.accent);
      } else if (spec.kind === "boar") {
        rect(hx + 7, hy + 2, 2, 3, spec.accent);
      } else {
        rect(hx + 1, hy - 2, 3, 3, INK);
        rect(hx + 2, hy - 1, 1, 2, spec.shade);
      }
      // Eye (amber-red glint for dangerous predators)
      rect(hx + 5, hy + 2, 2, 2, predator ? "#ff683b" : INK);
      rect(hx + 5, hy + 2, 1, 1, predator ? "#ffe88a" : "#fffef3");
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.magFilter = map.minFilter = T.NearestFilter;
    map.generateMipmaps = false;
    return map;
  }

  H.wildlifeFx = (root, ctx, bounds, features, sample) => {
    const group = new T.Group();
    root.add(group);
    const clear = H.clearance({ locs: [] }, bounds, (features || []).filter(f => f.water));
    const entries = (ctx.spSnap?.layers?.wildlife || []).filter(w => w && w.kind === "fauna" && H.positioned(w) && (w.count ?? 1) > 0);
    const textures = new Map();
    const actors = [];

    for (const entry of entries) {
      const spec = resolveSpec(entry.species);
      const predator = Number(entry.threat || 0) >= 0.45 || entry.guild === "predator";
      const tKey = `${spec.kind}:${spec.body}:${predator}`;
      if (!textures.has(tKey)) textures.set(tKey, makeTexture(spec, predator));
      const map = textures.get(tKey);
      const copies = Math.min(predator ? 2 : 3, Math.max(1, Math.round(Math.sqrt(Number(entry.count || 2)))));
      for (let c = 0; c < copies; c++) {
        const seed = H.hash([entry.id, c]);
        const ang = seed * Math.PI * 2;
        const rad = c === 0 ? 0 : 28 + H.hash([entry.id, "r", c]) * 52;
        const hx = T.MathUtils.clamp(entry.x + Math.cos(ang) * rad, bounds.minX + 60, bounds.maxX - 60);
        const hy = T.MathUtils.clamp(entry.y + Math.sin(ang) * rad, bounds.minY + 60, bounds.maxY - 60);
        const geom = new T.PlaneGeometry(spec.w, spec.h).translate(0, spec.h * .5, 0);
        const mat = new T.MeshBasicMaterial({ map, alphaTest: .5 });
        const mesh = new T.Mesh(geom, mat);
        mesh.castShadow = false;
        group.add(mesh);
        actors.push({
          mesh, geom, homeX: hx, homeY: hy, x: hx, y: hy, biome: entry.biome_id || "",
          predator, speed: spec.speed, phase: seed * 100, radius: 55 + seed * 85,
          frame: -1, left: false, vx: 1, vz: 0,
        });
      }
    }

    const right = new T.Vector3();
    let prevT = 0;

    return {
      count: actors.length,
      tick(time, camera) {
        if (!actors.length) return;
        const dt = prevT ? Math.min(.08, Math.max(0, time - prevT)) : .016;
        prevT = time;
        right.set(1, 0, 0).applyQuaternion(camera.quaternion);
        for (const a of actors) {
          let tx = a.homeX + Math.cos(time * .16 + a.phase) * a.radius;
          let ty = a.homeY + Math.sin(time * .13 + a.phase * 1.37) * a.radius * .78;
          if (a.predator) {
            let prey = null;
            let best = 240;
            for (const other of actors) {
              if (other.predator || other.biome !== a.biome) continue;
              const d = Math.hypot(other.x - a.x, other.y - a.y);
              if (d < best) { best = d; prey = other; }
            }
            if (prey) { tx = prey.x; ty = prey.y; }
          }
          const dx = tx - a.x;
          const dy = ty - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 4) {
            const step = Math.min(dist, a.speed * dt);
            const nx = a.x + (dx / dist) * step;
            const ny = a.y + (dy / dist) * step;
            if (clear({ x: nx, y: ny }, 10)) {
              a.vx = nx - a.x;
              a.vz = ny - a.y;
              a.x = nx;
              a.y = ny;
            }
          }
          const pos = H.toWorld(a.x, a.y, sample(a.x, a.y), bounds);
          a.mesh.position.copy(pos);
          a.mesh.quaternion.copy(camera.quaternion);
          const left = (a.vx * right.x + a.vz * right.z) < 0;
          const frame = dist > 4 ? Math.floor(time * (a.predator ? 6 : 5) + a.phase) % FRAMES : 0;
          if (a.frame !== frame || a.left !== left) {
            a.frame = frame;
            a.left = left;
            const uv = a.geom.attributes.uv;
            for (let i = 0; i < 4; i++) uv.setX(i, (frame + ((i % 2) ^ Number(left))) / FRAMES);
            uv.needsUpdate = true;
          }
        }
      },
    };
  };
})(window.AgentpiaViewer.hd2d);
