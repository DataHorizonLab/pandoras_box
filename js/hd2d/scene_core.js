"use strict";

(function (H) {
  const T = H.THREE;
  H.clear = group => {
    const resources = new Set();
    group.traverse(node => {
      if (node.isInstancedMesh) resources.add(node);
      if (node.geometry) resources.add(node.geometry);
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
      this.sun = new T.DirectionalLight(0xffe3ae, 3);
      this.sky = new T.HemisphereLight(0xfff8e0, 0x918373, 1.6);
      this.fill = new T.DirectionalLight(0xffb277, .5);
      this.fill.position.set(1, .5, .6);
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      this.sun.shadow.normalBias = .8;
      this.sun.shadow.bias = -.0002;
      this.scene.add(this.sun, this.sky, this.fill);
      this.skyFx = new H.SkyLighting(this.scene);
      this.aspect = 1;
      this.width = 1;
    }

    frame(bounds) {
      this.bounds = bounds;
      const radius = Math.hypot(bounds.w, bounds.h);
      this.sun.position.set(-.58, 1, -.46).multiplyScalar(radius);
      const span = radius * .55;
      Object.assign(this.sun.shadow.camera, {
        left: -span, right: span, top: span, bottom: -span, near: .1, far: radius * 3,
      });
      this.sun.shadow.camera.updateProjectionMatrix();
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
      if (!this.base || vp.follow || this.preset !== vp.camPreset) {
        this.base ??= new T.Vector3();
        if (overview) this.base.set(0, 42, 0);
        else this.base.copy(village ? this.center : this.focus);
      }
      this.preset = vp.camPreset;
      const goal = this.base.clone().add(new T.Vector3(-vp.panX, 0, -vp.panY));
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
      this.skyFx?.dome.position.copy(camera.position);
    }

    panDelta(dx, dy) {
      const scale = 2 * this.distance * Math.tan(Math.PI * this.camera.fov / 360) * this.aspect / this.width;
      const cos = Math.cos(this.yaw);
      const sin = Math.sin(this.yaw);
      const forward = dy / Math.sin(this.pitch);
      return { x: scale * (dx * cos + forward * sin), y: scale * (forward * cos - dx * sin) };
    }

    resize(w, h) {
      if (!w || !h) return;
      this.width = w;
      this.aspect = w / h;
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2800000 / (w * h)));
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(w, h, false);
    }

    lighting(minute, glass, weather, roots) {
      const day = this.skyFx.update(minute, weather, roots, this.sun, Math.hypot(this.bounds.w, this.bounds.h));
      this.sky.intensity = .42 + day;
      this.sky.color.setHex(0x6577d6).lerp(new T.Color(0xfff8e0), day)
        .lerp(new T.Color(0x8864ca), this.skyFx.dusk);
      this.fill.color.setHex(0x647ddb).lerp(new T.Color(0xffb277), day * (1 - this.skyFx.dusk));
      this.fill.intensity = .16 + day * .32;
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
