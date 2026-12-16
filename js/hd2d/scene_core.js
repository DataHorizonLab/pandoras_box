"use strict";

(function (H) {
  const T = H.THREE;
  H.clear = group => {
    const resources = new Set();
    group.traverse(node => {
      if (node.isInstancedMesh) resources.add(node);
      if (node.geometry) resources.add(node.geometry);
      for (const g of node.userData.variants || []) resources.add(g);
      if (node.customDepthMaterial) resources.add(node.customDepthMaterial);
      if (!node.material) return;
      for (const material of [node.material].flat()) {
        resources.add(material);
        for (const value of Object.values(material)) {
          if (value?.isTexture) resources.add(value);
        }
        for (const uniform of Object.values(material.uniforms || {})) {
          if (uniform.value?.isTexture) resources.add(uniform.value);
        }
      }
    });
    group.clear();
    for (const resource of resources) resource.dispose();
  };

  // Each corner must fit both half-frustum angles after its depth offset.
  function overviewDistance(w, h, yaw, aspect, tangent) {
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    let distance = 0;
    for (const x of [-w / 2, w / 2]) {
      for (const z of [-h / 2, h / 2]) {
        const along = x * sin + z * cos;
        const across = Math.abs(x * cos - z * sin);
        for (const y of [-60, 280]) {
          const depth = (along + y) * Math.SQRT1_2;
          const vertical = Math.abs(y - along) * Math.SQRT1_2;
          distance = Math.max(distance, depth + 1.06 * Math.max(across / aspect, vertical) / tangent);
        }
      }
    }
    return distance;
  }

  class SceneCore {
    constructor(canvas) {
      this.scene = new T.Scene();
      this.camera = new T.PerspectiveCamera(32, 1, .5, 16000);
      this.target = new T.Vector3();
      this.focus = new T.Vector3();
      this.center = new T.Vector3();
      this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.type = T.PCFSoftShadowMap;
      this.renderer.toneMapping = T.ACESFilmicToneMapping;
      this.renderer.debug.onShaderError = (gl, program) => {
        throw new Error(gl.getProgramInfoLog(program) || "Shader link failed");
      };
      this.sun = new T.DirectionalLight(0xffe9bf, 3);
      this.sky = new T.HemisphereLight(0xb3c5ef, 0x514769, 1.6);
      this.fill = new T.DirectionalLight(0xffb277, .5);
      this.fill.position.set(1, .5, .6);
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      this.sun.shadow.normalBias = .8;
      this.sun.shadow.bias = -.0002;
      this.scene.add(this.sun.target, this.sun, this.sky, this.fill);
      this.skyFx = new H.SkyLighting(this.scene);
      this.aspect = 1;
      this.width = 1;
    }

    frame(bounds) {
      this.bounds = bounds;
      this.shadowAnchor = null;
      const radius = Math.hypot(bounds.w, bounds.h);
      this.sun.position.set(-.58, 1, -.46).multiplyScalar(radius);
      this.lightOffset = this.sun.position.clone();
      this.shadowMinute = undefined;
    }

    trackShadow() {
      if (!this.lightOffset) return;
      const { sun, target, lightOffset } = this;
      const camera = sun.shadow.camera;
      const radius = Math.hypot(this.bounds.w, this.bounds.h);
      const span = this.preset === "overview" ? radius * .56 : 560;
      if (camera.right === span && this.shadowAnchor?.distanceTo(target) <= 20) return;
      this.shadowAnchor = target.clone();
      const step = 2 * span / sun.shadow.mapSize.x;
      const axis = lightOffset.clone().normalize();
      const right = axis.clone().cross(camera.up).normalize();
      const up = right.clone().cross(axis);
      const snapped = new T.Vector3();
      for (const v of [right, up, axis]) {
        snapped.addScaledVector(v, Math.round(target.dot(v) / step) * step);
      }
      if (camera.right !== span) {
        Object.assign(camera, { left: -span, right: span, top: span, bottom: -span, near: .1, far: radius * 3 });
        camera.updateProjectionMatrix();
      }
      sun.target.position.copy(snapped);
      this.renderer.shadowMap.needsUpdate = true;
      sun.position.copy(lightOffset).add(snapped);
    }

    viewport(vp, dt = 0) {
      if (!this.bounds) return;
      const { w, h } = this.bounds;
      const overview = vp.camPreset === "overview";
      const village = vp.camPreset === "settlement";
      const pitch = T.MathUtils.degToRad(overview ? 45 : village ? 29 : 23);
      const tangent = Math.tan(T.MathUtils.degToRad(16));
      const fit = overview && overviewDistance(w, h, vp.yaw, this.aspect, tangent);
      const distance = (overview ? fit : village ? 480 : 240) / vp.zoom;
      const k = this.distance ? 1 - Math.exp(-7 * dt) : 1;
      if (!this.base || village || vp.follow || this.preset !== vp.camPreset) {
        this.base ??= new T.Vector3();
        if (overview) this.base.set(0, 42, 0);
        else this.base.copy(village ? this.center : this.focus);
      }
      this.preset = vp.camPreset;
      const goal = this.base.clone().add(new T.Vector3(-vp.panX, 0, -vp.panY));
      if (!overview && !vp.follow && this.groundAt) {
        goal.y = this.groundAt(goal.x, goal.z) + (village ? 20 : 12);
      }
      this.target.lerp(goal, k);
      this.distance = T.MathUtils.lerp(this.distance ?? distance, distance, k);
      this.pitch = T.MathUtils.lerp(this.pitch ?? pitch, pitch, k);
      this.yaw = T.MathUtils.lerp(this.yaw ?? vp.yaw, vp.yaw, k);
      // Shift the focal point down to expose the horizon with a narrow lens.
      const shift = overview ? 0 : village ? .09 : .18;
      this.shift = T.MathUtils.lerp(this.shift ?? shift, shift, k);
      const camera = this.camera;
      camera.fov = T.MathUtils.lerp(camera.fov, overview || village ? 32 : 44, k);
      camera.far = Math.max(16000, this.distance * 3);
      camera.setViewOffset(this.aspect, 1, 0, -this.shift, this.aspect, 1);
      camera.position.setFromSphericalCoords(this.distance, Math.PI / 2 - this.pitch, this.yaw).add(this.target);
      camera.lookAt(this.target);
      camera.updateMatrixWorld();
      this.trackShadow();
      this.skyFx?.dome.position.copy(camera.position);
    }

    panDelta(dx, dy) {
      const scale = 2 * this.distance * Math.tan(Math.PI * this.camera.fov / 360) * this.aspect / this.width;
      const cos = Math.cos(this.yaw);
      const sin = Math.sin(this.yaw);
      const forward = dy / Math.sin(this.pitch);
      return { x: scale * (dx * cos + forward * sin), y: scale * (forward * cos - dx * sin) };
    }

    quality(light) {
      const size = light || this.width <= 768 ? 1024 : 2048;
      const shadow = this.sun.shadow;
      if (shadow.mapSize.x === size) return;
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.set(size, size);
      this.shadowAnchor = null;
      this.trackShadow();
    }

    resize(w, h) {
      if (!w || !h) return;
      this.width = w;
      this.aspect = w / h;
      const ratio = Math.min(window.devicePixelRatio || 1, w <= 768 ? 1.25 : 1.5);
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(w, h, false);
    }

    lighting(minute, glass, weather, roots) {
      const day = this.skyFx.update(minute, weather, roots, this.sun, Math.hypot(this.bounds.w, this.bounds.h));
      if (this.shadowMinute === undefined || Math.abs(minute - this.shadowMinute) >= 5 || !this.shadowAnchor) {
        this.shadowMinute = minute;
        this.lightOffset.copy(this.sun.position);
        this.shadowAnchor = null;
        this.trackShadow();
      } else this.sun.position.copy(this.lightOffset).add(this.sun.target.position);
      if (weather === "snow" || weather === "blizzard") this.sun.color.setHex(0xc0e2ff);
      if (weather === "heatwave") this.sun.color.setHex(0xffc16d);
      this.sky.intensity = .39 + day * .88;
      this.sky.color.setHex(0x6577d6).lerp(new T.Color(0xb3c5ef), day)
        .lerp(new T.Color(0x8864ca), this.skyFx.dusk);
      this.fill.color.setHex(0x647ddb).lerp(new T.Color(0xffb277), day * (1 - this.skyFx.dusk));
      this.fill.intensity = .13 + day * .22;
      glass.emissiveIntensity = .08 + 2.7 * (1 - day);
      return day;
    }

    dispose() {
      H.clear(this.scene);
      this.sun.shadow.dispose();
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    }
  }
  H.SceneCore = SceneCore;
})(window.AgentpiaViewer.hd2d);
