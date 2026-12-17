"use strict";

// Cosmogenesis Lightweight 3D Diorama Scene: lighting moods (day/sunset/night), camera presets & raycast picking.
(function (global) {
  const C = (global.CosmoViewer = global.CosmoViewer || {});

  const MOODS = {
    day: {
      bg: 0x102238, fog: 0x142842, fogD: 0.00004, sunCol: 0xfff0d4, sunInt: 2.15, sunPos: [0.95, 1.25, 0.78],
      hemiSky: 0x9bcaff, hemiGnd: 0x3b3024, hemiInt: 0.88, rimCol: 0x6ec5ff, rimInt: 0.55, ambInt: 0.24,
      waterSun: [1.0, 0.96, 0.85],
    },
    sunset: {
      bg: 0x22162d, fog: 0x2f1d36, fogD: 0.00005, sunCol: 0xff944d, sunInt: 2.85, sunPos: [1.55, 0.50, 0.65],
      hemiSky: 0xffb388, hemiGnd: 0x34213b, hemiInt: 0.95, rimCol: 0xa674e0, rimInt: 0.85, ambInt: 0.26,
      waterSun: [1.0, 0.66, 0.36],
    },
    night: {
      bg: 0x070d1c, fog: 0x081022, fogD: 0.000045, sunCol: 0x99c2ff, sunInt: 1.75, sunPos: [-0.8, 1.15, -0.7],
      hemiSky: 0x4a70ad, hemiGnd: 0x18202c, hemiInt: 0.95, rimCol: 0xffae5c, rimInt: 0.95, ambInt: 0.22,
      waterSun: [0.64, 0.82, 1.0],
    },
  };

  const CAMERA_PRESETS = {
    diorama: { yaw: 0.62, pitch: 0.72, distMul: 1.45 },
    map: { yaw: 0.0, pitch: 1.50, distMul: 1.42 },
    section: { yaw: 0.88, pitch: 0.28, distMul: 1.32 },
  };

  function createStarfield(THREE) {
    const pts = [];
    for (let i = 0; i < 320; i += 1) {
      const th = (i * 2.399963) % (Math.PI * 2);
      const ph = Math.acos(1 - 2 * ((i + 0.5) / 320));
      const r = 9000 + (i % 7) * 450;
      pts.push(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd8ebff, size: 2.0, sizeAttenuation: false, transparent: true, opacity: 0.5 }));
  }

  function disposeGroupChildren(group) {
    while (group.children.length) {
      const ch = group.children[0];
      group.remove(ch);
      ch.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(mm => mm.dispose());
          else o.material.dispose();
        }
      });
    }
  }

  function buildFocusRing(THREE, epoch, uiState, field) {
    const focus = uiState.scrubFocus || uiState.selectedRegion;
    if (!focus || !field) return null;
    const regs = epoch.regions || [];
    const target = uiState.scrubMode === "region" && focus.region_id
      ? regs.find(r => r.region_id === focus.region_id)
      : regs.find(r => r.q === focus.q && r.r === focus.r);
    const fx = target ? target.cx : focus.cx;
    const fz = target ? target.cy : focus.cy;
    const rad = target ? Math.sqrt(Number(target.area_m2 || 100000) / 2.55) * 0.96 : 110;
    const smp = field.sampleAt(fx, fz);
    const ringGeo = new THREE.RingGeometry(rad * 0.84, rad, 36);
    ringGeo.rotateX(-Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: uiState.scrubActive ? 0xffd166 : 0x7dd3fc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: target ? 0.92 : 0.55,
    });
    const mesh = new THREE.Mesh(ringGeo, ringMat);
    mesh.position.set(fx, smp.y + 18 * field.heightScale, fz);
    return mesh;
  }

  class CosmoScene3D {
    constructor(THREE, canvas) {
      this.THREE = THREE;
      this.canvas = canvas;
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", alpha: false });
      this.renderer.setPixelRatio(Math.min(1.5, global.devicePixelRatio || 1));
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.02;

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(40, 1, 10, 40000);
      this.worldGroup = new THREE.Group();
      this.stars = createStarfield(THREE);
      this.sun = new THREE.DirectionalLight(0xfff5e0, 3.1);
      this.hemi = new THREE.HemisphereLight(0xb6dcff, 0x4b4238, 1.55);
      this.rim = new THREE.DirectionalLight(0x7fd0ff, 1.05);
      this.amb = new THREE.AmbientLight(0xdcebff, 0.52);
      this.scene.add(this.worldGroup, this.stars, this.sun, this.hemi, this.rim, this.amb);

      this.waterUniforms = { uTime: { value: 0 }, uSunColor: { value: new THREE.Vector3(1, 0.96, 0.85) } };
      this.raycaster = new THREE.Raycaster();
      this.focusRing = null;
      this.topMesh = null;
      this.field = null;
      this.epoch = null;
      this.cacheKey = "";
      this.mood = "auto";
      this.camMode = "diorama";
      this.cam = { yaw: 0.62, pitch: 0.72, panX: 0, panZ: 0, zoom: 1 };
      this.active = false;
      this.rafId = 0;
      this.lastTickMs = 0;
      this.setMood("auto");
    }

    setMood(moodKey) {
      this.mood = moodKey === "auto" || MOODS[moodKey] ? moodKey : "auto";
      const orb = this.epoch && this.epoch.orbital;
      let resolved = this.mood;
      let sunVec = null;
      if (resolved === "auto") {
        if (orb && orb.tidally_locked) {
          resolved = "sunset";
          sunVec = [1.6, 0.58, 0.15];
        } else if (orb && typeof orb.diurnal_phase_01 === "number") {
          const ph = ((orb.diurnal_phase_01 % 1) + 1) % 1;
          const elevSin = -Math.cos(ph * Math.PI * 2);
          resolved = elevSin > 0.28 ? "day" : elevSin > -0.22 ? "sunset" : "night";
          sunVec = [Math.sin(ph * Math.PI * 2) * 1.45, Math.max(0.32, elevSin * 1.35 + 0.35), 0.65];
        } else {
          resolved = "day";
        }
      }
      const m = MOODS[resolved] || MOODS.day;
      const pos = sunVec || m.sunPos;
      this.scene.background = new this.THREE.Color(m.bg);
      this.scene.fog = new this.THREE.FogExp2(m.fog, m.fogD);
      this.sun.color.setHex(m.sunCol);
      this.sun.intensity = m.sunInt;
      this.hemi.color.setHex(m.hemiSky);
      this.hemi.groundColor.setHex(m.hemiGnd);
      this.hemi.intensity = m.hemiInt;
      this.rim.color.setHex(m.rimCol);
      this.rim.intensity = m.rimInt;
      this.amb.intensity = m.ambInt;
      this.waterUniforms.uSunColor.value.set(m.waterSun[0], m.waterSun[1], m.waterSun[2]);
      const sp = this.field ? this.field.span : 1600;
      const cx = this.field ? this.field.cx : 0;
      const cz = this.field ? this.field.cz : 0;
      this.sun.position.set(cx + pos[0] * sp, pos[1] * sp, cz + pos[2] * sp);
      this.rim.position.set(cx - pos[0] * sp, sp * 0.45, cz - pos[2] * sp);
      this.renderer.render(this.scene, this.camera);
    }

    setCameraMode(modeKey) {
      const p = CAMERA_PRESETS[modeKey] || CAMERA_PRESETS.diorama;
      this.camMode = CAMERA_PRESETS[modeKey] ? modeKey : "diorama";
      this.cam.yaw = p.yaw;
      this.cam.pitch = p.pitch;
      this.cam.panX = 0;
      this.cam.panZ = 0;
      this.cam.zoom = 1;
      this.updateCamera();
    }

    syncWorld(epoch, meta, uiState) {
      this.epoch = epoch;
      const res = uiState.scrubActive ? 72 : 112;
      const key = (epoch.epoch_key || "") + "|" + uiState.lens + "|" + res + "|" + (epoch.regions ? epoch.regions.length : 0);
      if (key !== this.cacheKey) {
        this.cacheKey = key;
        disposeGroupChildren(this.worldGroup);
        this.topMesh = null;
        this.focusRing = null;
        this.field = C.terrainData.buildField(epoch, meta, uiState.lens, res);
        this.topMesh = C.meshBuilder.buildTopMesh(this.THREE, this.field);
        const cliff = C.meshBuilder.buildCliffMesh(this.THREE, this.field);
        const water = C.waterAccents.buildWaterMesh(this.THREE, this.field, this.waterUniforms);
        const accents = C.waterAccents.buildAccents(this.THREE, epoch, meta, uiState.lens, this.field);
        this.worldGroup.add(this.topMesh, cliff, accents);
        if (water) this.worldGroup.add(water);
        this.setMood(this.mood);
      }
      if (this.focusRing) {
        this.worldGroup.remove(this.focusRing);
        this.focusRing.geometry.dispose();
        this.focusRing.material.dispose();
        this.focusRing = null;
      }
      this.focusRing = buildFocusRing(this.THREE, epoch, uiState, this.field);
      if (this.focusRing) this.worldGroup.add(this.focusRing);
      this.updateCamera();
    }

    updateCamera() {
      const cw = Math.max(240, this.canvas.clientWidth || 800);
      const ch = Math.max(240, this.canvas.clientHeight || 520);
      this.renderer.setSize(cw, ch, false);
      this.camera.aspect = cw / ch;
      this.camera.updateProjectionMatrix();

      const sp = this.field ? this.field.span : 1600;
      const preset = CAMERA_PRESETS[this.camMode] || CAMERA_PRESETS.diorama;
      const aspectBoost = cw < ch ? Math.min(1.88, (ch / cw) * 0.90) : 1.0;
      const dist = (sp * preset.distMul * aspectBoost) / Math.max(0.4, this.cam.zoom);
      const tx = (this.field ? this.field.cx : 0) + this.cam.panX;
      const tz = (this.field ? this.field.cz : 0) + this.cam.panZ;
      const ty = this.camMode === "section" ? -18 * (this.field ? this.field.heightScale : 1) : 0;
      const cp = Math.cos(this.cam.pitch);
      const spPitch = Math.sin(this.cam.pitch);
      this.camera.position.set(tx + dist * cp * Math.sin(this.cam.yaw), ty + dist * spPitch, tz + dist * cp * Math.cos(this.cam.yaw));
      this.camera.lookAt(tx, ty, tz);
      if (this.stars) this.stars.position.set(tx, ty, tz);
      this.renderer.render(this.scene, this.camera);
    }

    dragBy(dx, dy) {
      if (this.camMode === "map") {
        const scale = (this.field ? this.field.span : 1600) / Math.max(260, this.canvas.clientWidth || 500) / this.cam.zoom;
        this.cam.panX -= dx * scale;
        this.cam.panZ -= dy * scale;
      } else {
        this.cam.yaw -= dx * 0.0065;
        this.cam.pitch = Math.max(0.18, Math.min(1.48, this.cam.pitch + dy * 0.0055));
      }
      this.updateCamera();
    }

    zoomBy(factor, panDx, panDy) {
      this.cam.zoom = Math.max(0.48, Math.min(3.8, this.cam.zoom * factor));
      if (panDx || panDy) {
        const scale = (this.field ? this.field.span : 1600) / Math.max(260, this.canvas.clientWidth || 500) / this.cam.zoom;
        const c = Math.cos(this.cam.yaw);
        const s = Math.sin(this.cam.yaw);
        this.cam.panX -= (panDx * c + panDy * s) * scale * 0.7;
        this.cam.panZ -= (-panDx * s + panDy * c) * scale * 0.7;
      }
      this.updateCamera();
    }

    pickRegion(sx, sy) {
      if (!this.epoch || !this.epoch.regions) return null;
      const cw = Math.max(1, this.canvas.clientWidth || 800);
      const ch = Math.max(1, this.canvas.clientHeight || 520);
      const ndc = new this.THREE.Vector2((sx / cw) * 2 - 1, -(sy / ch) * 2 + 1);
      this.raycaster.setFromCamera(ndc, this.camera);
      let hitPt = null;
      let hitWorldMesh = false;
      const targets = this.worldGroup.children.filter(o => o !== this.focusRing);
      if (targets.length) {
        const hits = this.raycaster.intersectObjects(targets, true);
        if (hits.length) {
          hitPt = hits[0].point;
          hitWorldMesh = true;
        }
      }
      if (!hitPt) {
        const plane = new this.THREE.Plane(new this.THREE.Vector3(0, 1, 0), 0);
        const pt = new this.THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(plane, pt)) hitPt = pt;
      }
      if (!hitPt) return null;
      let best = null;
      let bestD2 = Infinity;
      for (const reg of this.epoch.regions) {
        const dx = hitPt.x - Number(reg.cx || 0);
        const dz = hitPt.z - Number(reg.cy || 0);
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) { bestD2 = d2; best = reg; }
      }
      if (hitWorldMesh && best) return best;
      const maxR = Math.sqrt(Math.max(1, Number((best && best.area_m2) || 100000)) / 1.5);
      return best && bestD2 <= maxR * maxR ? best : null;
    }

    setActive(on) {
      this.active = Boolean(on);
      if (this.active && !this.rafId) {
        const loop = now => {
          if (!this.active) { this.rafId = 0; return; }
          this.rafId = requestAnimationFrame(loop);
          if (document.hidden || now - this.lastTickMs < 33) return;
          this.lastTickMs = now;
          this.waterUniforms.uTime.value = now * 0.001;
          this.renderer.render(this.scene, this.camera);
        };
        this.rafId = requestAnimationFrame(loop);
      }
    }
  }

  C.scene3d = { CosmoScene3D };
})(window);
