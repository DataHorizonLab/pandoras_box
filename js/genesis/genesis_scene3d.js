"use strict";

// Plan 2 (`genesis_v2`) 3D Scene Orchestrator (orbit camera, edges, emergent structure halos & picking).
(function (global) {
  const G = (global.GenesisViewer = global.GenesisViewer || {});

  function disposeGroup(group) {
    while (group.children.length) {
      const ch = group.children[0];
      group.remove(ch);
      ch.traverse(obj => {
        if (obj.isInstancedMesh) obj.dispose();
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach(mm => mm.dispose());
          else obj.material.dispose();
        }
      });
    }
  }

  class GenesisScene3D {
    constructor(THREE, canvas) {
      this.THREE = THREE;
      this.canvas = canvas;
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
      this.renderer.setPixelRatio(Math.min(1.5, global.devicePixelRatio || 1));
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.1;

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x09111f);
      this.camera = new THREE.PerspectiveCamera(42, 1, 10, 40000);
      this.worldGroup = new THREE.Group();
      this.haloMeshes = [];
      this.grid = new THREE.GridHelper(2400, 24, 0x223859, 0x132036);
      this.grid.position.y = -3;

      const keyLight = new THREE.DirectionalLight(0xeef6ff, 2.0);
      keyLight.position.set(800, 1400, 900);
      const rimLight = new THREE.DirectionalLight(0x88b4ff, 1.05);
      rimLight.position.set(-900, 600, -700);
      const hemi = new THREE.HemisphereLight(0x7ca6e8, 0x1b2434, 0.98);
      this.scene.add(this.grid, this.worldGroup, keyLight, rimLight, hemi);

      this.raycaster = new THREE.Raycaster();
      this.surfaceMesh = null;
      this.sitePts = [];
      this.center = { x: 0, y: 20, z: 0 };
      this.span = 900;
      this.cam = { yaw: 0.65, pitch: 0.72, zoom: 1, panX: 0, panZ: 0 };
      this.viewMode = "field";
      this.active = false;
      this.rafId = 0;
      this.lastMs = 0;
    }

    setViewMode(mode) {
      if (!["field", "lattice", "phase"].includes(mode) || mode === this.viewMode) return;
      this.viewMode = mode;
      this.syncFrame(this.frame);
    }

    syncFrame(frame) {
      this.frame = frame;
      const THREE = this.THREE;
      disposeGroup(this.worldGroup);
      this.surfaceMesh = null;
      this.sitePts = [];
      this.haloMeshes = [];

      const sites = (frame && frame.sites) || [];
      const edges = (frame && frame.edges) || [];
      const structures = (frame && frame.structures) || [];
      const posByCoord = new Map();

      if (sites.length) {
        const surf = G.surface.buildSurface(THREE, sites, edges, this.viewMode);
        this.surfaceMesh = surf.mesh;
        this.sitePts = surf.pts;
        this.worldGroup.add(surf.mesh);
        for (const p of surf.pts) posByCoord.set(p.s.q + "," + p.s.r, { x: p.wx, y: p.st.height, z: p.wz });
        this.center = { x: surf.cx, y: surf.midY, z: surf.cz };
        this.span = surf.span;
      } else {
        this.center = { x: 0, y: 20, z: 0 };
        this.span = 900;
      }

      if (edges.length && this.viewMode === "lattice") {
        const pts = [];
        for (const pair of edges) {
          if (!Array.isArray(pair) || pair.length !== 2) continue;
          const a = posByCoord.get(pair[0][0] + "," + pair[0][1]);
          const b = posByCoord.get(pair[1][0] + "," + pair[1][1]);
          if (a && b) {
            const y = Math.max(a.y, b.y) + 10;
            pts.push(a.x, a.y + 6, a.z, a.x, y, a.z, a.x, y, a.z, b.x, y, b.z,
              b.x, y, b.z, b.x, b.y + 6, b.z);
          }
        }
        if (pts.length) {
          const eGeo = new THREE.BufferGeometry();
          eGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
          this.worldGroup.add(new THREE.LineSegments(
            eGeo,
            new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.42 })
          ));
        }
      }

      for (let i = 0; i < structures.length; i += 1) {
        const st = structures[i];
        const cells = st.cells || [];
        let sx = 0, sy = 0, sz = 0, cnt = 0;
        for (const c of cells) {
          const p = posByCoord.get(c[0] + "," + c[1]);
          if (!p) continue;
          sx += p.x; sy = Math.max(sy, p.y); sz += p.z; cnt += 1;
        }
        if (!cnt) continue;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(G.surface.HEX_R * (0.75 + Math.min(1.8, Math.sqrt(cnt) * 0.55)), 6, 12, 36),
          new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(((i * 137.5) % 360) / 360, 0.85, 0.66), transparent: true, opacity: 0.88 })
        );
        ring.rotation.x = Math.PI * 0.5;
        ring.position.set(sx / cnt, sy + 24, sz / cnt);
        ring.userData = { structure: st, baseY: sy + 24 };
        this.worldGroup.add(ring);
        this.haloMeshes.push(ring);
      }
      this.grid.position.set(this.center.x, -3, this.center.z);
      this.updateCamera();
    }

    updateCamera() {
      const cw = Math.max(240, this.canvas.clientWidth || 800);
      const ch = Math.max(240, this.canvas.clientHeight || 520);
      this.renderer.setSize(cw, ch, false);
      this.camera.aspect = cw / ch;
      this.camera.updateProjectionMatrix();
      const aspectBoost = cw < ch ? Math.min(1.85, (ch / cw) * 0.88) : 1.0;
      const dist = (this.span * 1.44 * aspectBoost) / Math.max(0.4, this.cam.zoom);
      const tx = this.center.x + this.cam.panX;
      const tz = this.center.z + this.cam.panZ;
      const ty = this.center.y;
      const cp = Math.cos(this.cam.pitch);
      this.camera.position.set(
        tx + dist * cp * Math.sin(this.cam.yaw),
        ty + dist * Math.sin(this.cam.pitch),
        tz + dist * cp * Math.cos(this.cam.yaw)
      );
      this.camera.lookAt(tx, ty, tz);
      this.renderer.render(this.scene, this.camera);
    }

    dragBy(dx, dy) {
      this.cam.yaw -= dx * 0.0065;
      this.cam.pitch = G.surface.clamp(this.cam.pitch + dy * 0.0055, 0.22, 1.48);
      this.updateCamera();
    }

    zoomBy(factor) {
      this.cam.zoom = G.surface.clamp(this.cam.zoom * factor, 0.45, 4.0);
      this.updateCamera();
    }

    resetCamera() {
      this.cam = { yaw: 0.65, pitch: 0.72, zoom: 1, panX: 0, panZ: 0 };
      this.updateCamera();
    }

    pick(sx, sy) {
      const cw = Math.max(1, this.canvas.clientWidth || 800);
      const ch = Math.max(1, this.canvas.clientHeight || 520);
      const ndc = new this.THREE.Vector2((sx / cw) * 2 - 1, -(sy / ch) * 2 + 1);
      this.raycaster.setFromCamera(ndc, this.camera);
      const haloHits = this.raycaster.intersectObjects(this.haloMeshes, false);
      if (haloHits.length) return haloHits[0].object.userData;
      if (!this.surfaceMesh || !this.sitePts.length) return null;
      const surfHits = this.raycaster.intersectObject(this.surfaceMesh, false);
      if (!surfHits.length) return null;
      const instance = surfHits[0].instanceId;
      if (instance !== undefined) return { site: this.sitePts[instance].s };
      const pt = surfHits[0].point;
      let best = null;
      let bestD2 = Infinity;
      for (const p of this.sitePts) {
        const d2 = (pt.x - p.wx) * (pt.x - p.wx) + (pt.z - p.wz) * (pt.z - p.wz);
        if (d2 < bestD2) { bestD2 = d2; best = p.s; }
      }
      return best ? { site: best } : null;
    }

    setActive(on) {
      this.active = Boolean(on);
      if (this.active && !this.rafId) {
        const loop = now => {
          if (!this.active) { this.rafId = 0; return; }
          this.rafId = requestAnimationFrame(loop);
          if (document.hidden || now - this.lastMs < 33) return;
          this.lastMs = now;
          const t = now * 0.002;
          for (const h of this.haloMeshes) h.position.y = h.userData.baseY + Math.sin(t) * 6;
          this.renderer.render(this.scene, this.camera);
        };
        this.rafId = requestAnimationFrame(loop);
      }
    }
  }

  G.scene3d = { GenesisScene3D };
})(window);
