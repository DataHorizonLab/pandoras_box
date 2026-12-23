"use strict";

// Plan 2 (`genesis_v2`) Smooth Continuous 3D Field Renderer: driven strictly by 5 universal phase values & structures.
(function (global) {
  const G = (global.GenesisViewer = global.GenesisViewer || {});
  const HEX_R = 110;
  const SQRT3 = Math.sqrt(3);
  const THRESH = 0.28;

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
    const r = clamp(0.18 + e * 0.72 + c * 0.14, 0, 1);
    const g = clamp(0.24 + m * 0.56 + e * 0.22, 0, 1);
    const b = clamp(0.34 + c * 0.44 + m * 0.26 - e * 0.16, 0, 1);
    const h = 24 + c * 42 + Math.min(96, Math.log1p(ed) * 14);
    return { r, g, b, emissive: e, height: h, alpha: clamp(0.34 + o * 0.66, 0.34, 1), rough: clamp(0.84 - m * 0.54, 0.16, 0.88) };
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

  function buildSmoothSurface(THREE, sites) {
    const N = sites.length > 40 ? 96 : 80;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const pts = sites.map(s => {
      const [wx, wz] = axialToXZ(Number(s.q || 0), Number(s.r || 0));
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      if (wz < minZ) minZ = wz;
      if (wz > maxZ) maxZ = wz;
      return { s, wx, wz, st: phaseStyle(s.phase) };
    });
    const pad = HEX_R * 2.4;
    const span = Math.max(680, (maxX - minX) + pad * 2, (maxZ - minZ) + pad * 2);
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const x0 = cx - span * 0.5;
    const z0 = cz - span * 0.5;
    const step = span / (N - 1);
    const invSpan = (N - 1) / span;
    const reach = HEX_R * 1.68;
    const radG = reach * invSpan;
    const invR = 1 / Math.max(0.5, radG);

    const total = N * N;
    const dens = new Float32Array(total);
    const elev = new Float32Array(total);
    const rBuf = new Float32Array(total);
    const gBuf = new Float32Array(total);
    const bBuf = new Float32Array(total);
    let alphaSum = 0;
    let roughSum = 0;
    let emSum = 0;

    for (const p of pts) {
      alphaSum += p.st.alpha;
      roughSum += p.st.rough;
      emSum += p.st.emissive;
      const gcx = (p.wx - x0) * invSpan;
      const gcz = (p.wz - z0) * invSpan;
      const gx0 = Math.max(0, Math.floor(gcx - radG));
      const gx1 = Math.min(N - 1, Math.ceil(gcx + radG));
      const gz0 = Math.max(0, Math.floor(gcz - radG));
      const gz1 = Math.min(N - 1, Math.ceil(gcz + radG));
      for (let gz = gz0; gz <= gz1; gz += 1) {
        const dz = (gz - gcz) * invR;
        const dz2 = dz * dz;
        const row = gz * N;
        for (let gx = gx0; gx <= gx1; gx += 1) {
          const dx = (gx - gcx) * invR;
          const u2 = dx * dx + dz2;
          if (u2 >= 1) continue;
          const k = (1 - u2) * (1 - u2);
          const idx = row + gx;
          dens[idx] += k;
          elev[idx] += p.st.height * k;
          rBuf[idx] += p.st.r * k;
          gBuf[idx] += p.st.g * k;
          bBuf[idx] += p.st.b * k;
        }
      }
    }

    let sumY = 0;
    let cntY = 0;
    for (let i = 0; i < total; i += 1) {
      const w = dens[i];
      if (w <= 1e-4) continue;
      const invW = 1 / w;
      const dome = clamp((w - THRESH) / 0.72, 0, 1);
      const smooth = dome * dome * (3 - 2 * dome);
      elev[i] = (elev[i] * invW) * (0.22 + 0.78 * smooth);
      rBuf[i] *= invW;
      gBuf[i] *= invW;
      bBuf[i] *= invW;
      if (w >= THRESH) { sumY += elev[i]; cntY += 1; }
    }

    const pos = [];
    const col = [];
    const indices = [];
    const vMap = new Int32Array(total).fill(-1);
    function getV(gx, gz) {
      const idx = gz * N + gx;
      if (vMap[idx] !== -1) return vMap[idx];
      const wx = x0 + gx * step;
      const wz = z0 + gz * step;
      const w = dens[idx];
      const wy = w >= THRESH ? elev[idx] : 0;
      const vIdx = pos.length / 3;
      pos.push(wx, wy, wz);
      const glow = 0.88 + clamp(w - THRESH, 0, 0.8) * 0.22;
      col.push(
        clamp((rBuf[idx] || 0.2) * glow, 0, 1),
        clamp((gBuf[idx] || 0.26) * glow, 0, 1),
        clamp((bBuf[idx] || 0.36) * glow, 0, 1)
      );
      vMap[idx] = vIdx;
      return vIdx;
    }

    for (let gz = 0; gz < N - 1; gz += 1) {
      const row = gz * N;
      for (let gx = 0; gx < N - 1; gx += 1) {
        const i00 = row + gx;
        const active = (dens[i00] >= THRESH ? 1 : 0) + (dens[i00 + 1] >= THRESH ? 1 : 0) +
          (dens[i00 + N] >= THRESH ? 1 : 0) + (dens[i00 + N + 1] >= THRESH ? 1 : 0);
        if (!active) continue;
        const a = getV(gx, gz);
        const b = getV(gx + 1, gz);
        const c = getV(gx, gz + 1);
        const d = getV(gx + 1, gz + 1);
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const avgAlpha = alphaSum / Math.max(1, pts.length);
    const avgRough = roughSum / Math.max(1, pts.length);
    const avgEm = emSum / Math.max(1, pts.length);
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: avgRough,
      metalness: 0.08,
      emissive: new THREE.Color(0.28, 0.42, 0.62),
      emissiveIntensity: avgEm * 0.55,
      transparent: avgAlpha < 0.96,
      opacity: avgAlpha,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    return { mesh, pts, cx, cz, midY: cntY ? sumY / cntY : 20, span };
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
      this.active = false;
      this.rafId = 0;
      this.lastMs = 0;
    }

    syncFrame(frame) {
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
        const surf = buildSmoothSurface(THREE, sites);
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

      if (edges.length) {
        const pts = [];
        for (const pair of edges) {
          if (!Array.isArray(pair) || pair.length !== 2) continue;
          const a = posByCoord.get(pair[0][0] + "," + pair[0][1]);
          const b = posByCoord.get(pair[1][0] + "," + pair[1][1]);
          if (a && b) pts.push(a.x, a.y + 8, a.z, b.x, b.y + 8, b.z);
        }
        if (pts.length) {
          const eGeo = new THREE.BufferGeometry();
          eGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
          this.worldGroup.add(new THREE.LineSegments(
            eGeo,
            new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.55 })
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
          new THREE.TorusGeometry(HEX_R * (0.75 + Math.min(1.8, Math.sqrt(cnt) * 0.55)), 6, 12, 36),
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
      this.camera.position.set(tx + dist * cp * Math.sin(this.cam.yaw), ty + dist * Math.sin(this.cam.pitch), tz + dist * cp * Math.cos(this.cam.yaw));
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
      const haloHits = this.raycaster.intersectObjects(this.haloMeshes, false);
      if (haloHits.length) return haloHits[0].object.userData;
      if (!this.surfaceMesh || !this.sitePts.length) return null;
      const surfHits = this.raycaster.intersectObject(this.surfaceMesh, false);
      if (!surfHits.length) return null;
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
