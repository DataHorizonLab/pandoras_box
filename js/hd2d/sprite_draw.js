"use strict";

(function (H) {
  const ink = "#1b1622";
  const skin = ["#8b4544", "#c96b51", "#f4a775", "#ffe1ab"];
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

  function face(draw, look, hair, blink, sway) {
    const { female, style, beard, light } = look;
    patch(draw, 10, 5, 27, 24, hair, 7);
    patch(draw, 14, 11, 21, 20, skin, 6);
    draw(17, 16, 16, 10, skin[2]);
    draw(19, 18, 13, 9, skin[3]);
    draw(12, 21, 4, 5, skin[1]);
    draw(13, 22, 2, 2, skin[3]);
    for (const x of [20, 29]) {
      draw(x - 1, 18, 4, 1, hair[1]);
      draw(x - 1, blink ? 23 : 20, 5, 1, ink);
      if (!blink) {
        draw(x, 21, 3, 4, ink);
        draw(x + 1, 23, 2, 2, style % 2 ? "#428999" : "#a36347");
        draw(x, 21, 1, 2, "#fffef3");
        draw(x + 1, 21, 1, 1, "#fffef3");
      }
      draw(x - 2, 25, 3, 1, female ? "#f47e78" : "#e69362");
    }
    draw(26, 24, 1, 2, skin[1]);
    if (!female && (beard || style === 3)) {
      for (let j = 0; j < 6; j++) {
        draw(17 + j, 27 + j, 17 - j * 2, 1, hair[j > 3 ? 0 : 1]);
        draw(18 + j, 27 + j, 2, 1, light);
      }
    }
    draw(24, 27, 4, 1, "#91454a");
    patch(draw, 10, 4, 26, 13, hair, 6);
    if (!female && style < 2) {
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 7; j++) {
          const x = 10 + i * 6 + Math.floor(j * .6);
          const y = 2 + i % 2 + j;
          draw(x, y, j + 2, 1, ink);
          draw(x + 1, y, j, 1, j < 3 ? light : hair[1]);
        }
      }
    }
    for (let i = 0; i < 6; i++) {
      const h = [13, 9, 6, 8, 5, 7][i] + (style + i) % 3;
      for (let j = 0; j < h; j++) {
        const x = 10 + 4 * i + Math.floor(j * .28) + sway;
        const w = Math.min(6, h - j);
        draw(x, 10 + j, w, 1, hair[j === h - 1 ? 0 : j < 3 ? 2 : 1]);
        if (w > 2) draw(x, 10 + j, 1, 1, j < 5 ? hair[3] : hair[2]);
      }
    }
    if (female && style === 2) {
      for (let i = 0; i < 5; i++) patch(draw, 10 - i + i % 2 + sway, 20 + i * 4, 7, 6, hair, 2);
      draw(7 + sway, 40, 5, 2, gold);
    }
  }

  H.drawResident = (ctx, frame, look, slots) => {
    const { female, style, cut, cloth, shade, hair, light } = look;
    const bob = frame % 2;
    const stride = [0, 0, -4, -1, 4, 1, 0, 2][frame];
    const sway = Math.sign(stride) || bob;
    const wool = ["#302337", shade, cloth, "#ffde99"];
    const locks = ["#301f32", hair, light, "#f8c37e"];
    function draw(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(frame * 48 + x, y + bob, w, h);
    }
    for (const s of [-1, 1]) {
      const x = 19 + s * (6 + stride);
      const sole = 63 - bob - (frame === 3 && s < 0 || frame === 5 && s > 0 ? 4 : 0);
      patch(draw, x, 44, 9, 13, wool);
      patch(draw, x, sole - 10, 9, 11, boots, 2);
      draw(x, sole - 9, 9, 2, boots[3]);
      draw(x + 6, sole - 7, 2, 2, gold);
      patch(draw, x, sole - 4, 11, 5, boots, 1);
    }
    for (let j = 0; j < 24; j++) {
      const x = 13 - Math.floor(j * .37) + sway * Math.floor(j / 9);
      draw(x, 30 + j, 19, 1, ink);
      draw(x + 1, 30 + j, 16, 1, j > 21 ? cloth : shade);
      draw(x + 2, 30 + j, 2, 1, cloth);
    }
    if (female && style !== 2) {
      patch(draw, 4, 5, 12, 13, locks, 5);
      patch(draw, 3 + sway, 12, 9, style === 1 ? 14 : 23, locks);
      draw(5, 12, 8, 3, "#df4651");
    }
    if (/pack/.test(slots.accessory?.key)) patch(draw, 3, 30, 13, 18, boots);
    for (const s of [-1, 1]) {
      const x = s < 0 ? 8 : 31;
      const y = 32 - (s > 0 && frame === 6 ? 7 : s * sway);
      patch(draw, x, y, 9, 13, wool);
      draw(x + 1, y + 10, 7, 2, gold);
      patch(draw, x + 1, y + 12, 7, 6, skin, 2);
    }
    patch(draw, 14, 29, 20, 21, wool, 4);
    for (let j = 0; j < (female || cut === 2 ? 11 : 7); j++) {
      const width = 18 + 2 * Math.floor(j / 3);
      const x = 24 - width / 2;
      draw(x, 43 + j, width, 1, ink);
      for (let i = 1; i < width - 1; i++) draw(x + i, 43 + j, 1, 1, wool[[0, 1, 2, 2, 1][i % 5]]);
      if (j === (female || cut === 2 ? 10 : 6)) draw(x, 43 + j, width, 1, gold);
    }
    for (let j = 0; j < 9; j++) {
      const x = 29 - j;
      draw(x, 33 + j, 4, 1, boots[0]);
      draw(x + 1, 33 + j, 2, 1, boots[2]);
    }
    draw(25, 37, 3, 2, gold);
    draw(16, 39, 4, 1, shade);
    draw(14, 41, 20, 4, ink);
    draw(15, 42, 18, 2, boots[2]);
    draw(22, 41, 6, 4, gold);
    draw(23, 42, 4, 2, boots[0]);
    patch(draw, 12, 28, 24, 7, ["#542439", "#9e343b", "#d6543b", "#ffc46c"]);
    if (/hood|traveler/.test(slots.outfit?.key)) patch(draw, 7, 2, 32, 29, wool, 9);
    face(draw, look, locks, frame === 7, sway);
    H.dress(draw, slots, frame === 6, frame === 7);
  };
})(window.AgentpiaViewer.hd2d);
