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

  function yard(bounds, roots, place, dry) {
    const blocked = [...roots.values()].map(root => root.userData.apron);
    const used = [];
    function clear(x, y, gap = 15) {
      return x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY &&
        dry({ x, y }, 8) && !blocked.some(a => Math.abs(x - a.x) < a.width + 8 && Math.abs(y - a.y) < a.depth + 8) &&
        !used.some(p => Math.hypot(x - p.x, y - p.y) < gap);
    }
    return (center, seed, pair) => {
      const front = center.y + (center.depth || 0) + 19;
      const angle = H.hash(seed) * Math.PI * 2;
      const span = Math.hypot(bounds.w, bounds.h);
      for (let i = 0; i < 100 + (span / 10) ** 2; i++) {
        const phase = angle + i * 2.399963;
        const radius = 13 * Math.sqrt(i + 1);
        const x = center.x + radius * Math.cos(phase);
        const y = front + radius * Math.sin(phase);
        const points = pair ? [{ x: x - 9, y }, { x: x + 9, y: y + 3 }] : [{ x, y }];
        if (!points.every(p => clear(p.x, p.y))) continue;
        used.push(...points);
        return points.map(place);
      }
      if (pair) return [];
      for (let y = bounds.minY; y <= bounds.maxY; y += 4) {
        for (let x = bounds.minX; x <= bounds.maxX; x += 4) {
          if (!clear(x, y, 10)) continue;
          used.push({ x, y });
          return [place({ x, y })];
        }
      }
      return [];
    };
  }

  H.residents = (parent, camera, features) => {
    let dry;
    const pins = new Map();
    const paths = new T.Group();
    const anchors = new Map();
    const feet = new Map();
    const ring = new T.Mesh(new T.RingGeometry(8, 10, 48), new T.MeshBasicMaterial({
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
      dry ??= H.clearance({ locs: [] }, bounds, (features || H.paths(ctx)).filter(f => f.water));
      const spread = yard(bounds, roots, place, dry);
      const live = new Set();
      anchors.clear();
      feet.clear();
      selectedPin = null;
      const selected = ui.selectionKind === "agent" ? V.state.selectedAgentName : null;
      for (const p of ctx.placements.values()) {
        const ghost = p.x === null;
        const pos = ghost ? p.last_confirmed : p;
        if (!H.positioned(pos) || !enabled(ghost ? "last_confirmed" : "confirmed")) continue;
        const root = p.intradayState !== "moving" && roots.get(ghost ? pos.location_id : p.location?.id);
        const key = root || (p.intradayState === "moving" ? p : [pos.x, pos.y].join(","));
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push({ p, pos, ghost, root });
      }
      for (const members of groups.values()) {
        const room = members[0].root?.userData;
        const slotsInside = room?.cutaway?.visible === false ? room.interiorSlots : [];
        const center = room?.apron || (members.length > 1 && members[0].pos);
        let partner;
        members.sort((a, b) => Number(a.ghost) - Number(b.ghost) ||
          H.hash([ctx.day, a.p.a.id]) - H.hash([ctx.day, b.p.a.id]));
        members.forEach(({ p, pos, ghost, root }, i) => {
          const { slots, action } = H.appearance(p, ctx);
          const spAgent = ctx.spSnap?.agents?.[p.a.id] || ctx.spSnap?.agents?.["agent:" + p.a.name];
          const key = H.spriteKey ? H.spriteKey(p.a, spAgent, slots, ghost) : JSON.stringify([p.a.id, ghost, slots]);
          if (!pins.has(key)) {
            const mesh = H.sprite(p.a, slots, ghost, spAgent);
            parent.add(mesh);
            pins.set(key, { mesh, head: new T.Vector3() });
          }
          live.add(key);
          const pin = pins.get(key);
          pin.partner = null;
          if (slotsInside[i]) {
            pin.origin = slotsInside[i].clone().multiply(root.scale).add(root.position);
          } else if (center) {
            const seed = [ctx.day, p.a.id];
            if (partner) {
              pin.origin = partner.point;
              pin.partner = partner.pin.origin;
              partner = null;
            } else {
              const pair = i + 1 < members.length && (i === slotsInside.length || H.hash(seed) > .45);
              const points = spread(center, seed, pair);
              pin.origin = points[0] || spread(center, seed, false)[0];
              if (points[1]) {
                pin.partner = points[1];
                partner = { pin, point: points[1] };
              }
            }
          } else pin.origin = place(pos);
          if (pin.origin && (slotsInside[i] || !center)) {
            const stand = { x: pin.origin.x + bounds.minX + bounds.w / 2, y: pin.origin.z + bounds.minY + bounds.h / 2 };
            if (!dry(stand, 8)) pin.origin = spread(stand, p.a.id, false)[0];
          }
          pin.mesh.visible = Boolean(pin.origin);
          if (!pin.origin) return;
          pin.motion = motion(p, action);
          const facing = action?.facing ?? p.facing ?? ctx.spSnap?.agents?.[p.a.id]?.facing;
          pin.left = p.intradayState === "moving" ? Boolean(p.facingLeft) :
            Boolean(p.facingLeft || ["west", "left"].includes(facing));
          if (!ghost) anchors.set(p.a.name, pin.head);
          if (!ghost) feet.set(p.a.name, pin.origin);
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
        const { mesh, head, origin } = pin;
        if (!origin) continue;
        mesh.position.copy(origin);
        mesh.quaternion.copy(camera.quaternion);
        head.set(0, mesh.geometry.parameters.height, 0).applyQuaternion(mesh.quaternion).add(mesh.position);
        const left = pin.partner ? pin.partner.dot(right) < origin.dot(right) : pin.left;
        if (H.animateSprite(mesh, time, pin.motion, left)) changed = true;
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
    refresh.feet = feet;
    refresh.selected = () => selectedPin?.mesh.position;
    return refresh;
  };
})(window.AgentpiaViewer);
