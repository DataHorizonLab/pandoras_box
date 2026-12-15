"use strict";

(function (H) {
  const T = H.THREE;
  const COLORS = [
    [0x090f38, 0x514779], [0xb77ca8, 0xffcb97], [0x3098e7, 0xc9edff], [0x643c90, 0xffad62],
  ];

  class SkyLighting {
    constructor(scene) {
      this.fog = scene.fog = new T.FogExp2(0xffffff, .001);
      this.uniforms = {
        zenith: { value: new T.Color() },
        horizon: { value: this.fog.color },
        stars: { value: 0 },
      };
      const material = new T.ShaderMaterial({
        uniforms: this.uniforms, side: T.BackSide, depthWrite: false,
        vertexShader: `
          varying vec3 direction;
          void main(){
            direction = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
            gl_Position.z = gl_Position.w;
          }`,
        fragmentShader: `
          varying vec3 direction;
          uniform vec3 zenith, horizon;
          uniform float stars;
          void main(){
            vec3 d = normalize(direction);
            float height = smoothstep(-.11,.095,d.y);
            vec3 sky = mix(horizon,zenith,height);
            vec3 p = d * 195.;
            float seed = fract(sin(dot(floor(p),vec3(12.3,43.8,76.2))) * 43758.5);
            float point = 1.-smoothstep(.03,.26,length(fract(p)-.5));
            sky += vec3(stars * step(.89,seed) * point * smoothstep(-.075,.02,d.y));
            gl_FragColor = vec4(sky,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      this.dome = new T.Mesh(new T.SphereGeometry(5000, 48, 32), material);
      this.dome.renderOrder = -100;
      scene.add(this.dome);
      this.lamps = Array.from({ length: 6 }, () => new T.PointLight(0xff903a, 0, 105, 2));
      scene.add(...this.lamps);
    }

    update(minute, weather, roots, sun, radius) {
      const angle = (minute - 360) * Math.PI / 720;
      const elevation = Math.sin(angle);
      const day = T.MathUtils.smoothstep(elevation, -.21, .38);
      const dusk = 1 - T.MathUtils.smoothstep(Math.abs(elevation), .04, .4);
      const tint = { cloudy: 0x95a5b2, storm: 0x48536b, rain: 0x72869f, heatwave: 0xffbe58,
        snow: 0xd6e8fa, blizzard: 0xb9cde2 }[weather];
      const u = this.uniforms;
      [u.zenith.value, this.fog.color].forEach((color, i) => {
        color.setHex(COLORS[0][i]).lerp(new T.Color(COLORS[2][i]), day);
        color.lerp(new T.Color(COLORS[minute < 720 ? 1 : 3][i]), dusk);
        if (tint) color.lerp(new T.Color(tint), .68);
      });
      u.stars.value = tint ? 0 : (1 - day) * 4;
      this.density = tint ? .0021 : .00115;
      sun.position.set(-Math.cos(angle), .38 + Math.abs(elevation), -.45).multiplyScalar(radius);
      sun.color.setHex(0x9fbfff).lerp(new T.Color(0xffefd1), day).lerp(new T.Color(0xff914a), dusk);
      sun.intensity = .38 + day * (tint ? 1.15 : 3);
      const sources = [...roots.values()].filter(g => g.userData.light);
      sources.sort((a, b) => Number(b.userData.light === "fire") - Number(a.userData.light === "fire"));
      this.lamps.forEach((lamp, i) => {
        const source = sources[i];
        lamp.intensity = 0;
        if (!source) return;
        const fire = source.userData.light === "fire";
        lamp.position.copy(source.position);
        lamp.position.y += fire ? 13 : 22 * source.scale.y;
        if (!fire) lamp.position.z += 36 * source.scale.z;
        lamp.intensity = fire ? 1600 : 2200 * (1 - day);
      });
      return day;
    }
  }
  H.SkyLighting = SkyLighting;
})(window.AgentpiaViewer.hd2d);
