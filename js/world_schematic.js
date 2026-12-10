"use strict";

// Legacy schematic SVG fallback renderer when formal 2D spatial snapshots are unavailable.
(function (global) {
  const V = global.AgentpiaViewer;
  const H = V.worldHistory;

  function schematicPersonMarkup(p, x, y, worldUI) {
    const a = p.a;
    const col = H.worldColor(a.id);
    const selected = worldUI.selectionKind === "agent" && V.state.selectedAgentName === a.name;
    const initials = String(a.name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(s => Array.from(s)[0] || "")
      .join("");
    return (
      '<g class="world-person" role="button" tabindex="0" data-person="' + V.esc(a.id) + '" aria-label="' + V.esc(a.name) + '">' +
      '<rect x="' + (x - 17) + '" y="' + (y - 17) + '" width="250" height="34" rx="6" fill="transparent"/>' +
      '<circle cx="' + x + '" cy="' + y + '" r="15" fill="' + col + '" stroke="' + (selected ? "#ffffff" : "#182d29") + '" stroke-width="' + (selected ? 3 : 1.8) + '"/>' +
      '<text x="' + x + '" y="' + (y + 4) + '" text-anchor="middle" font-size="11" font-weight="700" fill="#172b2d">' + V.esc(initials) + "</text>" +
      '<text x="' + (x + 21) + '" y="' + (y + 4) + '" font-size="12" fill="#eef4e9">' + V.esc(H.worldShort(a.name, 19)) + "</text></g>"
    );
  }

  function schematicAreaMarkup(loc, pop, x, y, w, h, isHome, ctx, worldUI) {
    const col = isHome ? "#cba97e" : "#70b8a1";
    const bg = isHome ? "#373d31" : "#21423b";
    const sel = worldUI.selectionKind === "location" && worldUI.selectedLocation === loc.id;
    const owner = isHome ? ctx.agents.find(a => ctx.placements.get(a.id)?.home?.id === loc.id) : null;
    let s =
      '<g class="world-location" role="button" tabindex="0" data-location="' + V.esc(loc.id) + '" aria-label="' + V.esc(loc.name) + '">' +
      '<rect class="loc-bg" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="13" fill="' + bg + '" stroke="' + (sel ? "#ffffff" : col) + '" stroke-opacity=".85" stroke-width="' + (sel ? 3 : 1.2) + '"/>';
    if (isHome) {
      s +=
        '<path d="M' + (x + 17) + " " + (y + 33) + ' l15 -12 15 12 v17 h-30z" fill="#bfa47d"/>' +
        '<path d="M' + (x + 13) + " " + (y + 33) + ' l19 -16 19 16" fill="none" stroke="#e3c6a1" stroke-width="3"/>' +
        '<rect x="' + (x + 28) + '" y="' + (y + 39) + '" width="8" height="11" fill="#596052"/>';
    } else {
      s +=
        '<rect x="' + (x + 17) + '" y="' + (y + 23) + '" width="32" height="27" rx="5" fill="#417d6d"/>' +
        '<path d="M' + (x + 22) + " " + (y + 30) + ' h22 m-20 7 h18 m-17 7 h16" stroke="#d1e9d8" stroke-width="2"/>';
    }
    s +=
      '<text x="' + (x + 59) + '" y="' + (y + 32) + '" font-size="15" font-weight="700" fill="#eaf2de">' + V.esc(H.worldShort(loc.name || loc.id, 30)) + "</text>" +
      '<text x="' + (x + 59) + '" y="' + (y + 50) + '" font-size="11" fill="#a7c2af">' +
      V.esc(isHome ? (owner ? "所有者: " + H.worldShort(owner.name, 24) : "住居") : "公共の場所") +
      " · 活動記録 " + pop.length + "人</text></g>";
    pop.forEach((p, i) => {
      s += schematicPersonMarkup(p, x + 30, y + 82 + i * 37, worldUI);
    });
    return s;
  }

  function renderSchematicSvg(ctx, worldUI, mapEl) {
    if (!mapEl) return;
    const pub = ctx.locs.filter(l => l.kind !== "private");
    const priv = ctx.locs.filter(l => l.kind === "private");
    const unknown = [...ctx.placements.values()].filter(p => !p.location);
    const W = 1000;
    const colW = 462;
    const gap = 18;
    const x0 = 29;
    let svg = "";
    let y = 52;

    const appendGroup = (title, arr, isHome) => {
      svg += '<text x="29" y="' + (y - 14) + '" fill="#a9cdbb" font-size="14" font-weight="700">' + V.esc(title) + " · " + arr.length + "</text>";
      if (!arr.length) {
        svg += '<text x="30" y="' + (y + 12) + '" font-size="12" fill="#a8b9ac">記録なし</text>';
        y += 54;
        return;
      }
      for (let i = 0; i < arr.length; i += 2) {
        const pair = arr.slice(i, i + 2);
        const h = Math.max(77, ...pair.map(l => 78 + 37 * (ctx.byLoc.get(l.id) || []).length));
        pair.forEach((l, j) => {
          svg += schematicAreaMarkup(l, ctx.byLoc.get(l.id) || [], x0 + j * (colW + gap), y, colW, h, isHome, ctx, worldUI);
        });
        y += h + 13;
      }
      y += 37;
    };

    appendGroup("公共の場所", pub, false);
    appendGroup("住居・所有関係", priv, true);
    svg += '<text x="29" y="' + (y - 14) + '" font-size="14" font-weight="700" fill="#b4c4c5">当日の場所が不明な住民 · ' + unknown.length + "</text>";
    const uh = Math.max(66, 42 + Math.ceil(unknown.length / 3) * 42);
    svg += '<rect x="29" y="' + y + '" width="942" height="' + uh + '" rx="13" fill="#263935" stroke="#77938a" stroke-dasharray="5 4"/>';
    if (!unknown.length) {
      svg += '<text x="48" y="' + (y + 32) + '" fill="#bad7c7" font-size="13">全員の活動場所を確認できました。</text>';
    }
    unknown.forEach((p, i) => {
      svg += schematicPersonMarkup(p, 55 + (i % 3) * 310, y + 27 + Math.floor(i / 3) * 42, worldUI);
    });
    y += uh + 25;

    mapEl.setAttribute("viewBox", "0 0 " + W + " " + y);
    mapEl.innerHTML =
      '<defs><pattern id="worldGrid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#50776a" stroke-opacity=".15"/></pattern></defs>' +
      '<rect width="1000" height="' + y + '" fill="#152b29"/><rect width="1000" height="' + y + '" fill="url(#worldGrid)"/>' + svg;
  }

  V.worldSchematic = { renderSchematicSvg };
})(window);
