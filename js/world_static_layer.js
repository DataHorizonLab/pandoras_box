"use strict";

// Static World View SVG layer: terrain, mountain/lake/canal water, brush, roads, bridges, forests, minerals, buildings, projects.
(function (global) {
  const V = global.AgentpiaViewer;
  const C = V.worldContext;
  const A = V.worldStaticArt;
  const { worldShort } = C;
  const { num, hashArt, smoothCurvePath, waterPalette, treeArt, brushArt, mineralArt, durabilityBarMarkup, buildingArt } = A;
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

  function drawHumanProjects(ctx) {
    let s = "";
    for (const pr of ctx.humanProjects || []) {
      if (pr.status !== "under_construction" && pr.status !== "gathering_materials") continue;
      if (!Number.isFinite(Number(pr.x)) || !Number.isFinite(Number(pr.y))) continue;
      const px = Number(pr.x), py = Number(pr.y);
      const pw = Math.max(46, num(pr.width, 84)), ph = Math.max(36, num(pr.height, 60));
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
      if (p && f.polygon.length >= 3) {
        s += `<polygon points="${p}" fill="${TERRAIN_COLORS[f.kind] || "#a8b38a"}" opacity=".55"/>`;
      } else if (f?.zone_type === "mountain" && Number.isFinite(f?.width)) {
        s += `<g pointer-events="none" opacity=".78"><ellipse cx="${num(f.x) + num(f.width) * 0.42}" cy="${num(f.y) + num(f.height) * 0.45}" rx="${num(f.width) * 0.46}" ry="${num(f.height) * 0.44}" fill="#8e9485" opacity=".48"/><polygon points="20,210 95,60 185,210" fill="#7c8277" stroke="#5c6259" stroke-width="1.6"/><polygon points="95,60 122,110 75,112" fill="#e5ebe8" opacity=".72"/><polygon points="120,220 215,82 325,220" fill="#8a9084" stroke="#60665d" stroke-width="1.6"/><polygon points="215,82 240,126 196,128" fill="#e5ebe8" opacity=".68"/></g>`;
      }
    }
    for (const b of list("brush")) {
      if (!b?.cleared && Number.isFinite(b?.x) && Number.isFinite(b?.y)) s += brushArt(b, season);
    }
    for (const f of list("water")) {
      const p = pts(f?.polygon);
      const isSea = f?.kind === "sea";
      const isLake = f?.kind === "lake";
      const isCanal = f?.kind === "canal";
      const isSpring = f?.kind === "headwater_stream" || f?.kind === "spring";
      const pal = waterPalette(f, waterScale);
      const q = String(f?.water_quality || "fresh");
      if (p && f.polygon.length >= 3) {
        s += `<polygon points="${p}" fill="${pal.fill}" stroke="${isSea ? pal.edge : isLake ? "#cfc096" : pal.edge}" stroke-width="${isSea ? 18 : isLake ? 8 : 2}" stroke-linejoin="round"/>`;
        if (isSea) {
          s += `<path d="M980,860q45-16 90-8t95-22M1120,790q40-18 85-10t80-28" fill="none" stroke="${pal.foam}" stroke-width="2.4" opacity=".62" stroke-linecap="round"/><text x="1220" y="838" text-anchor="middle" font-size="13" font-weight="700" fill="#eef9fc" stroke="#1e4c63" stroke-width="3" paint-order="stroke">海・入り江</text>`;
        } else if (isLake && Number.isFinite(f.cx)) {
          const lTag = q === "foul" ? "自然の湖（腐敗・アオコ）" : q === "stagnant" ? "自然の湖（淀み）" : "自然の湖";
          s += `<ellipse cx="${f.cx}" cy="${f.cy}" rx="${(num(f.rx, 100) * 0.62).toFixed(1)}" ry="${(num(f.ry, 70) * 0.56).toFixed(1)}" fill="${pal.deep}" opacity=".55"/><path d="M${f.cx - 42} ${f.cy - 10}q15-6 30 0M${f.cx + 4} ${f.cy + 16}q16-6 32 0" fill="none" stroke="${pal.foam}" stroke-width="2" opacity=".55" stroke-linecap="round"/><text x="${f.cx}" y="${f.cy + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f3d4c" stroke="#d9f3fa" stroke-width="2.5" paint-order="stroke">${lTag}</text>`;
        }
      } else if (Array.isArray(f?.points) && f.points.length >= 2 && f.points.every(isPoint)) {
        const dPath = smoothCurvePath(f.points);
        const w = Math.max(2, num(f.width, isCanal ? 9.5 : 16) * (isCanal ? 1.0 : waterScale));
        s += `<path d="${dPath}" fill="none" stroke="${pal.edge}" stroke-width="${(w + 4).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/>`;
        s += `<path d="${dPath}" fill="none" stroke="${pal.fill}" stroke-width="${w.toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/>`;
        s += `<path d="${dPath}" fill="none" stroke="${pal.foam}" stroke-opacity=".55" stroke-width="2" stroke-dasharray="8 12" stroke-linecap="round"/>`;
        if (isSpring && Array.isArray(f.source_point)) {
          s += `<circle cx="${f.source_point[0]}" cy="${f.source_point[1]}" r="12" fill="#59b5d1" stroke="#d8f5fc" stroke-width="2.2"/><text x="${f.source_point[0] + 18}" y="${f.source_point[1] - 8}" font-size="10.5" font-weight="700" fill="#134e5e" stroke="#eef8fb" stroke-width="2.6" paint-order="stroke">山の湧水・渓流</text>`;
        } else if (isCanal && (q === "stagnant" || q === "foul")) {
          const mid = f.points[Math.floor(f.points.length / 2)];
          s += `<text x="${mid[0]}" y="${mid[1] - 10}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#fef3c7" stroke="#713f12" stroke-width="2.6" paint-order="stroke">${q === "foul" ? "用水路（腐敗）" : "用水路（淀み）"}</text>`;
        }
      }
    }
    for (const f of list("roads")) {
      if (Array.isArray(f?.points) && f.points.length >= 2 && f.points.every(isPoint)) {
        const dPath = smoothCurvePath(f.points);
        const w = Math.max(2, num(f.width, 10));
        const st = ROAD_STYLES[f.surface] || ROAD_STYLES.dirt;
        const closed = f.passable === false || num(f.durability, 100) <= 0;
        s += `<path d="${dPath}" fill="none" stroke="${closed ? "#991b1b" : st.border}" stroke-width="${w + 3}" stroke-linejoin="round" stroke-linecap="round"/>`;
        s += `<path d="${dPath}" fill="none" stroke="${closed ? "#fca5a5" : st.fill}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${closed ? 'stroke-dasharray="6 5"' : ""}/>`;
      }
    }
    for (const br of list("bridges")) {
      const line = pts(br?.points);
      if (line && br.points.length >= 2) {
        const w = Math.max(4, num(br.width, 12));
        const closed = br.passable === false || num(br.durability, 100) <= 0;
        const isWood = String(br.surface || "stone") === "wood";
        const p1 = br.points[0], p2 = br.points[br.points.length - 1];
        const mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2;
        s += `<polyline points="${line}" fill="none" stroke="${closed ? "#991b1b" : isWood ? "#5e4028" : "#5c5b57"}" stroke-width="${w + 4}" stroke-linecap="butt"/>`;
        s += `<polyline points="${line}" fill="none" stroke="${closed ? "#ef4444" : isWood ? "#b98b5b" : "#c8c2b2"}" stroke-width="${w}" stroke-linecap="butt" ${closed ? 'stroke-dasharray="4 4"' : ""}/>`;
        s += closed
          ? `<path d="M${mx - 7} ${my - 7}L${mx + 7} ${my + 7}M${mx + 7} ${my - 7}L${mx - 7} ${my + 7}" stroke="#fef2f2" stroke-width="2.6" stroke-linecap="round"/>`
          : durabilityBarMarkup(mx, my + 12, 34, br.durability);
      }
    }
    for (const dep of list("minerals")) {
      if (Number.isFinite(dep?.x) && Number.isFinite(dep?.y)) s += mineralArt(dep);
    }
    for (const f of list("forests")) {
      if (Number.isFinite(f?.x) && Number.isFinite(f?.y)) {
        s += f.cleared
          ? `<g transform="translate(${f.x} ${f.y})" pointer-events="none" opacity=".65"><ellipse cy="2" rx="6" ry="3.5" fill="#9a744d" stroke="#5c4228" stroke-width="1"/></g>`
          : treeArt(f.x, f.y, Math.min(4, Math.max(0.2, num(f.scale, 1))), season, f.growth_stage || "mature", num(f.quality, 0.7));
      }
      for (const p of Array.isArray(f?.points) ? f.points : []) {
        if (isPoint(p)) s += treeArt(p[0], p[1], 1, season, "mature", 0.7);
      }
    }
    return s;
  }

  function countTerrainFeatures(layers) {
    return ["terrain", "roads", "water", "bridges", "forests", "brush"].reduce(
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
      const lw = num(loc.width, 90), lh = num(loc.height, 60);
      const sel = selectedLocId === loc.id;
      const raw = ctx.spSnap.locations?.[loc.id] || {};
      const ak = String(raw.asset_key || "").toLowerCase();
      const artLoc = { ...loc, asset_key: raw.asset_key, visual_type: raw.visual_type };
      const isBareGround = ak === "open_ground";
      const label = isBareGround
        ? ""
        : loc.kind === "private"
          ? String(loc.owner || loc.name).trim().split(/\s+/).map((p, i) => (i === 0 ? p : p[0] + ".")).join(" ") + (ak === "lean_to" ? " 仮設寝床" : " の家")
          : (V.jp ? V.jp.location(loc.name) : loc.name);
      staticSvg +=
        `<g class="world-location" role="button" tabindex="0" data-location="${attr(loc.id)}" aria-label="${attr(label || loc.name)}">` +
        `<rect class="loc-bg" x="${loc.x - lw / 2}" y="${loc.y - lh / 2}" width="${lw}" height="${lh}" rx="8" fill="transparent" stroke="${sel ? "#fff9d7" : "transparent"}" stroke-width="3"/>` +
        `${buildingArt(artLoc)}${isBareGround || ak === "wild_meadow" ? "" : durabilityBarMarkup(loc.x, loc.y + lh / 2 - 5, lw, raw.durability)}` +
        (label ? `<text x="${loc.x}" y="${loc.y + lh / 2 + 12}" text-anchor="middle" font-size="11" font-weight="700" fill="#38452e" stroke="#f4e8c6" stroke-width="3.2" paint-order="stroke">${attr(worldShort(label, 25))}</text>` : "") +
        `</g>`;
    }
    staticSvg += drawHumanProjects(ctx);
    return staticSvg + `</g><g id="worldDynamicLayer">${dynamicMarkup}</g><g id="worldAtmosphereLayer">${weatherMarkup}</g></g>`;
  }

  V.worldStaticLayer = { num, hashArt, countTerrainFeatures, buildStaticSvgShell };
})(window);
