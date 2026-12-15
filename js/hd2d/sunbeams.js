"use strict";

(function (H) {
  const T = H.THREE;

  H.sunbeams = scene => {
    const material = new T.ShaderMaterial({
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
      uniforms: { strength: { value: 0 }, tint: { value: new T.Color() } },
      vertexShader: `
        varying vec2 coord;
        void main(){
          coord = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 coord;
        uniform float strength;
        uniform vec3 tint;
        void main(){
          float x = abs(coord.x-.5) * (1.5+coord.y);
          float feather = 1.-smoothstep(.05,1.,x);
          float fade = smoothstep(0.,.32,coord.y)*(1.-smoothstep(.58,1.,coord.y));
          gl_FragColor = vec4(tint, strength*feather*feather*fade);
          #include <colorspace_fragment>
        }`,
    });
    const geometry = new T.PlaneGeometry(1, 1);
    const planes = Array.from({ length: 5 }, () => new T.Mesh(geometry, material));
    scene.add(...planes);
    const right = new T.Vector3();
    const normal = new T.Vector3();
    const basis = new T.Matrix4();
    return {
      planes,
      update(time, core, sun, daylight, dusk, weather, dt) {
        const blocked = ["rain", "storm", "blizzard"].includes(weather);
        const goal = blocked ? 0 : daylight * (.085 + .09 * dusk) * (weather === "cloudy" ? .24 : 1);
        const strength = material.uniforms.strength;
        strength.value = T.MathUtils.damp(strength.value, goal, 4, dt);
        if (strength.value < .0001 && !goal) strength.value = 0;
        material.uniforms.tint.value.setHex(0xffefac).lerp(new T.Color(0xff9947), dusk);
        const scale = Math.min(2, core.distance / 240);
        right.crossVectors(sun, core.camera.position.clone().sub(core.target)).normalize();
        normal.crossVectors(right, sun);
        basis.makeBasis(right, sun, normal);
        planes.forEach((plane, i) => {
          plane.visible = strength.value > 0;
          plane.setRotationFromMatrix(basis);
          plane.scale.set((19 + i % 3 * 13) * scale, 310 * scale, 1);
          plane.position.copy(core.target).addScaledVector(right, scale * ((i - 2) * 58 + 16 * Math.sin(time * .15 + i)));
          plane.position.y += 30;
          plane.position.z -= (i % 3) * 52;
        });
      },
    };
  };
})(window.AgentpiaViewer.hd2d);
