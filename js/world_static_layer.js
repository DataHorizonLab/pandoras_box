"use strict";

// Static World View SVG layer: terrain, water, roads, bridges, forests, minerals, buildings, and projects.
(function (global) {
  const V = global.AgentpiaViewer;
  const C = V.worldContext;
  const { worldShort } = C;
  const attr = V.esc;

  const TERRAIN_COLORS = {
    grass: "#9eaf73",
    soil: "#b9a177",
    sand: "#d8c59a",
    rock: "#9b9b91",
    snow: "#e6e8dd",
    forest: "#729458",
    farmland: "#b49a64",
  };

  const ROAD_STYLES = {
    paved: { border: "#6d736e", fill: "#b4b9b0" },
    stone: { border: "#787366", fill: "#c6bfa8" },
    brick: { border: "#875748", fill: "#c98f76" },
    wood: { border: "#6e4e35", fill: "#b88c5e" },
    gravel: { border: "#998b6c", fill: "#d2c5a5" },
    dirt: { border: "#a89870", fill: "#dccba4" },
    trail: { border: "#9a825c", fill: "#cbb68d" },
    grass: { border: "#859960", fill: "#b5c48a" },
  };

  function num(n, fallback = 0) {
    return typeof n === "number" && Number.isFinite(n) ? n : fallback;
  }

  function hashArt(s) {
    let h = 2166136261;
    for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  }

  function treeArt(x, y, s = 1, season = "spring", stage = "mature", quality = 0.7) {
    const pal =
      season === "autumn"
        ? { base: "#b06d35", hi: "#d69745", rim: "#f0c76a" }
        : season === "winter"
          ? { base: "#5f7668", hi: "#c9d9d5", rim: "#eef6f5" }
          : stage === "sapling"
            ? { base: "#79a654", hi: "#a3cc72", rim: "#d2e89d" }
            : { base: "#567b43", hi: "#85a85c", rim: "#bdd088" };
    const ring =
      quality >= 0.85
        ? '<circle cx="0" cy="-16" r="15" fill="none" stroke="#f6e08b" stroke-width="1.2" stroke-dasharray="3 3" opacity=".7"/>'
        : "";
    return (
      `<g transform="translate(${x} ${y}) scale(${s})" pointer-events="none">` +
      `<ellipse cy="8" rx="12" ry="5" fill="#526a40" opacity=".25"/>${ring}` +
      `<path d="M-2 3v-15h4V3z" fill="#91664a"/>` +
      `<path d="M-14 -9Q-21 -18 -12 -24Q-10 -34 0 -31Q9 -36 15 -25Q25 -19 16 -9Q9 -1 0 -5Q-8 -1 -14 -9Z" fill="${pal.base}" stroke="#42643b" stroke-width="1.3"/>` +
      `<path d="M-12 -14Q-18 -21 -8 -26Q-4 -34 4 -27Q13 -29 15 -20Q20 -12 7 -12Q1 -7 -4 -12Z" fill="${pal.hi}"/>` +
      `<path d="M-9 -21q5 -7 11 -3" fill="none" stroke="${pal.rim}" stroke-width="2.2" stroke-linecap="round"/></g>`
    );
  }

  function mineralArt(dep) {
    const x = num(dep.x);
    const y = num(dep.y);
    const dtype = String(dep.deposit_type || "stone");
    const inaccessible = dep.accessible === false;
    const pct = Math.max(0, Math.min(1, num(dep.resource_amount, 100) / Math.max(1, num(dep.max_amount, 100))));
    const cols =
      dtype === "rare_ore"
        ? { main: "#7c3aed", hi: "#c4b5fd", rim: "#f5d0fe" }
        : dtype === "iron"
          ? { main: "#8c5338", hi: "#c27c54", rim: "#e7b89c" }
          : { main: "#747a7d", hi: "#a3aaad", rim: "#d5dbde" };
    let s = `<g transform="translate(${x} ${y})" pointer-events="none" opacity="${inaccessible ? ".45" : "1"}">`;
    s += '<ellipse cy="7" rx="15" ry="6" fill="#3a4236" opacity=".28"/>';
    s += `<polygon points="-14,6 -9,-8 2,-12 13,-4 15,6" fill="${cols.main}" stroke="#3e4246" stroke-width="1.3"/>`;
    s += `<polygon points="-8,4 -4,-6 4,-8 9,4" fill="${cols.hi}"/>`;
    if (dtype === "rare_ore") {
      s += `<polygon points="-2,-14 2,-5 -5,-5" fill="${cols.rim}"/><polygon points="5,-11 9,-2 2,-3" fill="${cols.rim}"/>`;
    }
    s += '<rect x="-13" y="9" width="26" height="3.5" rx="1.5" fill="#1f2937" opacity=".75"/>';
    s += `<rect x="-13" y="9" width="${(26 * pct).toFixed(1)}" height="3.5" rx="1.5" fill="${cols.rim}"/>`;
    if (inaccessible) {
      s += '<text x="0" y="-14" text-anchor="middle" font-size="8.5" font-weight="700" fill="#fef2f2" stroke="#991b1b" stroke-width="2.5" paint-order="stroke">閉鎖</text>';
    }
    return s + "</g>";
  }

  function durabilityBarMarkup(x, y, width, dur) {
    if (dur === null || dur === undefined || !Number.isFinite(Number(dur)) || Number(dur) >= 88) return "";
    const d = Math.max(0, Math.min(100, Number(dur)));
    const col = d < 35 ? "#ef4444" : d < 65 ? "#f59e0b" : "#22c55e";
    const bw = Math.max(26, Math.min(54, width * 0.52));
    return (
      `<g pointer-events="none"><rect x="${(x - bw / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="4.5" rx="2" fill="#1f2937" opacity=".82"/>` +
      `<rect x="${(x - bw / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${((bw * d) / 100).toFixed(1)}" height="4.5" rx="2" fill="${col}"/></g>`
    );
  }

  function buildingArt(loc) {
    const w = num(loc.width, 90);
    const h = num(loc.height, 60);
    const home = loc.kind === "private";
    const name = String(loc.name || "");
    const kind = String(loc.asset_key || loc.visual_type || "").toLowerCase();
    const isRuined = loc.status === "ruined";
    const park = kind === "park" || kind === "garden" || (!kind && /park|garden|公園|庭園|菜園/i.test(name));
    const cafe = kind === "cafe" || (!kind && /cafe|inn|tavern|カフェ|宿|酒場/i.test(name));
    const library = kind === "library" || (!kind && /library|school|図書|学校/i.test(name));
    const colors = ["#a65e45", "#b9804e", "#64828a", "#9d7652", "#84698c"];
    const roof = kind === "crude_shelter" ? "#8b7355" : home ? colors[hashArt(loc.id) % colors.length] : cafe ? "#a65e45" : library ? "#657d9b" : "#8c7452";
    let s = `<g transform="translate(${loc.x} ${loc.y}) scale(${w / 120} ${h / 84})" pointer-events="none" opacity="${isRuined ? ".58" : "1"}">`;
    s += `<rect x="-60" y="-42" width="120" height="84" rx="9" fill="${park ? "#8da861" : kind === "clearing" ? "#b9a67d" : "#c6bf96"}" opacity=".72"/><rect x="-58" y="-40" width="116" height="80" rx="8" fill="none" stroke="#e3d8b6" stroke-width="1.6"/>`;
    if (kind === "clearing") {
      s += '<circle cx="0" cy="2" r="14" fill="#7c6f5b" stroke="#4b4236" stroke-width="1.5"/><circle cx="0" cy="2" r="8" fill="#f97316"/><circle cx="0" cy="1" r="4" fill="#fde047"/><rect x="-34" y="-6" width="14" height="5" rx="2" fill="#8b5e3c"/><rect x="20" y="-6" width="14" height="5" rx="2" fill="#8b5e3c"/>';
    } else if (kind === "bivouac") {
      s += '<polygon points="-24,14 0,-14 24,14" fill="#c7b28a" stroke="#7c6747" stroke-width="1.6"/><line x1="0" y1="-14" x2="0" y2="14" stroke="#6b5335" stroke-width="1.4"/>';
    } else if (kind === "well") {
      s += '<circle cx="0" cy="0" r="18" fill="#9ca3af" stroke="#4b5563" stroke-width="2"/><circle cx="0" cy="0" r="11" fill="#38bdf8"/><path d="M-16,-14 L0,-26 L16,-14" fill="none" stroke="#78350f" stroke-width="2.5"/>';
    } else if (park) {
      s += '<path d="M-55 13 Q-20 4 0 10T55 -8" fill="none" stroke="#c9ba93" stroke-width="12" stroke-linecap="round"/><ellipse cx="7" cy="-4" rx="19" ry="12" fill="#d9d5bc" stroke="#aea88e" stroke-width="2"/><ellipse cx="7" cy="-4" rx="14" ry="8" fill="#77b1be"/><path d="M2 -6q5 -4 10 0" stroke="#d3e9de" fill="none" stroke-width="1.5"/>';
      s += treeArt(-42, -12, 0.75) + treeArt(-21, -21, 0.65) + treeArt(43, -13, 0.75) + treeArt(35, 28, 0.52) + treeArt(-43, 28, 0.5);
      s += '<path d="M-15 22h14m28 -48h14" stroke="#9d754f" stroke-width="4" stroke-linecap="round"/><path d="M-15 24h14m28 -48h14" stroke="#624d37" stroke-width="1.4"/>';
    } else {
      s += `<ellipse cx="3" cy="31" rx="46" ry="11" fill="#626c47" opacity=".25"/><path d="M-13 29h26l8 13h-42z" fill="#e2d3b0"/><path d="M-42 -8L42 -8 42 27 -42 27Z" fill="#ead4ac" stroke="#796c52" stroke-width="1.5"/><path d="M42 -8l9 -6v32l-9 9z" fill="#bda278" stroke="#796c52" stroke-width="1.2"/><path d="M-43 24h85v5h-85z" fill="#a69b81"/><path d="M-48 -8L-29 -32H29L48 -8 0 -16Z" fill="${roof}" stroke="#665545" stroke-width="1.6"/><path d="M-29 -32H29L48 -8 0 -16 -48 -8Z" fill="${roof}"/><path d="M-48 -8L0 -23 48 -8 0 -37Z" fill="${roof}" stroke="#665545" stroke-width="1.4"/><path d="M0 -37L48 -8 0 -23Z" fill="#ffffff" opacity=".12"/><path d="M-35 -15L0 -29 35 -15M-24 -22L0 -32 24 -22" fill="none" stroke="#f5d4a5" opacity=".32" stroke-width="1.1"/><path d="M-42 -8H42" stroke="#665545" stroke-width="3"/><rect x="-8" y="8" width="16" height="20" rx="2" fill="#946e4d" stroke="#65513c" stroke-width="1.1"/><circle cx="4" cy="19" r="1.4" fill="#e7c78b"/>`;
      for (const xx of [-31, 20]) {
        s += `<rect x="${xx}" y="3" width="13" height="15" rx="1.5" fill="#f9d897" stroke="#8a7154" stroke-width="1.4"/><path d="M${xx + 6.5} 3v15M${xx} 10.5h13" stroke="#8a7154" stroke-width="1"/><rect x="${xx - 1}" y="18" width="15" height="2" rx="1" fill="#9b8164"/>`;
      }
      if (cafe) s += '<path d="M-36 -3h72l7 10h-86z" fill="#f3d5b6" stroke="#986c52" stroke-width="1"/><path d="M-30 -3h9l-2 10h-11zM-12 -3h9v10h-11zM6 -3h9l2 10H6zM24 -3h9l4 10H26z" fill="#b86652"/><path d="M-41 7h84" stroke="#ac624d" stroke-width="2"/>';
      if (library) s += '<path d="M-12 -9L0 -20 12 -9Z" fill="#e9d9ba" stroke="#776a50"/><rect x="-2" y="-13" width="4" height="5" fill="#8098a2"/><path d="M-17 5v20M17 5v20" stroke="#fbebca" stroke-width="5"/>';
      if (home) s += '<rect x="23" y="-34" width="8" height="14" fill="#af9274" stroke="#77634c"/><rect x="21" y="-35" width="12" height="3" fill="#80694f"/>';
      s += '<path d="M-55 33q5 -8 11 0m88 0q5 -8 11 0" fill="#648b48" stroke="#648b48" stroke-width="3" stroke-linecap="round"/>';
    }
    return s + "</g>";
  }

  function drawHumanProjects(ctx) {
    let s = "";
    for (const pr of ctx.humanProjects || []) {
      if (pr.status !== "under_construction" && pr.status !== "gathering_materials") continue;
      if (!Number.isFinite(Number(pr.x)) || !Number.isFinite(Number(pr.y))) continue;
      const px = Number(pr.x);
      const py = Number(pr.y);
      const pw = Math.max(46, num(pr.width, 84));
      const ph = Math.max(36, num(pr.height, 60));
      const pct = Math.max(0, Math.min(1, Number(pr.progress || 0)));
      const crewN = Array.isArray(pr.contributors) ? pr.contributors.length : 0;
      s += `<g pointer-events="none" transform="translate(${px} ${py})">`;
      s += `<rect x="${-pw / 2}" y="${-ph / 2}" width="${pw}" height="${ph}" rx="6" fill="#d97706" fill-opacity=".16" stroke="#b45309" stroke-width="2" stroke-dasharray="5 3"/>`;
      s += `<path d="M${-pw / 2 + 6} ${-ph / 2 + 6}L${pw / 2 - 6} ${ph / 2 - 6}M${pw / 2 - 6} ${-ph / 2 + 6}L${-pw / 2 + 6} ${ph / 2 - 6}" stroke="#92400e" stroke-width="1.3" opacity=".55"/>`;
      s += `<rect x="${-pw / 2}" y="${ph / 2 + 3}" width="${pw}" height="6" rx="3" fill="#1f2937" opacity=".85"/>`;
      s += `<rect x="${-pw / 2}" y="${ph / 2 + 3}" width="${(pw * pct).toFixed(1)}" height="6" rx="3" fill="#f59e0b"/>`;
      s += `<text x="0" y="${-ph / 2 - 6}" text-anchor="middle" font-size="10" font-weight="700" fill="#78350f" stroke="#fef3c7" stroke-width="3" paint-order="stroke">${attr(worldShort(pr.display_name || pr.project_type, 20))} (${Math.round(pct * 100)}% · 👥${crewN})</text></g>`;
    }
    return s;
  }

  function drawTerrain(layers, env) {
    const list = k => (Array.isArray(layers?.[k]) ? layers[k] : []);
    const isPoint = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
    const pts = p => (Array.isArray(p) && p.length <= 10000 && p.every(isPoint) ? p.map(a => `${a[0]},${a[1]}`).join(" ") : "");
    const season = String(env?.season || "spring");
    const waterScale = Math.max(0.75, Math.min(1.55, num(env?.water_level, 1.0)));
    let s = "";
    for (const f of list("terrain")) {
      const p = pts(f?.polygon);
      if (p && f.polygon.length >= 3) s += `<polygon points="${p}" fill="${TERRAIN_COLORS[f.kind] || "#a8b38a"}" opacity=".55"/>`;
    }
    for (const f of list("water")) {
      const p = pts(f?.polygon);
      if (p && f.polygon.length >= 3) s += `<polygon points="${p}" fill="#78b4c5" stroke="#5f9aaa" stroke-width="2"/>`;
      const line = pts(f?.points);
      if (line && f.points.length >= 2) {
        const w = Math.max(2, num(f.width, 18) * waterScale);
        s += `<polyline points="${line}" fill="none" stroke="#5f9aaa" stroke-width="${(w + 3).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/>`;
        s += `<polyline points="${line}" fill="none" stroke="${waterScale >= 1.4 ? "#5da4ba" : "#7dc1d3"}" stroke-width="${w.toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/>`;
        s += `<polyline points="${line}" fill="none" stroke="#c7edf5" stroke-opacity=".45" stroke-width="2" stroke-dasharray="10 14" stroke-linecap="round"/>`;
      }
    }
    for (const f of list("roads")) {
      const line = pts(f?.points);
      if (line && f.points.length >= 2) {
        const w = Math.max(2, num(f.width, 10));
        const st = ROAD_STYLES[f.surface] || ROAD_STYLES.dirt;
        const closed = f.passable === false || num(f.durability, 100) <= 0;
        s += `<polyline points="${line}" fill="none" stroke="${closed ? "#991b1b" : st.border}" stroke-width="${w + 3}" stroke-linejoin="round" stroke-linecap="round"/>`;
        s += `<polyline points="${line}" fill="none" stroke="${closed ? "#fca5a5" : st.fill}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${closed ? 'stroke-dasharray="6 5"' : ""}/>`;
      }
    }
    for (const br of list("bridges")) {
      const line = pts(br?.points);
      if (line && br.points.length >= 2) {
        const w = Math.max(4, num(br.width, 12));
        const closed = br.passable === false || num(br.durability, 100) <= 0;
        const isWood = String(br.surface || "stone") === "wood";
        const p1 = br.points[0];
        const p2 = br.points[br.points.length - 1];
        const mx = (p1[0] + p2[0]) / 2;
        const my = (p1[1] + p2[1]) / 2;
        s += `<polyline points="${line}" fill="none" stroke="${closed ? "#991b1b" : isWood ? "#5e4028" : "#5c5b57"}" stroke-width="${w + 4}" stroke-linecap="butt"/>`;
        s += `<polyline points="${line}" fill="none" stroke="${closed ? "#ef4444" : isWood ? "#b98b5b" : "#c8c2b2"}" stroke-width="${w}" stroke-linecap="butt" ${closed ? 'stroke-dasharray="4 4"' : ""}/>`;
        if (closed) {
          s += `<path d="M${mx - 7} ${my - 7}L${mx + 7} ${my + 7}M${mx + 7} ${my - 7}L${mx - 7} ${my + 7}" stroke="#fef2f2" stroke-width="2.6" stroke-linecap="round"/>`;
        } else {
          s += durabilityBarMarkup(mx, my + 12, 34, br.durability);
        }
      }
    }
    for (const dep of list("minerals")) {
      if (Number.isFinite(dep?.x) && Number.isFinite(dep?.y)) s += mineralArt(dep);
    }
    for (const f of list("forests")) {
      if (Number.isFinite(f?.x) && Number.isFinite(f?.y)) {
        s += treeArt(f.x, f.y, Math.min(4, Math.max(0.2, num(f.scale, 1))), season, f.growth_stage || "mature", num(f.quality, 0.7));
      }
      for (const p of Array.isArray(f?.points) ? f.points : []) {
        if (isPoint(p)) s += treeArt(p[0], p[1], 1, season, "mature", 0.7);
      }
    }
    return s;
  }

  function countTerrainFeatures(layers) {
    return ["terrain", "roads", "water", "bridges", "forests"].reduce(
      (a, k) => a + (Array.isArray(layers?.[k]) ? layers[k].length : 0),
      0
    );
  }

  function buildStaticSvgShell(ctx, box, layerEnabled, selectedLocId, dynamicMarkup, weatherMarkup) {
    const { minX, minY, maxX, maxY, w, h } = box;
    const layers = ctx.spSnap.layers || {};
    const env = ctx.environment || null;
    const seasonBg =
      env?.season === "winter"
        ? ["#d4ddd9", "#bcc9c5"]
        : env?.season === "autumn"
          ? ["#c4ba86", "#ab9d6e"]
          : env?.season === "summer"
            ? ["#acc07e", "#92aa6a"]
            : ["#b6c68c", "#9db47a"];
    let staticSvg =
      `<defs><pattern id="grassArt" width="53" height="43" patternUnits="userSpaceOnUse">` +
      `<path d="M8 12l2 -3 2 3m23 19l2 -4 2 4" stroke="#739456" stroke-width="1" opacity=".28" fill="none"/>` +
      `<circle cx="21" cy="6" r="1" fill="#d3d8a0" opacity=".65"/><circle cx="46" cy="17" r="1.2" fill="#cbd39c" opacity=".5"/></pattern>` +
      `<linearGradient id="groundArt" x2="0" y2="1"><stop stop-color="${seasonBg[0]}"/><stop offset="1" stop-color="${seasonBg[1]}"/></linearGradient>` +
      `<clipPath id="mapArtClip"><rect x="${minX}" y="${minY}" width="${w}" height="${h}" rx="8"/></clipPath></defs>` +
      `<rect x="${minX}" y="${minY}" width="${w}" height="${h}" rx="8" fill="url(#groundArt)" stroke="#9baf79" stroke-width="2"/>` +
      `<g clip-path="url(#mapArtClip)"><g id="worldStaticLayer"><rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="url(#grassArt)"/>${drawTerrain(layers, env)}`;
    if (layerEnabled("grid")) {
      const sx = Math.max(50, Math.round(w / 10 / 10) * 10);
      const sy = Math.max(50, Math.round(h / 6 / 10) * 10);
      for (let x = Math.ceil(minX / sx) * sx; x <= maxX; x += sx) {
        staticSvg += `<path d="M${x} ${minY}V${maxY}" stroke="#526a49" opacity=".3"/><text x="${x + 3}" y="${minY + 12}" fill="#40583b" font-size="10">${x}</text>`;
      }
      for (let y = Math.ceil(minY / sy) * sy; y <= maxY; y += sy) {
        staticSvg += `<path d="M${minX} ${y}H${maxX}" stroke="#526a49" opacity=".3"/>`;
      }
    }
    for (const loc of [...ctx.locs].sort((a, b) => num(a.y) - num(b.y))) {
      if (!Number.isFinite(loc.x) || !Number.isFinite(loc.y) || loc.active === false) continue;
      if (!layerEnabled(loc.kind === "private" ? "private" : "public")) continue;
      const lw = num(loc.width, 90);
      const lh = num(loc.height, 60);
      const sel = selectedLocId === loc.id;
      const raw = ctx.spSnap.locations?.[loc.id] || {};
      const artLoc = { ...loc, asset_key: raw.asset_key, visual_type: raw.visual_type };
      const label =
        loc.kind === "private"
          ? String(loc.owner || loc.name).trim().split(/\s+/).map((p, i) => (i === 0 ? p : p[0] + ".")).join(" ") + " の家"
          : (V.jp ? V.jp.location(loc.name) : loc.name);
      staticSvg +=
        `<g class="world-location" role="button" tabindex="0" data-location="${attr(loc.id)}" aria-label="${attr(label)}">` +
        `<rect class="loc-bg" x="${loc.x - lw / 2}" y="${loc.y - lh / 2}" width="${lw}" height="${lh}" rx="8" fill="transparent" stroke="${sel ? "#fff9d7" : "transparent"}" stroke-width="3"/>` +
        `${buildingArt(artLoc)}${durabilityBarMarkup(loc.x, loc.y + lh / 2 - 5, lw, raw.durability)}` +
        `<text x="${loc.x}" y="${loc.y + lh / 2 + 12}" text-anchor="middle" font-size="11" font-weight="700" fill="#38452e" stroke="#f4e8c6" stroke-width="3.2" paint-order="stroke">${attr(worldShort(label, 25))}</text></g>`;
    }
    staticSvg += drawHumanProjects(ctx);
    return staticSvg + `</g><g id="worldDynamicLayer">${dynamicMarkup}</g><g id="worldAtmosphereLayer">${weatherMarkup}</g></g>`;
  }

  V.worldStaticLayer = {
    num,
    hashArt,
    countTerrainFeatures,
    buildStaticSvgShell,
  };
})(window);
