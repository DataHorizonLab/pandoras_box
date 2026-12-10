"use strict";

// Procedural day/night lighting (morning, day, evening, night) and animated weather SVG effects.
(function (global) {
  const V = global.AgentpiaViewer;
  const attr = V.esc;

  const WEATHER_META = {
    clear: { icon: "☀️", label: "晴れ" },
    cloudy: { icon: "☁️", label: "曇り" },
    rain: { icon: "🌧️", label: "雨" },
    storm: { icon: "⛈️", label: "嵐" },
    snow: { icon: "❄️", label: "雪" },
    blizzard: { icon: "🌨️", label: "吹雪" },
    heatwave: { icon: "🔥", label: "猛暑" },
  };

  function classifyTimeOfDay(minuteOfDay) {
    const m = ((Number(minuteOfDay) || 720) % 1440 + 1440) % 1440;
    if (m >= 300 && m < 510) return { phase: "morning", icon: "🌅", label: "朝", tint: "rgba(253,186,116,0.14)", nightAlpha: 0 };
    if (m >= 510 && m < 990) return { phase: "day", icon: "☀️", label: "昼", tint: "", nightAlpha: 0 };
    if (m >= 990 && m < 1170) return { phase: "evening", icon: "🌇", label: "夕", tint: "rgba(234,88,12,0.20)", nightAlpha: 0.35 };
    return { phase: "night", icon: "🌙", label: "晩", tint: "rgba(15,23,42,0.42)", nightAlpha: 1.0 };
  }

  function drawWindowLights(ctx, nightAlpha) {
    if (nightAlpha <= 0 || !ctx || !ctx.spSnap || !ctx.spSnap.locations) return "";
    let s = '<g class="world-window-lights" pointer-events="none">';
    const op = (0.35 + 0.55 * nightAlpha).toFixed(2);
    for (const loc of Object.values(ctx.spSnap.locations)) {
      if (!loc || loc.active === false) continue;
      const lx = Number(loc.x);
      const ly = Number(loc.y);
      if (!Number.isFinite(lx) || !Number.isFinite(ly)) continue;
      const bw = Math.max(18, Number(loc.width || 36));
      const bh = Math.max(14, Number(loc.height || 26));
      s +=
        `<ellipse cx="${lx.toFixed(1)}" cy="${(ly + 2).toFixed(1)}" rx="${(bw * 0.65).toFixed(1)}" ry="${(bh * 0.55).toFixed(1)}" fill="#fde047" fill-opacity="${(0.14 * nightAlpha).toFixed(2)}"/>` +
        `<rect x="${(lx - 8).toFixed(1)}" y="${(ly - 4).toFixed(1)}" width="5" height="5" rx="1" fill="#fef08a" fill-opacity="${op}"/>` +
        `<rect x="${(lx + 3).toFixed(1)}" y="${(ly - 4).toFixed(1)}" width="5" height="5" rx="1" fill="#fef08a" fill-opacity="${op}"/>`;
    }
    return s + "</g>";
  }

  function drawCelestialAndStars(tod, minute, minX, minY, w, h, weather) {
    let s = "";
    const isCloudy = weather === "storm" || weather === "blizzard";
    if (tod.phase === "night" && !isCloudy) {
      const starCount = weather === "clear" ? 28 : 12;
      for (let i = 0; i < starCount; i++) {
        const sx = minX + ((i * 137 + 41) % Math.max(20, Math.floor(w)));
        const sy = minY + ((i * 73 + 19) % Math.max(20, Math.floor(h * 0.42)));
        const tw = 0.45 + 0.45 * Math.abs(Math.sin(minute * 0.15 + i * 1.7));
        s += `<circle cx="${sx}" cy="${sy}" r="${i % 3 === 0 ? 1.8 : 1.1}" fill="#fef9c3" opacity="${tw.toFixed(2)}"/>`;
      }
      const mx = minX + w - 58;
      const my = minY + 34;
      s += `<circle cx="${mx}" cy="${my}" r="11" fill="#fef08a" opacity="0.88"/><circle cx="${mx + 4}" cy="${my - 2}" r="9.5" fill="#1e293b" opacity="0.82"/>`;
    } else if ((tod.phase === "morning" || tod.phase === "day" || tod.phase === "evening") && weather === "clear") {
      const ratio = Math.max(0, Math.min(1, (minute - 300) / 870));
      const sx = minX + 48 + ratio * Math.max(40, w - 96);
      const sy = minY + 46 - Math.sin(ratio * Math.PI) * 24;
      const sunCol = tod.phase === "day" ? "#fde047" : "#fb923c";
      s += `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="15" fill="${sunCol}" opacity="0.22"/><circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="7.5" fill="${sunCol}" opacity="0.72"/>`;
      if (tod.phase === "day") {
        for (let i = 0; i < 3; i++) {
          const rx = minX + w * (0.18 + i * 0.28);
          s += `<polygon points="${rx},${minY} ${rx + 42},${minY} ${rx - 30},${minY + h} ${rx - 72},${minY + h}" fill="#fef9c3" opacity="0.06"/>`;
        }
      }
    }
    return s;
  }

  function drawWeatherFx(weather, minute, minX, minY, w, h) {
    let s = "";
    const drift = (Number(minute || 0) * 9) % Math.max(40, Math.floor(w));
    if (weather === "cloudy" || weather === "rain" || weather === "storm") {
      const nClouds = weather === "cloudy" ? 5 : 6;
      const col = weather === "storm" ? "#1e293b" : "#94a3b8";
      const op = weather === "storm" ? "0.24" : weather === "rain" ? "0.18" : "0.14";
      for (let i = 0; i < nClouds; i++) {
        const cx = minX + ((i * 211 + drift) % Math.max(60, Math.floor(w + 120))) - 60;
        const cy = minY + 34 + (i % 3) * 44;
        s += `<ellipse cx="${cx.toFixed(1)}" cy="${cy}" rx="56" ry="20" fill="${col}" opacity="${op}"/><ellipse cx="${(cx + 34).toFixed(1)}" cy="${cy + 6}" rx="42" ry="15" fill="${col}" opacity="${op}"/>`;
      }
    }
    if (weather === "rain" || weather === "storm") {
      const tint = weather === "storm" ? "rgba(15,23,42,0.24)" : "rgba(51,65,85,0.10)";
      s += `<rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="${tint}"/>`;
      const count = weather === "storm" ? 52 : 30;
      const slant = weather === "storm" ? 14 : 7;
      for (let i = 0; i < count; i++) {
        const rx = minX + ((i * 97 + Math.floor(minute * 13)) % Math.max(10, Math.floor(w)));
        const ry = minY + ((i * 61 + Math.floor(minute * 29)) % Math.max(10, Math.floor(h)));
        s += `<line x1="${rx}" y1="${ry}" x2="${rx - slant}" y2="${ry + 19}" stroke="#cbd5e1" stroke-opacity="${weather === "storm" ? 0.60 : 0.42}" stroke-width="1.2"/>`;
      }
      for (let i = 0; i < 7; i++) {
        const px = minX + ((i * 151 + 30) % Math.max(20, Math.floor(w)));
        const py = minY + h * 0.25 + ((i * 83) % Math.max(20, Math.floor(h * 0.68)));
        const rr = 3 + ((Math.floor(minute * 2) + i * 3) % 7);
        s += `<ellipse cx="${px}" cy="${py}" rx="${rr}" ry="${(rr * 0.4).toFixed(1)}" fill="none" stroke="#bae6fd" stroke-opacity="0.35" stroke-width="0.9"/>`;
      }
      if (weather === "storm" && Math.floor(minute) % 19 === 0) {
        const lx = minX + w * 0.62;
        s += `<rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="rgba(255,255,255,0.16)"/>`;
        s += `<polyline points="${lx},${minY} ${lx - 18},${minY + 90} ${lx + 8},${minY + 145} ${lx - 22},${minY + 250}" fill="none" stroke="#fef08a" stroke-width="2.6" opacity="0.92"/>`;
      }
    } else if (weather === "snow" || weather === "blizzard") {
      const tint = weather === "blizzard" ? "rgba(226,232,240,0.30)" : "rgba(241,245,249,0.14)";
      s += `<rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="${tint}"/>`;
      const count = weather === "blizzard" ? 56 : 30;
      for (let i = 0; i < count; i++) {
        const wind = weather === "blizzard" ? 22 : 6;
        const rx = minX + ((i * 89 + Math.floor(minute * wind)) % Math.max(10, Math.floor(w)));
        const ry = minY + ((i * 53 + Math.floor(minute * 11)) % Math.max(10, Math.floor(h)));
        const r = weather === "blizzard" ? 2.3 : (i % 2 === 0 ? 2.0 : 1.3);
        s += `<circle cx="${rx}" cy="${ry}" r="${r}" fill="#ffffff" opacity="0.80"/>`;
      }
    } else if (weather === "heatwave") {
      s += `<rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="rgba(245,158,11,0.13)"/>`;
      for (let i = 0; i < 5; i++) {
        const hy = minY + h * (0.25 + i * 0.14);
        const shift = Math.sin(minute * 0.3 + i) * 14;
        s += `<path d="M${minX + 40} ${hy} Q${minX + w * 0.3 + shift} ${hy - 7} ${minX + w * 0.5} ${hy} T${minX + w - 40} ${hy}" fill="none" stroke="#f59e0b" stroke-opacity="0.22" stroke-width="1.5"/>`;
      }
    }
    return s;
  }

  let previewMode = "auto";

  function setPreviewMode(mode) {
    previewMode = String(mode || "auto");
  }

  function getPreviewMode() {
    return previewMode;
  }

  function drawAtmosphereOverlay(env, minX, minY, w, h, ctx) {
    let minute = ctx && Number.isFinite(Number(ctx.minute)) ? Number(ctx.minute) : 720;
    let weather = String((env && env.weather) || "clear");
    if (previewMode === "morning") minute = 400;
    else if (previewMode === "day") minute = 720;
    else if (previewMode === "evening") minute = 1060;
    else if (previewMode === "night") minute = 1320;
    else if (WEATHER_META[previewMode]) weather = previewMode;

    const tod = classifyTimeOfDay(minute);
    const wMeta = WEATHER_META[weather] || { icon: "🌤️", label: weather };
    const seasonLabel = env && env.season && V.jp ? V.jp.season(env.season) + " · " : "";

    let s = '<g class="world-atmosphere" pointer-events="none">';
    if (tod.tint) {
      s += `<rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="${tod.tint}"/>`;
    }
    s += drawWindowLights(ctx, tod.nightAlpha);
    s += drawCelestialAndStars(tod, minute, minX, minY, w, h, weather);
    s += drawWeatherFx(weather, minute, minX, minY, w, h);

    // Compact sky/weather HUD pill in top-left of viewport
    const tempTxt = env && env.temperature_c !== undefined ? " " + env.temperature_c + "℃" : "";
    const pvTag = previewMode !== "auto" ? " [試聴]" : "";
    const hudText = seasonLabel + tod.icon + " " + tod.label + " · " + wMeta.icon + " " + wMeta.label + tempTxt + pvTag;
    const pillW = Math.max(132, hudText.length * 8.6 + 22);
    s +=
      `<rect x="${(minX + 10).toFixed(1)}" y="${(minY + 10).toFixed(1)}" width="${pillW.toFixed(1)}" height="23" rx="11" fill="rgba(15,23,42,0.78)" stroke="rgba(226,232,240,0.55)" stroke-width="1"/>` +
      `<text x="${(minX + 10 + pillW / 2).toFixed(1)}" y="${(minY + 25).toFixed(1)}" font-size="10.5" font-weight="600" text-anchor="middle" fill="#f8fafc">${attr(hudText)}</text>`;
    return s + "</g>";
  }

  V.worldAtmosphere = {
    classifyTimeOfDay,
    drawAtmosphereOverlay,
    setPreviewMode,
    getPreviewMode,
  };
})(window);
