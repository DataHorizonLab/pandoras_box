"use strict";

(function (V) {
  const H = V.hd2d;
  const T = H.THREE;
  const FRAMES = 8;
  const INK = "#271e2e";

  function paint(ctx, frame, color, slots) {
    const bob = [0, 1, 0, 1, 0, 1, 0, 1][frame];
    const stride = [0, 0, -1, 0, 1, 0, 0, 0][frame];
    function draw(x, y, w, h, fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(frame * 16 + x, y + bob, w, h);
    }
    for (const side of [-1, 1]) {
      const foot = 7 + side * (2 + stride);
      draw(foot, 18, 2, 5 - bob, INK);
      draw(foot, 22 - bob - Math.max(side * stride, 0), 3, 1, "#694336");
    }
    draw(4, 11, 8, 9, INK);
    draw(5, 12, 6, 6, color);
    draw(3, 13, 2, 5, INK);
    draw(3, 16, 2, 2, "#e69d6c");
    draw(11, frame === 6 ? 12 : 15, 2, 2, "#ffbc83");
    draw(3, 4, 10, 6, INK);
    draw(4, 3, 8, 8, INK);
    draw(5, 2, 6, 1, INK);
    draw(4, 4, 8, 4, "#654041");
    draw(5, 3, 4, 1, "#995841");
    draw(5, 7, 7, 4, "#ffcb91");
    draw(6, 11, 5, 1, "#da8868");
    draw(4, 8, 2, 2, "#ed9963");
    draw(6, 6, 2, 2, "#654041");
    draw(8, 7, 1, 2, INK);
    draw(11, 7, 1, 2, INK);
    draw(6, 9, 2, 1, "#fa9272");
    H.dress(draw, slots, frame === 6);
  }

  H.sprite = (id, slots, ghost) => {
    const sheet = document.createElement("canvas");
    sheet.width = 16 * FRAMES;
    sheet.height = 24;
    const ctx = sheet.getContext("2d");
    for (let i = 0; i < FRAMES; i++) paint(ctx, i, V.worldHistory.worldColor(id), slots);
    const map = new T.CanvasTexture(sheet);
    map.colorSpace = T.SRGBColorSpace;
    map.magFilter = map.minFilter = T.NearestFilter;
    map.generateMipmaps = false;
    const geometry = new T.PlaneGeometry(20, 30).translate(0, 15, 0);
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
