"use strict";

(function (V) {
  const H = V.hd2d;
  const SLOTS = ["outfit", "head", "main_hand", "off_hand", "accessory"];
  const INK = "#1b1622";

  H.appearance = (p, ctx) => {
    const daily = V.worldResidentCard.resolveDayDetail(p.a.name, ctx);
    const snap = ctx.spSnap?.agents?.[p.a.id];
    const equipment = daily?.equipment ?? snap?.equipment;
    const action = daily?.action_state ?? snap?.action_state;
    const slots = {};
    for (const slot of SLOTS) {
      const item = equipment?.[slot];
      if (typeof item?.visual_key !== "string" || !item.visual_key) continue;
      const colors = Array.isArray(item.color_palette) ? item.color_palette.slice(0, 3) : [];
      const [base, trim, shine] = colors.map(c =>
        typeof c === "string" && /^#[a-f0-9]{6}$/i.test(c) ? c : null);
      slots[slot] = { key: item.visual_key.toLowerCase(), base: base || "#90969b",
        trim: trim || "#654539", shine: shine || "#ffe3a8" };
    }
    return { slots, action };
  };

  function outfit(draw, { key, base, trim, shine }) {
    const armor = /armor|plate|jerkin/.test(key);
    const mantle = /winter|fur|mantle/.test(key);
    const cloak = mantle || /cloak|coat|hood|cape/.test(key);
    draw(15, 33, 18, 8, trim);
    draw(17, 33, 13, 7, base);
    for (let i = 0; i < 3; i++) {
      draw(24, 34 + i * 2, 2, 1, shine);
      if (armor) draw(17, 35 + i * 2, 13, 1, trim);
    }
    if (/apron|workwear/.test(key)) {
      draw(18, 36, 12, 14, trim);
      draw(20, 44, 7, 5, base);
      draw(20, 44, 7, 1, shine);
    }
    if (/ragged/.test(key)) for (let i = 0; i < 4; i++) draw(15 + i * 4, 45, 3, 3 + i % 3, base);
    for (const s of [-1, 1]) {
      const x = s < 0 ? 9 : 29;
      if (armor || cloak) {
        draw(x, 31, 10, 6, INK);
        draw(x + 1, 31, 8, 5, trim);
        draw(x + 2, 31, 7, 3, base);
        draw(x + 2, 31, 5, 1, shine);
      }
      if (cloak) {
        for (let j = 0; j < 19; j++) {
          const a = (s < 0 ? 13 : 30) + s * Math.floor(j / 5);
          draw(a, j + 34, 5, 1, trim);
          draw(a + 1, j + 34, 3, 1, base);
          draw(a + 1, j + 34, 1, 1, shine);
        }
      }
      if (mantle) {
        for (let j = 0; j < 7; j++) {
          const a = 22 + s * (4 + j * 2);
          const y = 29 + j % 3;
          draw(a, y, 4, 6, "#ac8871");
          draw(a, y, 4, 4, "#fff0c8");
          draw(a, y, 2, 2, "#fffcec");
        }
      }
    }
  }

  function head(draw, { key, base, trim, shine }) {
    if (/bandana/.test(key)) {
      draw(9, 10, 28, 5, trim);
      draw(10, 10, 26, 3, base);
      draw(13, 10, 10, 1, shine);
      draw(6, 13, 5, 7, base);
      return;
    }
    const straw = /straw/.test(key);
    for (let j = 0; j < 12; j++) {
      const x = Math.floor(14 * Math.sqrt(1 - ((j - 11) / 12) ** 2));
      draw(22 - x, j + 2, x * 2 + 2, 1, INK);
      draw(23 - x, j + 2, x * 2, 1, trim);
      draw(23 - x, j + 2, Math.floor(x * 1.6), 1, base);
      draw(24 - x, j + 2, j < 5 ? 4 : 2, 1, shine);
      if (straw && j % 3 === 0) draw(24 - x, j + 2, x * 2 - 2, 1, trim);
    }
    const edge = straw ? 3 : 8;
    draw(edge, 12, 46 - edge * 2, 4, INK);
    draw(edge + 1, 12, 44 - edge * 2, 3, trim);
    if (straw) {
      draw(4, 13, 38, 2, base);
      for (let x = 6; x < 42; x += 3) draw(x, 13, 1, 1, shine);
    } else if (/helm/.test(key)) {
      draw(23, 2, 4, 14, trim);
      draw(24, 2, 2, 13, shine);
      for (const x of [10, 34]) {
        draw(x, 13, 4, 11, trim);
        draw(x + 1, 14, 2, 8, base);
        draw(x + 1, 14, 2, 2, shine);
      }
    } else if (/cap/.test(key)) draw(19, 0, 6, 4, trim);
  }

  function tool(draw, { key, base, trim, shine }, up, down) {
    const y = up ? 12 : down ? 34 : 23;
    const x = up ? 32 : down ? 40 : 38;
    const hand = up ? 36 : down ? 47 : 45;
    for (let j = y; j <= hand + 4; j++) {
      const a = x + Math.round((36 - x) * (j - y) / (hand - y));
      draw(a - 2, j, 4, 1, INK);
      draw(a - 1, j, 2, 1, trim);
      draw(a - 1, j, 1, 1, "#da9653");
    }
    if (/pick/.test(key)) {
      for (let i = -7; i <= 7; i++) {
        const b = y + Math.floor(i * i / 12);
        const a = Math.min(x, 40) + i;
        draw(a, b, 1, 4, INK);
        draw(a, b, 1, 3, base);
        draw(a, b, 1, 1, shine);
      }
    } else if (/axe/.test(key)) {
      for (let j = 0; j < 9; j++) {
        const w = Math.min(47 - x, 5 + Math.abs(j - 4));
        draw(x - 3, y + j, w + 4, 1, INK);
        if (j === 0 || j === 8) continue;
        draw(x - 2, y + j, w + 2, 1, base);
        draw(x + w - 2, y + j, 2, 1, shine);
      }
    } else if (/sword|spear|shovel/.test(key)) {
      const h = /sword/.test(key) ? 16 : 8;
      draw(x - 2, y - 6, 5, h, base);
      draw(x - 1, y - 8, 2, h, shine);
      draw(x - 4, y + h - 6, 9, 2, trim);
    } else {
      draw(x - 5, y, 11, 6, base);
      draw(x - 5, y, 11, 1, shine);
      if (/hoe/.test(key)) draw(x + 3, y + 5, 2, 4, base);
    }
    draw(34, hand - 2, 5, 4, "#ec9866");
    draw(34, hand - 2, 4, 1, "#ffda92");
  }

  function carried(draw, { key, base, trim, shine }, x) {
    if (/lantern/.test(key)) {
      draw(x + 3, 45, 6, 5, trim);
      draw(x, 48, 12, 11, INK);
      draw(x + 1, 49, 10, 9, base);
      draw(x + 2, 50, 8, 7, "#ff842c");
      draw(x + 3, 51, 6, 5, shine);
      draw(x + 5, 51, 2, 4, "#fffde0");
      draw(x + 2, 57, 8, 1, trim);
    } else {
      const shield = /shield/.test(key);
      for (let j = 0; j < 15; j++) {
        const a = shield ? Math.max(0, j - 9) : 0;
        draw(x + a, 38 + j, 12 - a * 2, 1, trim);
        if (a < 4 && j > 1) draw(x + a + 2, 38 + j, 8 - a * 2, 1, base);
      }
      draw(x + 5, 42, 2, 6, shine);
      draw(x + 2, 44, 8, 2, shine);
    }
  }

  H.dress = (draw, slots, up, down = false) => {
    if (slots.outfit) outfit(draw, slots.outfit);
    if (slots.head) head(draw, slots.head);
    if (slots.main_hand) {
      if (/lantern|shield|basket/.test(slots.main_hand.key)) carried(draw, slots.main_hand, 36);
      else tool(draw, slots.main_hand, up, down);
    }
    if (slots.off_hand) carried(draw, slots.off_hand, 2);
    const item = slots.accessory;
    if (!item) return;
    if (/cape/.test(item.key)) outfit(draw, item);
    if (/pack/.test(item.key)) {
      draw(4, 34, 8, 10, item.base);
      draw(4, 37, 8, 2, item.trim);
      draw(7, 37, 2, 3, item.shine);
    } else {
      draw(15, 31, 18, 4, item.trim);
      draw(16, 31, 16, 2, item.base);
      draw(26, 32, 3, 3, item.shine);
      if (/scarf/.test(item.key)) draw(16, 33, 4, 7, item.base);
    }
  };
})(window.AgentpiaViewer);
