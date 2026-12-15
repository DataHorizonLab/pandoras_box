"use strict";

(function (V) {
  const H = V.hd2d;
  const T = H.THREE;
  const ui = V.worldContext.worldUI;

  function route(parent, movement, place) {
    const vertices = [];
    const indices = [];
    const points = movement.path.map(([x, y]) => place({ x, y }));
    points.forEach((point, i) => {
      const next = points[i + 1] || point;
      const prev = points[i - 1] || point;
      const normal = new T.Vector3(prev.z - next.z, 0, next.x - prev.x).setLength(1.8);
      for (const sign of [-1, 1]) vertices.push(point.x + sign * normal.x, point.y + 3, point.z + sign * normal.z);
      const k = i * 2;
      if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    });
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    const material = new T.MeshBasicMaterial({
      color: V.worldHistory.worldColor(movement.agent_id), side: T.DoubleSide,
      transparent: true, opacity: .83, depthWrite: false,
    });
    parent.add(new T.Mesh(geometry, material));
  }

  function motion(p, action) {
    if (p.intradayState === "moving") return "walk";
    const kind = action?.kind ?? action;
    if (/^(walk|walking|moving)$/.test(kind)) return "walk";
    if (/^(work|build|craft|chop|mine|mining|dig|harvest|repair|farm|gather|smith|hammer|cut|clear)/.test(kind)) {
      return "work";
    }
    return "idle";
  }

  function doorstep(apron, index, count, bounds) {
    const { minX, maxX, minY, maxY } = bounds;
    const spacing = Math.min(21, (maxX - minX) / Math.max(1, count - 1));
    const span = spacing * (count - 1);
    const start = T.MathUtils.clamp(apron.x - span / 2, minX, maxX - span);
    const front = apron.y + apron.depth;
    const y = front < maxY ? Math.min(front + 14, maxY) : Math.max(minY, apron.y - apron.depth - 14);
    return { x: start + index * spacing, y };
  }

  H.residents = (parent, camera) => {
    const pins = new Map();
    const paths = new T.Group();
    const anchors = new Map();
    const ring = new T.Mesh(new T.RingGeometry(10, 12, 48), new T.MeshBasicMaterial({
      color: new T.Color(3, 1.65, .3), transparent: true, blending: T.AdditiveBlending,
      side: T.DoubleSide, depthWrite: false,
    }));
    ring.rotation.x = -Math.PI / 2;
    parent.add(paths, ring);
    let lastRoutes;
    let selectedPin;

    function refresh(ctx, place, roots, enabled) {
      const groups = new Map();
      const bounds = V.worldMapLayout.resolveBoundsBox(ctx.spSnap.coordinate_system.bounds);
      const live = new Set();
      anchors.clear();
      selectedPin = null;
      const selected = ui.selectionKind === "agent" ? V.state.selectedAgentName : null;
      for (const p of ctx.placements.values()) {
        const ghost = p.x === null;
        const pos = ghost ? p.last_confirmed : p;
        if (!H.positioned(pos) || !enabled(ghost ? "last_confirmed" : "confirmed")) continue;
        const apron = p.intradayState !== "moving" && roots.get(ghost ? pos.location_id : p.location?.id)?.userData.apron;
        const key = apron || [pos.x, pos.y].join(",");
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push({ p, pos, ghost, apron });
      }
      for (const members of groups.values()) {
        members.forEach(({ p, pos, ghost, apron }, i) => {
          const { slots, action } = H.appearance(p, ctx);
          const key = JSON.stringify([p.a.id, ghost, slots]);
          if (!pins.has(key)) {
            const mesh = H.sprite(p.a.id, slots, ghost);
            parent.add(mesh);
            pins.set(key, { mesh, head: new T.Vector3() });
          }
          live.add(key);
          const pin = pins.get(key);
          pin.origin = place(apron ? doorstep(apron, i, members.length, bounds) : pos);
          pin.offset = apron ? 0 : (i - (members.length - 1) / 2) * 21;
          pin.motion = motion(p, action);
          const facing = action?.facing ?? p.facing ?? ctx.spSnap?.agents?.[p.a.id]?.facing;
          pin.left = p.intradayState === "moving" ? Boolean(p.facingLeft) :
            Boolean(p.facingLeft || ["west", "left"].includes(facing));
          if (!ghost) anchors.set(p.a.name, pin.head);
          if (selected === p.a.name) selectedPin = pin;
        });
      }
      for (const [key, pin] of pins) {
        if (live.has(key)) continue;
        H.clear(pin.mesh);
        pin.mesh.removeFromParent();
        pins.delete(key);
      }
      const routes = enabled("routes") ? (ctx.dayMovements || []).filter(m =>
        H.path(m.path) && ["completed", "started"].includes(m.status) &&
        (ctx.placements.get(m.agent_id)?.a.name === selected ||
          (ctx.minute >= m.start_minute && ctx.minute <= m.end_minute))) : [];
      const signature = JSON.stringify(routes);
      if (signature !== lastRoutes) {
        H.clear(paths);
        for (const m of routes) route(paths, m, place);
        lastRoutes = signature;
      }
      refresh.tick(0);
    }

    refresh.tick = time => {
      let changed = false;
      const right = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      for (const pin of pins.values()) {
        const { mesh, head, origin, offset } = pin;
        mesh.position.copy(origin).addScaledVector(right, offset);
        mesh.quaternion.copy(camera.quaternion);
        head.set(0, 30, 0).applyQuaternion(mesh.quaternion).add(mesh.position);
        if (H.animateSprite(mesh, time, pin.motion, pin.left)) changed = true;
      }
      ring.visible = Boolean(selectedPin);
      if (selectedPin) {
        ring.position.copy(selectedPin.mesh.position);
        ring.position.y += 1;
        ring.material.opacity = .72 + .22 * Math.sin(time * 3);
      }
      return changed;
    };
    refresh.anchors = anchors;
    refresh.selected = () => selectedPin?.mesh.position;
    return refresh;
  };
})(window.AgentpiaViewer);
