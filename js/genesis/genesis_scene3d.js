"use strict";

// Plan 2 (`genesis_v2`) Honest 3D Scene: renders strictly from 5 universal phase values & detected structures.
(function (global) {
  const G = (global.GenesisViewer = global.GenesisViewer || {});
  const HEX_R = 110;
  const SQRT3 = Math.sqrt(3);

  function axialToXZ(q, r) {
    return [HEX_R * (SQRT3 * q + (SQRT3 * 0.5) * r), HEX_R * (1.5 * r)];
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function phaseStyle(phase) {
    const c = clamp(Number((phase && phase.cohesion) || 0), 0, 1);
    const m = clamp(Number((phase && phase.mobility) || 0), 0, 1);
    const e = clamp(Number((phase && phase.emissivity) || 0), 0, 1);
    const o = clamp(Number((phase && phase.opacity) || 0), 0, 1);
    const ed = Math.max(0, Number((phase && phase.energy_density) || 0));
    const red = clamp(0.18 + e * 0.72 + c * 0.14, 0, 1);
    const green = clamp(0.22 + m * 0.58 + e * 0.22, 0, 1);
    const blue = clamp(0.30 + c * 0.44 + m * 0.28 - e * 0.18, 0, 1);
    const height = 26 + c * 42 + Math.min(95, Math.log1p(ed) * 14);
    const alpha = clamp(0.28 + o * 0.72, 0.28, 1);
    return { rgb: [red, green, blue], emissive: e, height, alpha, roughness: clamp(0.88 - m * 0.55, 0.18, 0.92) };
  }

  function disposeGroup(group) {
    while (group.children.length) {
      const ch = group.children[0];
      group.remove(ch);
      ch.traverse(obj => {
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
      this.renderer.toneMappingExposure = 1.08;

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x09111f);
      this.camera = new THREE.PerspectiveCamera(42, 1, 10, 40000);
      this.worldGroup = new THREE.Group();
      this.haloMeshes = [];

      const grid = new THREE.GridHelper(2400, 24, 0x223859, 0x132036);
      grid.position.y = -4;
      this.grid = grid;

      const keyLight = new THREE.DirectionalLight(0xeef6ff, 1.9);
      keyLight.position.set(800, 1400, 900);
      const rimLight = new THREE.DirectionalLight(0x88b4ff, 0.9);
      rimLight.position.set(-900, 600, -700);
      const hemi = new THREE.HemisphereLight(0x7ca6e8, 0x1b2434, 0.95);
      this.scene.add(this.grid, this.worldGroup, keyLight, rimLight, hemi);

      this.raycaster = new THREE.Raycaster();
      this.siteMeshes = [];
      this.center = { x: 0, y: 20, z: 0 };
      this.span = 900;
      this.cam = { yaw: 0.65, pitch: 0.72, zoom: 1, panX: 0, panZ: 0 };
      this.active = false;
      this.rafId = 0;
      this.lastMs = 0;
    }

    syncFrame(frame) {
      const THREE = this.THREE;
      disposeGroup(this.worldGroup);
      this.siteMeshes = [];
      this.haloMeshes = [];

      const sites = (frame && frame.sites) || [];
      const edges = (frame && frame.edges) || [];
      const structures = (frame && frame.structures) || [];
      const posByCoord = new Map();

      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      let sumY = 0;

      const hexGeo = new THREE.CylinderGeometry(HEX_R * 0.92, HEX_R * 0.95, 1, 6);
      for (const s of sites) {
        const [wx, wz] = axialToXZ(Number(s.q || 0), Number(s.r || 0));
        const st = phaseStyle(s.phase);
        const col = new THREE.Color(st.rgb[0], st.rgb[1], st.rgb[2]);
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: st.emissive * 0.72,
          roughness: st.roughness,
          metalness: 0.08,
          transparent: st.alpha < 0.99,
          opacity: st.alpha,
        });
        const mesh = new THREE.Mesh(hexGeo, mat);
        mesh.scale.set(1, st.height, 1);
        mesh.position.set(wx, st.height * 0.5, wz);
        mesh.userData = { site: s };
        this.worldGroup.add(mesh);
        this.siteMeshes.push(mesh);
        posByCoord.set(s.q + "," + s.r, { x: wx, y: st.height, z: wz });
        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
        if (wz < minZ) minZ = wz;
        if (wz > maxZ) maxZ = wz;
        sumY += st.height * 0.5;
      }

      if (edges.length) {
        const pts = [];
        for (const pair of edges) {
          if (!Array.isArray(pair) || pair.length !== 2) continue;
          const a = posByCoord.get(pair[0][0] + "," + pair[0][1]);
          const b = posByCoord.get(pair[1][0] + "," + pair[1][1]);
          if (!a || !b) continue;
          pts.push(a.x, a.y + 4, a.z, b.x, b.y + 4, b.z);
        }
        if (pts.length) {
          const eGeo = new THREE.BufferGeometry();
          eGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
          this.worldGroup.add(new THREE.LineSegments(
            eGeo,
            new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.62 })
          ));
        }
      }

      for (let i = 0; i < structures.length; i += 1) {
        const st = structures[i];
        const cells = st.cells || [];
        if (!cells.length) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let cnt = 0;
        for (const c of cells) {
          const p = posByCoord.get(c[0] + "," + c[1]);
          if (!p) continue;
          sx += p.x;
          sy = Math.max(sy, p.y);
          sz += p.z;
          cnt += 1;
        }
        if (!cnt) continue;
        const hue = ((i * 137.5) % 360) / 360;
        const ringCol = new THREE.Color().setHSL(hue, 0.85, 0.64);
        const rad = HEX_R * (0.75 + Math.min(1.8, Math.sqrt(cnt) * 0.55));
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(rad, 7, 10, 32),
          new THREE.MeshBasicMaterial({ color: ringCol, transparent: true, opacity: 0.88 })
        );
        ring.rotation.x = Math.PI * 0.5;
        ring.position.set(sx / cnt, sy + 26, sz / cnt);
        ring.userData = { structure: st, baseY: sy + 26 };
        this.worldGroup.add(ring);
        this.haloMeshes.push(ring);
      }

      if (sites.length) {
        this.center = { x: (minX + maxX) * 0.5, y: sumY / sites.length, z: (minZ + maxZ) * 0.5 };
        this.span = Math.max(650, (maxX - minX) + HEX_R * 4, (maxZ - minZ) + HEX_R * 4);
      } else {
        this.center = { x: 0, y: 20, z: 0 };
        this.span = 900;
      }
      this.grid.position.set(this.center.x, -4, this.center.z);
      this.updateCamera();
    }

    updateCamera() {
      const cw = Math.max(240, this.canvas.clientWidth || 800);
      const ch = Math.max(240, this.canvas.clientHeight || 520);
      this.renderer.setSize(cw, ch, false);
      this.camera.aspect = cw / ch;
      this.camera.updateProjectionMatrix();
      const aspectBoost = cw < ch ? Math.min(1.85, (ch / cw) * 0.88) : 1.0;
      const dist = (this.span * 1.48 * aspectBoost) / Math.max(0.4, this.cam.zoom);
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
      this.cam.pitch = clamp(this.cam.pitch + dy * 0.0055, 0.22, 1.48);
      this.updateCamera();
    }

    zoomBy(factor) {
      this.cam.zoom = clamp(this.cam.zoom * factor, 0.45, 4.0);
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
      const hits = this.raycaster.intersectObjects(this.haloMeshes.concat(this.siteMeshes), false);
      if (!hits.length) return null;
      return hits[0].object.userData || null;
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
          for (const h of this.haloMeshes) {
            h.position.y = h.userData.baseY + Math.sin(t) * 6;
          }
          this.renderer.render(this.scene, this.camera);
        };
        this.rafId = requestAnimationFrame(loop);
      }
    }
  }

  G.scene3d = { GenesisScene3D };
})(window);
