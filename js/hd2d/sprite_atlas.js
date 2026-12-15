"use strict";

(function (V) {
  const H = V.hd2d;
  const T = H.THREE;
  const FRAMES = 8;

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
    const [, cloth, shade] = roles[job];
    const hairIndex = Math.floor(H.hash([a.id, "hair"]) * roles.length);
    const [, , , hair, light] = roles[hairIndex];
    const seed = [a.id, skill, a.personality_quantitative?.curiosity];
    const female = a.gender === "Female";
    const style = Math.floor(H.hash(seed) * 4);
    const beard = job === 2 || (a.birth_year > 0 && a.birth_year <= (V.currentYW()[0] - 45));
    const cut = Math.floor(H.hash([a.id, a.personality_quantitative?.confidence, "cut"]) * 4);
    return { female, style, beard, cut, job, cloth, shade, hair, light };
  }

  H.sprite = (a, slots, ghost) => {
    const { id } = a;
    const look = design(a);
    const sheet = document.createElement("canvas");
    sheet.width = 48 * FRAMES;
    sheet.height = 64;
    const ctx = sheet.getContext("2d");
    for (let i = 0; i < FRAMES; i++) H.drawResident(ctx, i, look, slots);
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
