"use strict";

(function (V) {
  const H = V.hd2d;
  const T = H.THREE;

  function disc() {
    const geometry = new T.RingGeometry(0, 1, 192, 48);
    const pos = geometry.attributes.position;
    const colors = [];
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      const alpha = .055 + .1 * (1 - r) + .74 * Math.pow(r, 68);
      colors.push(.12, .94, 1, alpha);
    }
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 4));
    const material = new T.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide,
    });
    material.forceSinglePass = true;
    const mesh = new T.Mesh(geometry, material);
    mesh.name = "vision";
    return mesh;
  }

  function drape(mesh, center, radius, sample) {
    const geometry = mesh.geometry;
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const dx = (uv.getX(i) * 2 - 1) * radius;
      const dy = (uv.getY(i) * 2 - 1) * radius;
      position.setXYZ(i, dx, sample(center.x + dx, center.y + dy) + 1.8, dy);
    }
    position.needsUpdate = true;
    geometry.computeBoundingSphere();
  }

  // Keep one ring per visible peer, including residents spread out around a shared building.
  function markPeers(mesh, dots, feet, bounds, sample) {
    let index = 0;
    for (const [name, color] of dots) {
      const foot = feet?.get(name);
      if (!foot || color === "#fff") continue;
      let ring = mesh.children[index++];
      if (!ring) {
        const material = new T.MeshBasicMaterial({
          transparent: true, opacity: .7, depthWrite: false, side: T.DoubleSide,
        });
        ring = new T.Mesh(new T.RingGeometry(.8, 1, 32), material);
        mesh.add(ring);
      }
      ring.visible = true;
      ring.material.color.set(color);
      ring.position.subVectors(foot, mesh.position);
      ring.position.y = 0;
      const x = foot.x + bounds.minX + bounds.w / 2;
      const y = foot.z + bounds.minY + bounds.h / 2;
      drape(ring, { x, y }, 10, sample);
    }
    for (; index < mesh.children.length; index++) mesh.children[index].visible = false;
  }

  H.visionFx = (root, bounds, sample) => {
    let mesh;
    let view;
    function dispose() {
      if (!mesh) return;
      mesh.removeFromParent();
      H.clear(mesh);
      mesh = view = undefined;
    }

    function update(enabled, ctx, selected, feet) {
      if (!enabled) return dispose();
      const active = [...ctx.placements.values()].filter(p => H.positioned(p) && p.a.active !== false);
      const center = active.find(p => p.a.name === selected) || active[0];
      if (!center) return dispose();
      const agent = ctx.spSnap.agents?.[center.a.id];
      const radius = V.visionRadius(agent, ctx);
      const point = H.toWorld(center.x, center.y, 0, bounds);
      if (!mesh) {
        mesh = disc();
        root.add(mesh);
      }
      if (view?.radius !== radius || !mesh.position.equals(point)) {
        mesh.position.copy(point);
        drape(mesh, center, radius, sample);
      }
      const known = new Set(agent?.awareness?.known_agent_ids || []);
      const dots = new Map();
      for (const p of active) {
        const near = Math.hypot(center.x - p.x, center.y - p.y) <= radius;
        if (p === center) dots.set(p.a.name, "#fff");
        else if (near) dots.set(p.a.name, "#67ffff");
        else if (known.has(p.a.id)) dots.set(p.a.name, "#ffbe52");
      }
      markPeers(mesh, dots, feet, bounds, sample);
      view = { point, radius, dots, name: center.a.name };
      return view;
    }
    return { update, dispose };
  };
})(window.AgentpiaViewer);
