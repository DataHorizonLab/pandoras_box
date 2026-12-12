"use strict";

// Pure SVG art sprites for static World View layer: trees, brush, minerals, buildings, and durability bars.
(function (global) {
  const V = global.AgentpiaViewer;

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

  function brushArt(b, season = "spring") {
    const x = num(b.x), y = num(b.y), r = Math.max(10, num(b.radius, 18));
    const col = season === "winter" ? "#98a99e" : season === "autumn" ? "#9b8c4c" : "#5e8644";
    const hi = season === "winter" ? "#c2d1c8" : season === "autumn" ? "#c2ad5e" : "#80ab59";
    if (b.kind === "shrub") {
      return `<g transform="translate(${x} ${y})" pointer-events="none" opacity=".88"><ellipse cy="4" rx="${(r * 0.65).toFixed(1)}" ry="${(r * 0.32).toFixed(1)}" fill="#3d5630" opacity=".24"/><circle cx="${(-r * 0.3).toFixed(1)}" cy="0" r="${(r * 0.42).toFixed(1)}" fill="${col}"/><circle cx="${(r * 0.25).toFixed(1)}" cy="-1" r="${(r * 0.38).toFixed(1)}" fill="${hi}"/><circle cx="0" cy="${(-r * 0.22).toFixed(1)}" r="${(r * 0.34).toFixed(1)}" fill="${col}"/></g>`;
    }
    return `<g transform="translate(${x} ${y})" pointer-events="none" stroke-linecap="round" opacity=".78"><path d="M-9 5q-3-9-6-13M-4 6q0-10 2-15M2 6q3-10 7-14M8 5q4-8 6-11" fill="none" stroke="${col}" stroke-width="2"/><path d="M-6 5q-1-7-3-11M0 6q2-8 4-12M5 5q2-6 4-9" fill="none" stroke="${hi}" stroke-width="1.4"/></g>`;
  }

  function mineralArt(dep) {
    const x = num(dep.x), y = num(dep.y);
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
    const w = num(loc.width, 90), h = num(loc.height, 60);
    const home = loc.kind === "private";
    const name = String(loc.name || "");
    const kind = String(loc.asset_key || loc.visual_type || "").toLowerCase();
    const isRuined = loc.status === "ruined";
    if (kind === "open_ground") return "";
    if (kind === "wild_meadow") {
      return `<g transform="translate(${loc.x} ${loc.y})" pointer-events="none" opacity=".72"><ellipse rx="34" ry="18" fill="#a9b977" opacity=".45"/><path d="M-18 4q-2-7-4-10M-8 6q1-8 3-11M10 5q3-7 5-10M18 2q2-6 4-8" fill="none" stroke="#648847" stroke-width="1.8" stroke-linecap="round"/></g>`;
    }
    const park = kind === "park" || (!kind && /park|公園|庭園/i.test(name));
    const cafe = kind === "cafe" || (!kind && /cafe|inn|tavern|カフェ|宿|酒場/i.test(name));
    const library = kind === "library" || (!kind && /library|school|図書|学校/i.test(name));
    const colors = ["#a65e45", "#b9804e", "#64828a", "#9d7652", "#84698c"];
    const roof = kind === "crude_shelter" ? "#8b7355" : home ? colors[hashArt(loc.id) % colors.length] : cafe ? "#a65e45" : library ? "#657d9b" : "#8c7452";
    let s = `<g transform="translate(${loc.x} ${loc.y}) scale(${w / 120} ${h / 84})" pointer-events="none" opacity="${isRuined ? ".58" : "1"}">`;
    if (kind === "lean_to") {
      return s + '<ellipse cy="12" rx="30" ry="10" fill="#4f623a" opacity=".28"/><polygon points="-28,12 -4,-18 28,12" fill="#8d6e48" stroke="#5b4328" stroke-width="1.8"/><path d="M-24,8 L-4,-14 L18,8" fill="none" stroke="#6d8c4a" stroke-width="3" stroke-linecap="round"/><line x1="-22" y1="12" x2="-4" y2="-18" stroke="#4f3820" stroke-width="2.4"/></g>';
    }
    if (kind === "hearth" || kind === "clearing") {
      return s + '<ellipse cy="4" rx="34" ry="20" fill="#b49e76" opacity=".62"/><circle cx="0" cy="2" r="15" fill="#7c6f5b" stroke="#4b4236" stroke-width="1.8"/><circle cx="0" cy="2" r="8" fill="#f97316"/><circle cx="0" cy="1" r="4" fill="#fde047"/><rect x="-34" y="-6" width="14" height="5" rx="2" fill="#8b5e3c"/><rect x="20" y="-6" width="14" height="5" rx="2" fill="#8b5e3c"/></g>';
    }
    if (kind === "bivouac") {
      return s + '<polygon points="-24,14 0,-14 24,14" fill="#c7b28a" stroke="#7c6747" stroke-width="1.6"/><line x1="0" y1="-14" x2="0" y2="14" stroke="#6b5335" stroke-width="1.4"/></g>';
    }
    s += `<rect x="-60" y="-42" width="120" height="84" rx="9" fill="${park ? "#8da861" : "#c6bf96"}" opacity=".72"/><rect x="-58" y="-40" width="116" height="80" rx="8" fill="none" stroke="#e3d8b6" stroke-width="1.6"/>`;
    if (kind === "well") {
      s += '<circle cx="0" cy="0" r="18" fill="#9ca3af" stroke="#4b5563" stroke-width="2"/><circle cx="0" cy="0" r="11" fill="#38bdf8"/><path d="M-16,-14 L0,-26 L16,-14" fill="none" stroke="#78350f" stroke-width="2.5"/>';
    } else if (kind === "garden") {
      s += '<rect x="-46" y="-26" width="92" height="52" rx="6" fill="#8b6f47" opacity=".78"/><path d="M-38 -14h76M-38 -2h76M-38 10h76" stroke="#4d7c3f" stroke-width="5" stroke-dasharray="7 6" stroke-linecap="round"/>';
    } else if (park) {
      s += '<path d="M-55 13 Q-20 4 0 10T55 -8" fill="none" stroke="#c9ba93" stroke-width="12" stroke-linecap="round"/><ellipse cx="7" cy="-4" rx="19" ry="12" fill="#d9d5bc" stroke="#aea88e" stroke-width="2"/><ellipse cx="7" cy="-4" rx="14" ry="8" fill="#77b1be"/>' + treeArt(-42, -12, 0.75) + treeArt(43, -13, 0.75);
    } else {
      s += `<ellipse cx="3" cy="31" rx="46" ry="11" fill="#626c47" opacity=".25"/><path d="M-13 29h26l8 13h-42z" fill="#e2d3b0"/><path d="M-42 -8L42 -8 42 27 -42 27Z" fill="#ead4ac" stroke="#796c52" stroke-width="1.5"/><path d="M42 -8l9 -6v32l-9 9z" fill="#bda278" stroke="#796c52" stroke-width="1.2"/><path d="M-48 -8L-29 -32H29L48 -8 0 -16Z" fill="${roof}" stroke="#665545" stroke-width="1.6"/><path d="M-48 -8L0 -23 48 -8 0 -37Z" fill="${roof}" stroke="#665545" stroke-width="1.4"/><rect x="-8" y="8" width="16" height="20" rx="2" fill="#946e4d" stroke="#65513c" stroke-width="1.1"/>`;
      for (const xx of [-31, 20]) s += `<rect x="${xx}" y="3" width="13" height="15" rx="1.5" fill="#f9d897" stroke="#8a7154" stroke-width="1.4"/>`;
      if (cafe) s += '<path d="M-36 -3h72l7 10h-86z" fill="#f3d5b6" stroke="#986c52" stroke-width="1"/><path d="M-41 7h84" stroke="#ac624d" stroke-width="2"/>';
      if (library) s += '<path d="M-12 -9L0 -20 12 -9Z" fill="#e9d9ba" stroke="#776a50"/>';
      if (home) s += '<rect x="23" y="-34" width="8" height="14" fill="#af9274" stroke="#77634c"/>';
    }
    return s + "</g>";
  }

  function smoothCurvePath(pts) {
    if (!Array.isArray(pts) || pts.length < 2) return "";
    if (pts.length === 2) return `M${pts[0][0]},${pts[0][1]} L${pts[1][0]},${pts[1][1]}`;
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0]},${p2[1]}`;
    }
    return d;
  }

  function waterPalette(f, waterScale) {
    const q = String(f?.water_quality || "fresh");
    if (f?.kind === "sea") return { edge: "#d8c394", fill: "#4689a8", deep: "#2f6b8a", foam: "#e2f5fb" };
    if (q === "foul") return { edge: "#585f36", fill: "#6e773f", deep: "#51592c", foam: "#b8c28a" };
    if (q === "stagnant") return { edge: "#627345", fill: "#7d9256", deep: "#637542", foam: "#c8d6a6" };
    if (q === "murky") return { edge: "#567d77", fill: "#719e95", deep: "#58837b", foam: "#cbe3dd" };
    const main = f?.kind === "canal" ? "#4ea8c8" : waterScale >= 1.4 ? "#5da4ba" : "#76bdd1";
    return { edge: f?.kind === "canal" ? "#7b705b" : "#5a93a6", fill: main, deep: "#4b8fa8", foam: "#d4f4fc" };
  }

  V.worldStaticArt = { num, hashArt, smoothCurvePath, waterPalette, treeArt, brushArt, mineralArt, durabilityBarMarkup, buildingArt };
})(window);
