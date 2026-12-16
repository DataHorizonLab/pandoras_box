"use strict";

(function (V) {
  const H = V.hd2d;
  const T = H.THREE;
  const FRAMES = 8;

  const roles = [
    [/herb|cook|farm/, "#7fa963", "#386553", "#904737", "#da8853", "leaf_pin"],
    [/forest|survey|hunt|logging|forag/, "#488054", "#22483e", "#774336", "#b57443", "bandana"],
    [/smith|carpent|mason|craft|min/, "#ad6940", "#643826", "#413041", "#965140", "headband"],
    [/mediat|logistic|trad|diploma/, "#378989", "#353563", "#493347", "#a46258", "clasp"],
    [/scholar|medic|heal|research/, "#ffe4b6", "#a33745", "#603843", "#c67b45", "glasses"],
    [/story|art|music|write/, "#8c5c9c", "#4b2e5e", "#5d3b4c", "#c97e60", "feather"],
    [/.*/, "#6785ad", "#384571", "#664053", "#bc7751", "none"],
  ];

  const hairPalettes = [
    ["#2f2438", "#65537a"], ["#4e2f2b", "#9b5c48"], ["#7b4628", "#cf8c4e"],
    ["#9c7138", "#e5be6a"], ["#6a2c38", "#b95c5a"], ["#334a54", "#6e95a1"],
    ["#3e3a38", "#7d7772"], ["#593748", "#a86c7d"],
  ];

  function resolveEmotion(a, spAgent) {
    const hs = spAgent?.human_state || a.human_state;
    const heart = hs?.heart || {};
    const mind = hs?.mind || {};
    const body = hs?.body || {};
    const grief = Number(spAgent?.emotional_memory?.grief ?? hs?.emotional_memory?.grief ?? 0);
    if (grief >= 0.45) return "grieving";
    if ((body.physical_fatigue ?? 0) >= 0.65 || (mind.mental_fatigue ?? 0) >= 0.68) return "tired";
    if ((heart.anxiety ?? 0) >= 0.62 || (heart.disorientation ?? 0) >= 0.72) return "worried";
    if ((heart.irritability ?? 0) >= 0.58) return "angry";
    if ((heart.hope ?? 0) >= 0.66 || (heart.belonging ?? 0) >= 0.62) return "happy";
    if ((mind.composure ?? 0) >= 0.68 && (mind.curiosity ?? 0) >= 0.6) return "focused";
    const pq = a.personality_quantitative || {};
    if ((pq.empathy ?? 50) >= 78) return "happy";
    if ((pq.thinking ?? 50) >= 74) return "focused";
    return "neutral";
  }

  function resolveTone(a, spAgent) {
    const hs = spAgent?.human_state || a.human_state;
    const body = hs?.body || {};
    if (spAgent?.illness || (body.recovery ?? 1) < 0.3) return "sick";
    if ((body.cold_strain ?? 0) >= 0.45) return "cold";
    if ((body.heat_strain ?? 0) >= 0.42) return "flushed";
    if ((body.hydration ?? 1) < 0.45 || (body.physical_fatigue ?? 0) >= 0.65) return "pale";
    return "normal";
  }

  H.spriteIdentity = (a, spAgent) => {
    const worldId = V.state.bundle?.world_id || "w";
    const uid = a.id || (a.name ? "agent:" + a.name : "agent");
    const pq = a.personality_quantitative || a.personality_traits?.quantitative || {};
    const tq = a.talents_quantitative || a.talents?.quantitative || {};
    const rawSkills = a.skills || a.latest_state?.skills || {};
    const topEntry = Object.entries(rawSkills).sort((u, v) => v[1] - u[1])[0];
    const skill = String(topEntry?.[0] || "").toLowerCase();
    const role = String(a.position_name || a.position?.role || "").toLowerCase();
    const primary = roles.findIndex(([pattern]) => pattern.test(skill));
    const job = primary === roles.length - 1 ? roles.findIndex(([pattern]) => pattern.test(role)) : primary;
    const [, cloth, shade, , , roleBadge] = roles[job >= 0 ? job : roles.length - 1];
    const [hair, light] = hairPalettes[Math.floor(H.hash([worldId, uid, "hair"]) * hairPalettes.length)];
    const female = a.gender === "Female";
    const rawYear = V.currentYW()[0];
    const curYear = Number.isFinite(rawYear) ? rawYear : 0;
    const age = a.age || (Number.isFinite(a.birth_year) ? Math.max(16, curYear - a.birth_year) : 28);
    // Mind (心): eyes, iris, brows, resting mouth + live emotion bucket
    const cur = Number(pq.curiosity ?? 55);
    const emp = Number(pq.empathy ?? 55);
    const conf = Number(pq.confidence ?? 55);
    const intro = Number(pq.introversion ?? 50);
    const eye = cur >= 75 ? 0 : emp >= 75 ? 1 : Number(pq.thinking ?? 50) >= 72 ? 2 :
      Number(pq.patience ?? 55) >= 70 ? 3 : conf >= 70 ? 4 : Math.floor(H.hash([worldId, uid, "eye"]) * 6);
    const brow = conf >= 72 ? 1 : cur >= 75 ? 2 : Number(pq.thinking ?? 50) >= 72 ? 4 :
      emp >= 72 ? 0 : Math.floor(H.hash([worldId, uid, "brow"]) * 5);
    const mouth = emp >= 75 ? 0 : intro >= 65 ? 3 : conf >= 72 ? 2 : Math.floor(H.hash([worldId, uid, "mouth"]) * 5);
    const iris = Math.floor(H.hash([worldId, uid, "iris"]) * 6);
    // Skill (技): single visual motif tied to intellect / craft
    const intel = Number(tq.intelligence ?? 55);
    const badge = intel >= 74 && roleBadge !== "headband" ? "glasses" :
      Number(tq.creativity ?? 55) >= 76 && roleBadge === "none" ? "feather" : roleBadge;
    // Body (体): contour, skin tone, physique (height/shoulder), maturity/beard
    const health = Number(tq.health ?? 60);
    const contour = Math.floor(H.hash([worldId, uid, "contour"]) * 5);
    const biome = spAgent?.biome_id || a.biome_id || "";
    const skinBase = biome === "alpine_snow" ? [0, 1, 7] : biome === "scorched_oasis" ? [3, 4, 5, 6] :
      biome === "rainforest_basin" ? [2, 3, 4, 5] : biome === "arid_crags" ? [2, 3, 4] : [0, 1, 2, 3, 7];
    const skin = skinBase[Math.floor(H.hash([worldId, uid, "skin"]) * skinBase.length)];
    const heightOff = female ? (health >= 72 ? 0 : health <= 54 ? 2 : 1) : (health >= 76 ? -2 : health <= 56 ? 1 : -1);
    const shoulderW = female ? (health >= 74 ? 0 : -1) : (health >= 76 || job === 2 ? 2 : health >= 64 ? 1 : 0);
    const style = Math.floor(H.hash([worldId, uid, skill, "style"]) * (female ? 5 : 4));
    const beard = female ? 0 : age >= 44 ? 2 : (job === 2 || H.hash([worldId, uid, "beard"]) > 0.72) ? 1 : 0;
    const cut = Math.floor(H.hash([worldId, uid, conf, "cut"]) * 4);
    const emotion = resolveEmotion(a, spAgent);
    const tone = resolveTone(a, spAgent);
    return {
      female, style, beard, cut, job, cloth, shade, hair, light, age,
      eye, brow, mouth, iris, badge, contour, skin, heightOff, shoulderW, emotion, tone,
    };
  };

  H.spriteKey = (a, spAgent, slots, ghost) => {
    const uid = a.id || (a.name ? "agent:" + a.name : "agent");
    const emotion = resolveEmotion(a, spAgent);
    const tone = resolveTone(a, spAgent);
    return JSON.stringify([uid, ghost, emotion, tone, slots]);
  };

  H.sprite = (a, slots, ghost, spAgent) => {
    const { id } = a;
    const look = H.spriteIdentity(a, spAgent);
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
