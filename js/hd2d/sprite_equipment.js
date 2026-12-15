"use strict";

(function (V) {
  const H = V.hd2d;
  const SLOTS = ["outfit", "head", "main_hand", "off_hand", "accessory"];
  const INK = "#322536";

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
    draw(4, 12, 8, 7, base);
    draw(4, 13, 2, 6, trim);
    draw(6, 16, 6, 1, trim);
    draw(9, 16, 1, 1, shine);
    if (/ragged/.test(key)) {
      draw(4, 19, 2, 1, trim);
      draw(8, 19, 3, 1, base);
      draw(9, 14, 2, 1, trim);
    } else if (/armor|plate|jerkin/.test(key)) {
      draw(3, 12, 3, 2, trim);
      draw(10, 12, 3, 2, trim);
      draw(7, 13, 4, 1, shine);
      draw(6, 15, 5, 1, INK);
    } else if (/cloak|coat/.test(key)) {
      draw(3, 12, 3, 9, base);
      draw(5, 12, 1, 9, trim);
      draw(4, 12, 8, 2, trim);
    } else if (/workwear|apron/.test(key)) {
      draw(7, 13, 4, 6, trim);
      draw(8, 15, 2, 1, shine);
    } else if (/tunic/.test(key)) {
      draw(5, 18, 7, 1, trim);
      draw(8, 12, 1, 3, shine);
    }
  }

  function head(draw, { key, base, trim, shine }) {
    draw(3, 2, 10, 4, INK);
    draw(4, 2, 8, 3, base);
    draw(5, 1, 6, 1, base);
    draw(3, 5, 10, 1, trim);
    if (/helm/.test(key)) {
      draw(3, 6, 2, 3, base);
      draw(8, 1, 1, 5, shine);
    } else if (/cap/.test(key)) draw(6, 0, 2, 2, trim);
    else draw(1, 5, 14, 1, trim);
  }

  function main(draw, { key, base, trim, shine }, swing) {
    const y = swing ? 5 : 9;
    draw(13, y, 1, 11, trim);
    if (/pickaxe/.test(key)) {
      draw(11, y, 5, 1, base);
      draw(11, y + 1, 1, 1, base);
      draw(15, y + 1, 1, 1, base);
    } else if (/axe/.test(key)) {
      draw(12, y, 4, 2, base);
      draw(14, y + 2, 2, 2, base);
      draw(15, y, 1, 4, shine);
    } else if (/hammer/.test(key)) draw(11, y, 5, 3, base);
    else if (/hoe/.test(key)) {
      draw(13, y, 3, 1, base);
      draw(15, y, 1, 3, base);
    } else if (/sword/.test(key)) {
      draw(13, y - 1, 2, 8, base);
      draw(14, y - 2, 1, 8, shine);
      draw(12, y + 6, 4, 1, trim);
    } else if (/spear|shovel/.test(key)) {
      draw(12, y - 2, 3, 4, base);
      if (/spear/.test(key)) draw(13, y - 4, 1, 3, shine);
    }
    draw(12, swing ? 12 : 16, 2, 2, "#f0ab76");
  }

  function off(draw, { key, base, trim, shine }) {
    if (/lantern/.test(key)) {
      draw(1, 16, 3, 6, trim);
      draw(0, 17, 5, 4, base);
      draw(1, 18, 3, 2, shine);
    } else if (/shield/.test(key)) {
      draw(0, 13, 6, 6, trim);
      draw(1, 14, 4, 6, base);
      draw(2, 15, 2, 2, shine);
    } else if (/basket/.test(key)) {
      draw(0, 16, 6, 4, base);
      draw(0, 16, 6, 1, trim);
      draw(1, 18, 4, 1, trim);
    }
  }

  H.dress = (pixel, slots, swing) => {
    // Snap both edges of each equipment patch to the new portrait grid.
    const column = x => Math.round(x * 1.5);
    const row = y => Math.round(y * 4 / 3);
    const draw = (x, y, w, h, color) => pixel(column(x), row(y),
      column(x + w) - column(x), row(y + h) - row(y), color);
    if (slots.outfit) outfit(draw, slots.outfit);
    if (slots.head) head(draw, slots.head);
    if (slots.main_hand) {
      if (/lantern|shield/.test(slots.main_hand.key)) {
        off((x, ...args) => draw(x + 10, ...args), slots.main_hand);
      } else main(draw, slots.main_hand, swing);
    }
    if (slots.off_hand) off(draw, slots.off_hand);
    const item = slots.accessory;
    if (!item) return;
    draw(4, 11, 8, 2, item.base);
    draw(9, 12, 2, 1, item.shine);
    if (/cape/.test(item.key)) draw(3, 13, 2, 7, item.trim);
    else if (/scarf/.test(item.key)) draw(5, 13, 2, 3, item.trim);
  };
})(window.AgentpiaViewer);
