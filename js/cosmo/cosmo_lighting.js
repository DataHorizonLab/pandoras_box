"use strict";

// Cosmogenesis Light Source Physics -> Three.js RGB/Position helper (0 starless / 1 single / 2 binary stars).
(function (global) {
  const C = (global.CosmoViewer = global.CosmoViewer || {});

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function kelvinToRgb01(k) {
    const t = clamp(Number(k || 5700), 1800, 12000) / 100;
    let r = 255;
    let g = 255;
    let b = 255;
    if (t <= 66) {
      g = 99.4708 * Math.log(t) - 161.1195;
      b = t <= 19 ? 0 : 138.5177 * Math.log(t - 10) - 305.0448;
    } else {
      r = 329.6987 * Math.pow(t - 60, -0.1332);
      g = 288.1221 * Math.pow(t - 60, -0.0755);
    }
    return [clamp(r / 255, 0.15, 1), clamp(g / 255, 0.15, 1), clamp(b / 255, 0.15, 1)];
  }

  function sourceDir(ls, idx) {
    const ph = ((Number(ls.phase_01 || 0.25) % 1) + 1) % 1;
    if (ls.tidally_locked) return [idx === 0 ? 1.55 : -1.45, 0.56, idx === 0 ? 0.2 : -0.25];
    const ang = ph * Math.PI * 2 + idx * 0.7;
    const elev = -Math.cos(ang);
    return [Math.sin(ang) * 1.48, Math.max(0.28, elev * 1.32 + 0.36), idx === 0 ? 0.65 : -0.62];
  }

  function computeLighting(epoch, moodKey, MOODS) {
    if (moodKey !== "auto") {
      const m = MOODS[moodKey] || MOODS.day;
      return {
        bg: m.bg, fog: m.fog, fogD: m.fogD,
        sunRgb: null, sunHex: m.sunCol, sunInt: m.sunInt, sunPos: m.sunPos,
        rimRgb: null, rimHex: m.rimCol, rimInt: m.rimInt, rimPos: [-m.sunPos[0], 0.45, -m.sunPos[2]],
        hemiSky: m.hemiSky, hemiGnd: m.hemiGnd, hemiInt: m.hemiInt, ambInt: m.ambInt,
        waterSun: m.waterSun,
      };
    }
    const sources = epoch && Array.isArray(epoch.light_sources) ? epoch.light_sources : null;
    if (sources) {
      if (!sources.length) {
        // Starless abyssal geothermal world (visible ambient bounce so terrain/water remain clear)
        return {
          bg: 0x091324, fog: 0x0b1629, fogD: 0.000038,
          sunRgb: [0.56, 0.74, 0.96], sunHex: null, sunInt: 1.25, sunPos: [0.55, 1.15, 0.55],
          rimRgb: [1.0, 0.64, 0.34], rimHex: null, rimInt: 1.05, rimPos: [-0.8, 0.45, -0.7],
          hemiSky: 0x466699, hemiGnd: 0x35251c, hemiInt: 0.92, ambInt: 0.38,
          waterSun: [0.64, 0.80, 0.98],
        };
      }
      const s0 = sources[0];
      const rgb0 = kelvinToRgb01(s0.color_temp_k);
      const pos0 = sourceDir(s0, 0);
      const lum0 = clamp(Number(s0.luminosity || 1.0), 0.15, 2.5);
      const elev0 = pos0[1];
      const isNight = !s0.tidally_locked && elev0 < 0.36 && sources.length === 1;
      const s1 = sources[1] || null;
      const rgb1 = s1 ? kelvinToRgb01(s1.color_temp_k) : [0.45, 0.76, 1.0];
      const pos1 = s1 ? sourceDir(s1, 1) : [-pos0[0], 0.45, -pos0[2]];
      const lum1 = s1 ? clamp(Number(s1.luminosity || 0.7), 0.15, 2.5) : 0.55;
      return {
        bg: isNight ? 0x070d1c : s1 ? 0x131b30 : 0x102238,
        fog: isNight ? 0x081022 : s1 ? 0x192138 : 0x142842,
        fogD: 0.000042,
        sunRgb: rgb0, sunHex: null, sunInt: clamp((isNight ? 0.9 : 2.1) * lum0, 0.4, 3.2), sunPos: pos0,
        rimRgb: rgb1, rimHex: null, rimInt: clamp((s1 ? 1.85 : 0.65) * lum1, 0.3, 2.8), rimPos: pos1,
        hemiSky: isNight ? 0x3b588c : 0x9ecaff, hemiGnd: 0x3a2e25,
        hemiInt: isNight ? 0.72 : 0.92, ambInt: isNight ? 0.22 : 0.26,
        waterSun: rgb0,
      };
    }
    const orb = epoch && epoch.orbital;
    let key = "day";
    let sunPos = null;
    if (orb && orb.tidally_locked) { key = "sunset"; sunPos = [1.6, 0.58, 0.15]; }
    else if (orb && typeof orb.diurnal_phase_01 === "number") {
      const ph = ((orb.diurnal_phase_01 % 1) + 1) % 1;
      const ev = -Math.cos(ph * Math.PI * 2);
      key = ev > 0.28 ? "day" : ev > -0.22 ? "sunset" : "night";
      sunPos = [Math.sin(ph * Math.PI * 2) * 1.45, Math.max(0.32, ev * 1.35 + 0.35), 0.65];
    }
    const m = MOODS[key] || MOODS.day;
    const p = sunPos || m.sunPos;
    return {
      bg: m.bg, fog: m.fog, fogD: m.fogD,
      sunRgb: null, sunHex: m.sunCol, sunInt: m.sunInt, sunPos: p,
      rimRgb: null, rimHex: m.rimCol, rimInt: m.rimInt, rimPos: [-p[0], 0.45, -p[2]],
      hemiSky: m.hemiSky, hemiGnd: m.hemiGnd, hemiInt: m.hemiInt, ambInt: m.ambInt,
      waterSun: m.waterSun,
    };
  }

  C.lighting3d = { computeLighting, kelvinToRgb01 };
})(window);
