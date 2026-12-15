"use strict";

(function (H) {
  const T = H.THREE;
  const HOURS = { morning: 7, day: 12, evening: 18, night: 22 };
  const WEATHER = ["cloudy", "rain", "snow", "storm", "heatwave", "blizzard"];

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
    return (core, weather, time) => {
      const storm = weather === "storm";
      const windy = weather === "blizzard";
      const snow = weather === "snow" || windy;
      particles.visible = snow || storm || weather === "rain";
      flash.intensity = storm ? 1.5 * Math.exp(-12 * (time % 8.7)) : 0;
      const sky = core.skyFx;
      const haze = weather === "heatwave" ? 1 + .08 * Math.sin(time * 1.8) : 1;
      sky.fog.density = sky.density * haze * Math.min(1, 340 / core.distance);
      if (!particles.visible) return;
      particles.count = storm || windy ? count : 900;
      material.opacity = snow ? .83 : storm ? .56 : .38;
      material.color.setHex(snow ? 0xffffff : 0xb9dcff);
      const scale = core.distance / 240;
      const wind = windy ? 105 : storm ? 94 : snow ? 9 : 39;
      const speed = snow ? windy ? 72 : 28 : 280;
      temp.rotation.z = Math.atan2(wind, speed);
      temp.scale.set(snow ? 1.3 : .45, snow ? 1.5 : 11, snow ? 1.3 : .45).multiplyScalar(scale);
      for (let i = 0; i < particles.count; i++) {
        const [x, y, z] = seeds[i];
        const sway = snow ? 6 * Math.sin(time * 1.7 + i) : 0;
        temp.position.set(540 * wrap(x + (time * wind + sway) / 540),
          220 * wrap(y - time * speed / 220) + 90, 540 * wrap(z));
        temp.position.multiplyScalar(scale).add(core.target);
        temp.updateMatrix();
        particles.setMatrixAt(i, temp.matrix);
      }
      particles.instanceMatrix.needsUpdate = true;
    };
  };
})(window.AgentpiaViewer.hd2d);
