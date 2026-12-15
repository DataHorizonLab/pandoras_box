"use strict";

(function (V) {
  const H = V.hd2d;
  const T = H.THREE;
  const FRAMES = 8;
  const INK = "#271e2e";

  const roles = [
    [/herb|cook|farm/, "#7fa963", "#386553", "#904737", "#da8853"],
    [/forest|survey|hunt|logging|forag/, "#488054", "#22483e", "#774336", "#b57443"],
    [/smith|carpent|mason|craft/, "#ad6940", "#643826", "#413041", "#965140"],
    [/mediat|logistic|trad|diploma/, "#378989", "#353563", "#493347", "#a46258"],
    [/scholar|medic|heal|research/, "#ffe4b6", "#a33745", "#603843", "#c67b45"],
    [/.*/, "#6785ad", "#384571", "#664053", "#bc7751"],
  ];

  function design(a) {
    const skill = Object.entries(a.skills || {}).sort((u, v) => v[1] - u[1])[0]?.[0] || "";
    const role = String(a.position_name || "").toLowerCase();
    const primary = roles.findIndex(([pattern]) => pattern.test(skill));
    const job = primary === roles.length - 1
      ? roles.findIndex(([pattern]) => pattern.test(role))
      : primary;
    const [, cloth, shade, hair, light] = roles[job];
    const seed = [a.id, skill, a.personality_quantitative?.curiosity];
    const female = a.gender === "Female";
    const style = Math.floor(H.hash(seed) * 4);
    const beard = job === 2 || (a.birth_year > 0 && a.birth_year <= (V.currentYW()[0] - 45));
    const cut = Math.floor(H.hash([a.id, a.personality_quantitative?.confidence, "cut"]) * 4);
    return { female, style, beard, cut, job, cloth, shade, hair, light };
  }

  function locks(draw, x, y, w, h, { hair, light }) {
    draw(x, y, w, h, INK);
    draw(x + 1, y + 1, w - 2, h - 2, hair);
    draw(x + 1, y + 1, w - 3, 1, light);
  }

  function portrait(draw, look, blink) {
    const { female, style, hair, light, beard, shade } = look;
    locks(draw, 5, 5, 14, 10, look);
    locks(draw, 7, 3, 10, 6, look);
    draw(8, 9, 11, 7, INK);
    draw(9, 9, 9, 6, "#e79272");
    draw(10, 10, 8, 4, "#ffd6a4");
    draw(11, 14, 6, 1, "#ffc089");
    draw(7, 11, 2, 3, "#efaa79");
    for (const x of [11, 16]) {
      draw(x, 11, 2, blink ? 1 : 3, female ? "#553148" : INK);
      if (!blink) draw(x, 11, 1, 1, "#fff6dd");
      draw(x - 1, 13, 1, 1, female ? "#f28583" : "#ed996b");
    }
    draw(13, 14, 2, 1, "#a65553");
    draw(7, 6, 11, 3, hair);
    draw(8, 6, 5, 1, light);
    draw(8, 8, 2, 4, hair);
    draw(13, 8, 2, 2, hair);
    if (female) {
      if (style === 2) {
        locks(draw, 4, 8, 5, 9, look);
        draw(6, 9, 4, 1, "#ffde74");
        draw(7, 8, 2, 3, "#fff1a7");
      } else if (style === 3) {
        for (let i = 0; i < 5; i++) draw(6 + i * 2, 5 - i % 2, 2, 2, light);
      } else draw(6, 9, 2, 6, hair);
    } else if (style === 0) {
      for (const x of [5, 9, 13]) locks(draw, x, 1 + x % 3, 4, 5, look);
    } else if (style === 1) {
      for (let i = 0; i < 4; i++) draw(9 + i, 9 - i, 4, 1, light);
    } else if (style === 2) {
      draw(5, 7, 14, 2, shade);
      draw(4, 8, 3, 3, shade);
      draw(13, 7, 2, 2, "#ffda81");
    } else if (beard) {
      draw(10, 14, 2, 1, hair);
      draw(11, 15, 6, 1, hair);
    }
  }

  function paint(ctx, frame, look, slots) {
    const { female, style, job, cut, cloth, shade } = look;
    const bob = frame % 2;
    const stride = [0, 0, -1, 0, 1, 0, 0, 0][frame];
    function draw(x, y, w, h, fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(frame * 24 + x, y + bob, w, h);
    }
    if (female && style === 0) {
      locks(draw, 4, 7, 14, 15, look);
      locks(draw, 2 + bob, 15, 5, 9, look);
    }
    if (female && style === 1) {
      locks(draw, 2, 2, 8, 7, look);
      locks(draw, 1 + bob, 6, 5, 10, look);
      draw(7, 3, 2, 4, "#db4956");
    }
    if (female && style === 3) locks(draw, 7, 0, 9, 6, look);
    for (const side of [-1, 1]) {
      const foot = 10 + side * (3 + stride);
      const sole = 31 - bob - Math.max(0, side * stride);
      draw(foot, 23, 4, sole - 22, INK);
      draw(foot + 1, 24, 2, 4, shade);
      draw(foot, sole - 3, 4, 1, "#d19456");
      draw(foot, sole - 1, 5, 2, INK);
      draw(foot + 1, sole - 2, 3, 2, "#844532");
      const x = 10 + side * 6;
      const y = side > 0 && frame === 6 ? 14 : 17 - side * stride;
      draw(x, y, 5, 8, INK);
      draw(x + 1, y + 1, 3, 5, shade);
      draw(x + 1, y + 1, 2, 3, cloth);
      draw(x + 1, y + 5, 3, 1, "#ffdb91");
      draw(x + 1, y + 6, 3, 2, "#eda374");
    }
    draw(7, 15, 11, 11, INK);
    draw(8, 16, 9, 9, shade);
    draw(10, 17, 7, 7, cloth);
    if (female || cut === 2) {
      const hem = female && cut === 1 ? 2 : 1;
      draw(7 - hem, 23, 11 + hem * 2, 4, INK);
      draw(8 - hem, 23, 9 + hem * 2, 3, shade);
      draw(10, 23, 7, 3, cloth);
    }
    if (job === 0 || job === 2 || (female && cut === 2)) {
      draw(10, 17, 6, 9, job === 2 ? "#73392b" : "#efe2b1");
      draw(11, 23, 4, 2, "#bd8753");
    } else if (job === 3 || cut === 3) {
      draw(5, 16, 14, 3, shade);
      draw(5, 18, 4, 8, shade);
      draw(7, 18, 1, 7, cloth);
    } else if (!female) draw(12, 17, cut === 0 ? 3 : 1, 8, cut === 0 ? "#ffdfa0" : shade);
    draw(8, 21, 9, 2, "#53313a");
    draw(12, 21, 3, 2, "#f3bc5d");
    draw(9, 16, 8, 1, "#ffedba");
    draw(11, 17, 4, 1, "#ffcf7a");
    portrait(draw, look, frame === 7);
    H.dress(draw, slots, frame === 6);
  }

  H.sprite = (a, slots, ghost) => {
    const { id } = a;
    const look = design(a);
    const sheet = document.createElement("canvas");
    sheet.width = 24 * FRAMES;
    sheet.height = 32;
    const ctx = sheet.getContext("2d");
    for (let i = 0; i < FRAMES; i++) paint(ctx, i, look, slots);
    const map = new T.CanvasTexture(sheet);
    map.colorSpace = T.SRGBColorSpace;
    map.magFilter = map.minFilter = T.NearestFilter;
    map.generateMipmaps = false;
    const geometry = new T.PlaneGeometry(13.5, 18.5).translate(0, 9.25, 0);
    const material = new T.MeshBasicMaterial({
      map, alphaTest: .5, transparent: ghost, opacity: ghost ? .55 : 1, depthWrite: !ghost,
    });
    const mesh = new T.Mesh(geometry, material);
    mesh.customDepthMaterial = new T.MeshDepthMaterial({
      map, alphaTest: .5, depthPacking: T.RGBADepthPacking, side: T.DoubleSide,
    });
    material.shadowSide = T.DoubleSide;
    mesh.castShadow = !ghost;
    mesh.userData.pickTarget = { id, kind: "agent", ghost };
    H.animateSprite(mesh, 0, "idle", false);
    return mesh;
  };

  H.animateSprite = (mesh, time, motion, left) => {
    const ghost = mesh.userData.pickTarget.ghost;
    const walk = motion === "walk";
    const work = motion === "work";
    const frame = ghost ? 0 : walk ? 2 + Math.floor(time * 8) % 4 :
      work ? 6 + Math.floor(time * 3) % 2 : Math.floor(time * 1.6) % 2;
    if (mesh.userData.frame === frame && mesh.userData.left === left) return false;
    Object.assign(mesh.userData, { frame, left });
    const uv = mesh.geometry.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setX(i, (frame + ((i % 2) ^ Number(left))) / FRAMES);
    uv.needsUpdate = true;
    return true;
  };
})(window.AgentpiaViewer);
