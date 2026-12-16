"use strict";

(function (H) {
  const INK = "#1b1622";
  const GOLD = "#ffda78";
  const WHITE = "#fffef3";

  const SKINS = [
    ["#96595b", "#cf8372", "#f6baa0", "#ffe7cf"],
    ["#8b4544", "#c96b51", "#f4a775", "#ffe1ab"],
    ["#844a3a", "#be724b", "#e9a56e", "#fad29c"],
    ["#794833", "#ad6c46", "#d99862", "#f0c18b"],
    ["#6e3e2d", "#9e5c3b", "#c98552", "#e4ae7c"],
    ["#613426", "#8c4e32", "#b77447", "#d59b6d"],
    ["#522a20", "#79402b", "#a1603c", "#c2865d"],
    ["#7c4c4a", "#b87a6a", "#e5b099", "#f8dcc8"],
  ];

  const TINTS = {
    normal: null,
    flushed: ["#983d40", "#d46458", "#f79d7c", "#ffd6b8"],
    cold: ["#6e4b62", "#a57d94", "#d9b9cc", "#f2e4f0"],
    pale: ["#7a5e5e", "#b1948e", "#ddc5b9", "#f3e7dc"],
    sick: ["#6c5b4a", "#9c8b6e", "#c9ba96", "#e6dec0"],
  };

  const IRIS = ["#3f7d99", "#9a5738", "#3e7d52", "#6b5494", "#b57d2c", "#42333e"];
  const CONTOURS = [
    [14, 11, 21, 20, 7], // round
    [15, 10, 19, 21, 6], // oval
    [14, 11, 21, 20, 3], // square
    [16, 11, 17, 21, 5], // slim
    [15, 11, 19, 20, 4], // angular
  ];

  H.skinPalette = (skinIdx, tone) => {
    const base = SKINS[skinIdx % SKINS.length];
    const tint = TINTS[tone];
    if (!tint) return base;
    return base.map((hex, i) => {
      const a = parseInt(hex.slice(1), 16);
      const b = parseInt(tint[i].slice(1), 16);
      const mix = tone === "flushed" ? 0.32 : 0.42;
      const ch = sh => Math.round(((a >> sh) & 255) * (1 - mix) + ((b >> sh) & 255) * mix);
      return "#" + [16, 8, 0].map(sh => ch(sh).toString(16).padStart(2, "0")).join("");
    });
  };

  function drawBrows(draw, x, side, look, hair) {
    const { brow, emotion } = look;
    const col = hair[1];
    const thick = brow === 1 ? 2 : 1;
    if (emotion === "angry") {
      draw(x - 1, 17 + (side > 0 ? 1 : 0), 3, thick, col);
      draw(x + 1, 18 - (side > 0 ? 1 : 0), 3, thick, col);
    } else if (emotion === "worried" || emotion === "grieving") {
      draw(x - 1, 18 - (side > 0 ? 1 : 0), 3, 1, col);
      draw(x + 1, 17 + (side > 0 ? 1 : 0), 3, 1, col);
    } else if (emotion === "focused" || brow === 4) {
      draw(x - 1, 18, 5, thick, col);
    } else if (brow === 2) {
      draw(x - 1, 17, 4, 1, col);
    } else {
      draw(x - 1, 18, 4, thick, col);
    }
  }

  function drawEyes(draw, x, side, look, blink, skin) {
    const { eye, iris, emotion, female, age } = look;
    const irisCol = IRIS[iris % IRIS.length];
    if (blink || emotion === "happy" && eye === 1) {
      draw(x - 1, 22, 5, 1, INK);
      if (emotion === "happy") draw(x, 21, 3, 1, INK);
      return;
    }
    if (emotion === "tired" || emotion === "grieving") {
      draw(x - 1, 21, 5, 1, INK);
      draw(x, 22, 3, 2, INK);
      draw(x + 1, 23, 2, 1, irisCol);
      draw(x, 22, 1, 1, WHITE);
      draw(x - 1, 25, 4, 1, skin[0]);
      return;
    }
    const tall = eye === 0 || eye === 4 ? 4 : eye === 2 || eye === 3 ? 2 : 3;
    const top = tall === 2 ? 21 : 20;
    draw(x - 1, top, 5, 1, INK);
    if (female && (eye === 0 || eye === 1 || eye === 4)) draw(x + (side < 0 ? -2 : 4), top, 1, 1, INK);
    draw(x, top + 1, 3, tall, INK);
    draw(x + 1, top + tall - 1, 2, Math.min(2, tall), irisCol);
    draw(x, top + 1, 1, Math.min(2, tall), WHITE);
    if (emotion === "happy" || eye === 0) draw(x + 1, top + 1, 1, 1, WHITE);
    if (age >= 46) draw(x + (side < 0 ? -2 : 4), 23, 1, 1, skin[0]);
  }

  function drawMouth(draw, look, skin) {
    const { mouth, emotion, female } = look;
    const lip = female ? "#b5525b" : "#8d4649";
    if (emotion === "happy") {
      draw(23, 27, 5, 1, lip);
      draw(22, 26, 1, 1, lip);
      draw(28, 26, 1, 1, lip);
    } else if (emotion === "worried") {
      draw(24, 27, 3, 2, lip);
    } else if (emotion === "angry") {
      draw(23, 27, 5, 1, INK);
      draw(23, 28, 1, 1, lip);
      draw(27, 28, 1, 1, lip);
    } else if (emotion === "grieving" || emotion === "tired") {
      draw(24, 28, 4, 1, lip);
      draw(23, 27, 1, 1, skin[0]);
    } else if (mouth === 0) {
      draw(24, 27, 4, 1, lip);
      draw(28, 26, 1, 1, lip);
    } else if (mouth === 1) {
      draw(24, 27, 3, 1, lip);
    } else if (mouth === 2) {
      draw(23, 27, 5, 1, lip);
    } else if (mouth === 3) {
      draw(25, 27, 2, 1, lip);
    } else {
      draw(24, 27, 4, 1, lip);
    }
  }

  function drawSkillAccent(draw, look, sway) {
    const { badge, cloth } = look;
    if (badge === "glasses") {
      for (const x of [18, 27]) {
        draw(x, 19, 7, 1, "#3a3242");
        draw(x, 25, 7, 1, "#3a3242");
        draw(x, 20, 1, 5, "#3a3242");
        draw(x + 6, 20, 1, 5, "#3a3242");
        draw(x + 1, 20, 1, 1, "#d4f5ff");
      }
      draw(25, 21, 2, 1, "#3a3242");
    } else if (badge === "headband") {
      draw(12, 14, 24, 2, "#d94e43");
      draw(13, 14, 22, 1, "#f78c6b");
      draw(9 + sway, 15, 4, 2, "#d94e43");
    } else if (badge === "leaf_pin") {
      draw(12, 14, 4, 2, "#2f854d");
      draw(13, 13, 3, 2, "#78d46c");
      draw(15, 15, 1, 1, GOLD);
    } else if (badge === "feather") {
      draw(11 + sway, 6, 2, 8, "#e8b954");
      draw(10 + sway, 7, 2, 5, "#df5846");
    } else if (badge === "bandana") {
      draw(12, 13, 24, 3, cloth);
      draw(14, 13, 20, 1, GOLD);
    } else if (badge === "clasp") {
      draw(13, 14, 3, 3, GOLD);
      draw(14, 15, 1, 1, WHITE);
    }
  }

  H.drawFace = (draw, patch, look, hair, blink, sway) => {
    const { female, style, beard, light, contour, tone, age } = look;
    const skin = H.skinPalette(look.skin, tone);
    const [fx, fy, fw, fh, fr] = CONTOURS[contour % CONTOURS.length];
    patch(draw, 10, 5, 27, 24, hair, 7);
    patch(draw, fx, fy, fw, fh, skin, fr);
    draw(fx + 3, fy + 5, fw - 5, fh - 10, skin[2]);
    draw(fx + 5, fy + 7, fw - 8, fh - 11, skin[3]);
    draw(fx - 2, 21, 4, 5, skin[1]);
    draw(fx - 1, 22, 2, 2, skin[3]);
    const cheek = tone === "flushed" ? "#e9665e" : tone === "cold" ? "#e07b8b" : female ? "#f47e78" : "#e69362";
    for (const [x, side] of [[20, -1], [29, 1]]) {
      drawBrows(draw, x, side, look, hair);
      drawEyes(draw, x, side, look, blink, skin);
      draw(x - 2, 25, 3, 1, cheek);
    }
    draw(26, 24, 1, 2, tone === "cold" ? "#d96b75" : skin[1]);
    if (age >= 48) {
      draw(18, 26, 1, 2, skin[0]);
      draw(32, 26, 1, 2, skin[0]);
    }
    if (!female && beard > 0) {
      const rows = beard === 2 ? 6 : 3;
      for (let j = 0; j < rows; j++) {
        const w = beard === 2 ? 17 - j * 2 : 9 - j * 2;
        const bx = beard === 2 ? 17 + j : 21 + j;
        draw(bx, 27 + j, w, 1, hair[j > 3 ? 0 : 1]);
        if (w > 3) draw(bx + 1, 27 + j, 2, 1, light);
      }
    }
    drawMouth(draw, look, skin);
    patch(draw, 10, 4, 26, 13, hair, 6);
    if (!female && (style === 0 || style === 1)) {
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 7; j++) {
          const sx = 10 + i * 6 + Math.floor(j * .6);
          const sy = 2 + i % 2 + j;
          draw(sx, sy, j + 2, 1, INK);
          draw(sx + 1, sy, j, 1, j < 3 ? light : hair[1]);
        }
      }
    }
    if (female && style === 4) {
      patch(draw, 17, 0, 12, 8, hair, 4);
      draw(19, 6, 8, 2, GOLD);
    }
    for (let i = 0; i < 6; i++) {
      const h = [13, 9, 6, 8, 5, 7][i] + (style + i) % 3;
      for (let j = 0; j < h; j++) {
        const bx = 10 + 4 * i + Math.floor(j * .28) + sway;
        const bw = Math.min(6, h - j);
        draw(bx, 10 + j, bw, 1, hair[j === h - 1 ? 0 : j < 3 ? 2 : 1]);
        if (bw > 2) draw(bx, 10 + j, 1, 1, j < 5 ? hair[3] : hair[2]);
      }
    }
    if (female && style === 2) {
      for (let i = 0; i < 5; i++) patch(draw, 10 - i + i % 2 + sway, 20 + i * 4, 7, 6, hair, 2);
      draw(7 + sway, 40, 5, 2, GOLD);
    }
    drawSkillAccent(draw, look, sway);
  };
})(window.AgentpiaViewer.hd2d);
