"use strict";

(function (H) {
  const ink = "#1b1622";
  const boots = ["#392334", "#643434", "#9e593a", "#e7a55e"];
  const gold = "#ffda78";

  // Scan each curved patch in whole pixels, lighting the upper left edge.
  function patch(draw, x, y, w, h, tones, radius = 3) {
    for (let j = 0; j < h; j++) {
      const edge = Math.min(j, h - 1 - j);
      const cut = Math.ceil(radius * Math.max(0, 1 - edge / radius) ** 2);
      const left = x + cut;
      const span = w - cut * 2;
      draw(left, y + j, span, 1, ink);
      if (!edge || span < 3) continue;
      draw(left + 1, y + j, span - 2, 1, tones[0]);
      if (edge === 1 && j > 1) continue;
      draw(left + 1, y + j, Math.ceil((span - 2) * .8), 1, tones[1]);
      if (j > h * .73) continue;
      draw(left + 1, y + j, Math.ceil((span - 2) * .58), 1, tones[2]);
      draw(left + 1, y + j, j < 3 ? Math.ceil(span * .45) : 1, 1, tones[3]);
    }
  }

  H.drawResident = (ctx, frame, look, slots) => {
    const { female, style, cut, cloth, shade, hair, light, age } = look;
    const hOff = look.heightOff || 0;
    const sOff = look.shoulderW || 0;
    const bob = frame % 2;
    const stride = [0, 0, -4, -1, 4, 1, 0, 2][frame];
    const sway = Math.sign(stride) || bob;
    const skin = H.skinPalette(look.skin || 1, look.tone || "normal");
    const wool = ["#302337", shade, cloth, "#ffde99"];
    const hiHair = age >= 48 ? "#e5edf5" : "#f8c37e";
    const locks = ["#301f32", age >= 52 ? "#8c939e" : hair, age >= 52 ? "#c8d0db" : light, hiHair];
    function draw(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(frame * 48 + x, y + bob, w, h);
    }
    function drawUp(x, y, w, h, color) {
      draw(x, y + hOff, w, h, color);
    }
    for (const s of [-1, 1]) {
      const x = 19 + s * (6 + stride);
      const sole = 63 - bob - (frame === 3 && s < 0 || frame === 5 && s > 0 ? 4 : 0);
      patch(draw, x, 44 + hOff, 9, Math.max(10, 13 - hOff), wool);
      patch(draw, x, sole - 10, 9, 11, boots, 2);
      draw(x, sole - 9, 9, 2, boots[3]);
      draw(x + 6, sole - 7, 2, 2, gold);
      patch(draw, x, sole - 4, 11, 5, boots, 1);
    }
    for (let j = 0; j < 24; j++) {
      const x = 13 - Math.floor(j * .37) + sway * Math.floor(j / 9);
      drawUp(x, 30 + j, 19, 1, ink);
      drawUp(x + 1, 30 + j, 16, 1, j > 21 ? cloth : shade);
      drawUp(x + 2, 30 + j, 2, 1, cloth);
    }
    if (female && style !== 2 && style !== 4) {
      patch(drawUp, 4, 5, 12, 13, locks, 5);
      patch(drawUp, 3 + sway, 12, 9, style === 1 ? 14 : style === 3 ? 10 : 23, locks);
      drawUp(5, 12, 8, 3, "#df4651");
    }
    if (/pack/.test(slots.accessory?.key)) patch(drawUp, 3 - Math.max(0, sOff), 30, 13, 18, boots);
    for (const s of [-1, 1]) {
      const x = s < 0 ? 8 - sOff : 31 + sOff;
      const y = 32 - (s > 0 && frame === 6 ? 7 : s * sway);
      patch(drawUp, x, y, 9, 13, wool);
      drawUp(x + 1, y + 10, 7, 2, gold);
      patch(drawUp, x + 1, y + 12, 7, 6, skin, 2);
    }
    const tw = 20 + sOff * 2;
    const tx = 14 - sOff;
    patch(drawUp, tx, 29, tw, 21, wool, 4);
    for (let j = 0; j < (female || cut === 2 ? 11 : 7); j++) {
      const width = 18 + sOff * 2 + 2 * Math.floor(j / 3);
      const x = Math.round(24 - width / 2);
      drawUp(x, 43 + j, width, 1, ink);
      for (let i = 1; i < width - 1; i++) drawUp(x + i, 43 + j, 1, 1, wool[[0, 1, 2, 2, 1][i % 5]]);
      if (j === (female || cut === 2 ? 10 : 6)) drawUp(x, 43 + j, width, 1, gold);
    }
    for (let j = 0; j < 9; j++) {
      const x = 29 - j;
      drawUp(x, 33 + j, 4, 1, boots[0]);
      drawUp(x + 1, 33 + j, 2, 1, boots[2]);
    }
    drawUp(25, 37, 3, 2, gold);
    drawUp(16, 39, 4, 1, shade);
    drawUp(tx, 41, tw, 4, ink);
    drawUp(tx + 1, 42, tw - 2, 2, boots[2]);
    drawUp(22, 41, 6, 4, gold);
    drawUp(23, 42, 4, 2, boots[0]);
    patch(drawUp, 12 - sOff, 28, 24 + sOff * 2, 7, ["#542439", "#9e343b", "#d6543b", "#ffc46c"]);
    if (/hood|traveler/.test(slots.outfit?.key)) patch(drawUp, 7, 2, 32, 29, wool, 9);
    H.drawFace(drawUp, patch, look, locks, frame === 7, sway);
    H.dress(drawUp, slots, frame === 6, frame === 7);
  };
})(window.AgentpiaViewer.hd2d);
