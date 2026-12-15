"use strict";

(function (H) {
  const T = H.THREE;
  const HOURS = { morning: 7, day: 12, evening: 18, night: 22 };
  const WEATHER = ["cloudy", "rain", "snow", "storm", "heatwave", "blizzard"];

  H.weatherOverride = preview => WEATHER.includes(preview);
  H.atmosphere = (ctx, preview) => ({
    minute: HOURS[preview] ? HOURS[preview] * 60 : ctx.minute ?? 525,
    weather: WEATHER.includes(preview) ? preview : ctx.environment?.weather || "clear",
  });

  H.weatherFx = scene => {
    const count = 1500;
    const geometry = new T.BoxGeometry(1, 1, 1);
    const material = new T.MeshBasicMaterial({
      color: 0xffffff, transparent: true, depthWrite: false, fog: false,
    });
    const particles = new T.InstancedMesh(geometry, material, count);
    particles.instanceMatrix.setUsage(T.DynamicDrawUsage);
    particles.frustumCulled = false;
    const flash = new T.HemisphereLight(0xb4d3ff, 0x889aea, 0);
    scene.add(particles, flash);
    const seeds = Array.from({ length: count }, (_, i) =>
      ["x", "y", "z"].map(axis => H.hash(axis + i)));
    const temp = new T.Object3D();
    const wrap = n => n - Math.floor(n) - .5;
    const drift = new T.Vector2();
    const down = new T.Vector3(0, -1, 0);
    const velocity = new T.Vector3();
    const leaves = new T.InstancedMesh(geometry, new T.MeshBasicMaterial({ color: 0xaac752 }), 42);
    leaves.frustumCulled = false;
    scene.add(leaves);
    return (core, weather, time, dt = 0) => {
      const storm = weather === "storm";
      const windy = weather === "blizzard";
      const snow = weather === "snow" || windy;
      particles.visible = snow || storm || weather === "rain";
      flash.intensity = storm ? 1.5 * Math.exp(-12 * (time % 8.7)) : 0;
      const sky = core.skyFx;
      const haze = weather === "heatwave" ? 1 + .08 * Math.sin(time * 1.8) : 1;
      sky.fog.density = sky.density * haze * Math.min(1, 340 / core.distance);
      const { uWindDir, uWindStrength } = H.windFx.uniforms;
      const wind = 76 * uWindStrength.value;
      const dir = uWindDir.value;
      drift.addScaledVector(dir, wind * dt);
      leaves.visible = !particles.visible && weather !== "heatwave" && core.distance < 950;
      if (!particles.visible && !leaves.visible) return;
      const active = leaves.visible ? leaves : particles;
      particles.count = storm || windy ? count : 900;
      material.opacity = snow ? .72 : storm ? .54 : .36;
      material.color.setHex(snow ? 0xffffff : 0xb9dcff);
      const scale = core.distance / 240;
      const speed = leaves.visible ? 14 : snow ? windy ? 72 : 28 : 280;
      temp.quaternion.setFromUnitVectors(down, velocity.set(dir.x * wind, -speed, dir.y * wind).normalize());
      temp.scale.set(snow ? .62 : .42, snow ? .68 : 10, snow ? .62 : .42).multiplyScalar(scale);
      if (leaves.visible) temp.scale.set(2.4, .4, 1.2);
      for (let i = 0; i < active.count; i++) {
        const [x, y, z] = seeds[i];
        if (leaves.visible) temp.rotation.set(time * 2 + i, time + i, Math.sin(time * 3 + i));
        temp.position.set(540 * wrap(x + drift.x / 540),
          220 * wrap(y - time * speed / 220) + 90, 540 * wrap(z + drift.y / 540));
        temp.position.multiplyScalar(scale).add(core.target);
        temp.updateMatrix();
        active.setMatrixAt(i, temp.matrix);
      }
      active.instanceMatrix.needsUpdate = true;
    };
  };
})(window.AgentpiaViewer.hd2d);
