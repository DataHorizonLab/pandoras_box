"use strict";

(function (H) {
  const T = H.THREE;
  const atlas = new Map();
  const palettes = {
    subalpine_pine: "132737 204451 337069 65998a b3d6d9 fffdf3",
    pine: "102432 153e3a 28644c 508555 9fb757 e5d883",
    temperate_oak_pine: "192636 1b4539 377042 679837 aacd49 f6dc72",
    rainforest_canopy: "092431 074137 08724b 31a453 85d841 e7fc98",
    dry_juniper: "282433 474736 69704d 97a373 c1c795 f6d890",
  };

  function paint(name) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = name === "bark" ? 64 : 128;
    const pen = canvas.getContext("2d");
    let seed = 723;
    const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    function dot(x, y, w, h, color) {
      pen.fillStyle = "#" + color;
      pen.fillRect(Math.round(x), Math.round(y), w, h);
    }
    function stem(x, y, dx, dy, width) {
      for (let i = 0; i <= 50; i++) {
        const u = i / 50;
        const a = x + u * dx + Math.sin(u * 6) * 2;
        dot(a, y + u * dy, width, 3, "382632");
        dot(a + 1, y + u * dy, width - 2, 2, "925937");
      }
    }
    if (name === "bark") {
      dot(0, 0, 64, 64, "996343");
      for (let i = 0; i < 230; i++) {
        const x = rand() * 64;
        const y = rand() * 64;
        const h = 4 + i % 18;
        for (const v of [y, y - 64]) {
          dot(x, v, 1 + i % 3, h, ["58343a", "794434", "ba8050"][i % 3]);
          if (i % 17 === 0) {
            dot(x - 2, v, 5, 7, "cd9254");
            dot(x - 1, v + 1, 3, 5, "482837");
          }
        }
      }
    } else if (name === "grass") {
      for (let i = -10; i <= 10; i++) {
        const height = 35 + rand() * 66;
        for (let j = 0; j < height; j++) {
          const t = j / height;
          const x = 62 + i * (1.6 + 4 * t * t);
          const w = Math.ceil(6 - 5 * t);
          dot(x, 127 - j, w, 1, t < .3 ? "536558" : "cadb90");
          dot(x, 127 - j, 1, 1, "fff6aa");
          if (i % 4 === 0 && j % 9 === 0) {
            for (let k = 0; k < 6; k++) dot(x - 7 + k, 123 - j + k, 18 - k * 2, 2, "9dc892");
          }
          if (i === 0 && j + 1 >= height) dot(x - 2, 110 - j, 7, 18, "edbe75");
          if (Math.abs(i) === 7 && j + 1 >= height) {
            dot(x - 6, 122 - j, 15, 6, "fff5de");
            dot(x - 2, 118 - j, 7, 14, "fff5de");
            dot(x, 122 - j, 4, 5, "ffad33");
          }
        }
      }
    } else if (name === "desert_palm") {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          for (let j = 0; j <= 60; j++) {
            const u = j / 60;
            const x = 63 + s * u * (35 + i * 5);
            const y = 57 - (48 - i * 5) * Math.sin(u * 2.2) + i * 10 * u * u;
            if (j % 4) dot(x, y, 2, 4 + Math.floor(rand() * 14), i % 2 ? "286345" : "499747");
            dot(x, y, 2, 3, "183d36");
            dot(x, y, 2, 1, "dae462");
          }
        }
        for (let i = 0; i < 20; i++) dot(62 + s * rand() * 10, 60 + rand() * 13, 4, 5, i % 2 ? "a34421" : "ffae37");
      }
    } else {
      const colors = palettes[name].split(" ");
      const pine = name === "pine" || name === "subalpine_pine";
      const jungle = name === "rainforest_canopy";
      const dry = name === "dry_juniper";
      function bough(cx, cy, r) {
        for (let y = r; y >= -r; y -= 2) {
          const span = Math.sqrt(r * r - y * y) * (.8 + rand() * .33);
          for (let x = -span; x <= span; x += 3) {
            if (rand() < .14) continue;
            const tone = Math.floor(2.4 - (y + x * .48) / r * 1.8 + rand() * 1.3);
            const a = cx + x + rand() * 3;
            const b = cy + y * (pine ? .52 : .78) + rand() * 5;
            dot(a, b, 5, pine ? 7 : 5, colors[0]);
            dot(a, b, 4, pine ? 5 : 4, colors[Math.max(1, Math.min(5, tone))]);
            if (tone >= 4) dot(a, b - 1, 3, 1, colors[5]);
          }
        }
      }
      if (pine) {
        stem(61, 99, 0, -91, 5);
        for (let i = 4; i >= 0; i--) {
          for (const side of [-1, 1]) {
            const reach = 9 + i * 9 + rand() * 6;
            const y = 7 + i * 21;
            for (let j = 5; j >= 0; j--) {
              const drop = j * 4 - Math.max(0, j - 4) * 5;
              const x = 61 + side * j * reach / 5;
              bough(x, y + drop + rand() * 3, 5 + i + (5 - j));
              if (name === "subalpine_pine") {
                for (let k = -5; k <= 5; k++) {
                  const ledge = y + drop - 2 + Math.round(k * side * .3);
                  dot(x + k, ledge, 2, 3 + Math.floor(rand() * 3), "9ec6d7");
                  dot(x + k, ledge, 2, 2, "f4fcff");
                }
              }
            }
          }
        }
      } else {
        if (jungle) {
          for (let i = 0; i < 16; i++) {
            const x = rand() * 104 + 12;
            const end = 78 + rand() * 48;
            for (let y = 46; y < end; y++) dot(x + Math.sin(y * .2), y, y % 8 ? 2 : 5, 2, "22643b");
          }
        }
        const branches = dry ? 7 : 14;
        for (let i = 0; i < branches; i++) {
          const a = i * 2.4;
          const x = Math.sin(a) * (dry ? 47 : 39);
          const y = 47 + Math.cos(a) * (jungle ? 20 : 31);
          stem(61, dry ? 104 : 80, x, y - (dry ? 104 : 80), dry ? 6 : 4);
        }
        for (let i = 0; i < branches; i++) {
          const a = i * 2.4;
          bough(61 + Math.sin(a) * (dry ? 47 : 39), 47 + Math.cos(a) * (jungle ? 20 : 31), dry ? 9 + i % 5 : 12 + i % 9);
        }
        if (!dry) {
          for (let i = 0; i < 14; i++) bough(32 + rand() * 57, 26 + rand() * 49, 15 + i % 7);
        }
      }
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.magFilter = map.minFilter = T.NearestFilter;
    map.generateMipmaps = false;
    return map;
  }

  H.foliageMap = name => {
    if (!atlas.has(name)) atlas.set(name, paint(name));
    return atlas.get(name);
  };
})(window.AgentpiaViewer.hd2d);
