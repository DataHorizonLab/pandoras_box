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
        moon: { value: 0 }, stars: { value: 0 }, time: { value: 0 }, cover: { value: 0 },
        cloud: { value: new T.Color() }, disc: { value: new T.Vector3() },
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
          uniform float stars, time, cover, moon;
          uniform vec3 cloud, disc;
          float hashSky(vec2 p){
            vec3 a = fract(p.xyx * vec3(.1031,.103,.0973));
            a += dot(a,a.yzx+33.33);
            return fract((a.x+a.y)*a.z);
          }
          float noiseSky(vec2 p){
            vec2 i = floor(p), f = fract(p);
            f = f*f*(3.-2.*f);
            return mix(mix(hashSky(i),hashSky(i+vec2(1,0)),f.x),
                       mix(hashSky(i+vec2(0,1)),hashSky(i+1.),f.x),f.y);
          }
          void main(){
            vec3 d = normalize(direction);
            float height = smoothstep(-.06,.24,d.y);
            vec3 sky = mix(horizon,zenith,height);
            vec3 p = d * 195.;
            float seed = fract(sin(dot(floor(p),vec3(12.3,43.8,76.2))) * 43758.5);
            float point = 1.-smoothstep(.03,.26,length(fract(p)-.5));
            sky += vec3(stars * (.7+.3*sin(time*2.+seed*240.)) * step(.89,seed) * point * smoothstep(-.075,.02,d.y));
            vec3 moonDir = normalize(vec3(-.21,.047,-1.));
            float r = length(d-normalize(mix(disc,moonDir,moon)));
            vec3 glow = mix(vec3(1.,.55,.15),vec3(.56,.75,1.),moon);
            sky += glow*(4.*(1.-smoothstep(.021,.026,r))+.85*exp(-17.*r))*(1.-cover);
            vec2 q = d.xz*1.25/max(.12,d.y+.18)+vec2(time*.026,time*.007);
            float n = .55*noiseSky(q)+.27*noiseSky(q*2.1)+.13*noiseSky(q*4.3)+.05*noiseSky(q*8.7);
            float veil = smoothstep(.41,.65,n+cover*.29)*smoothstep(-.045,.035,d.y);
            sky = mix(sky,cloud*(.62+.55*n),veil*.94);
            gl_FragColor = vec4(sky,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      this.dome = new T.Mesh(new T.SphereGeometry(5000, 48, 32), material);
      this.dome.renderOrder = -100;
      scene.add(this.dome);
      this.beams = H.sunbeams(scene);
      this.lamps = Array.from({ length: 6 }, () => new T.PointLight(0xff903a, 0, 105, 2));
      scene.add(...this.lamps);
    }

    tick(time, core, dt) {
      const u = this.uniforms;
      u.time.value = time;
      this.beams.update(time, core, u.disc.value, this.day, this.dusk, this.weather, dt);
      this.lamps.forEach((lamp, i) => {
        lamp.intensity = lamp.userData.power * (1 + .06 * Math.sin(time * 8 + i) + .04 * Math.sin(time * 13 + i));
      });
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
      Object.assign(this, { day, dusk, weather });
      u.cover.value = ["cloudy", "storm", "rain", "blizzard"].includes(weather) ? .88 : 0;
      u.cloud.value.setHex(0x788daa).lerp(new T.Color(0xfff5dc), day)
        .lerp(new T.Color(minute < 720 ? 0xffb596 : 0xff7949), dusk)
        .lerp(new T.Color(0x84909a), u.cover.value);
      u.moon.value = 1 - T.MathUtils.smoothstep(elevation, -.2, 0);
      u.stars.value = tint ? 0 : u.moon.value * 4;
      this.density = tint ? .00185 : .00091;
      sun.position.set(-Math.cos(angle) * .48, .048 + Math.abs(elevation), -1).multiplyScalar(radius);
      u.disc.value.copy(sun.position).normalize();
      sun.color.setHex(0x86a6ff).lerp(new T.Color(0xffe9bf), day).lerp(new T.Color(0xff9852), dusk);
      sun.intensity = .38 + day * (tint ? 1.35 : 3.55);
      const sources = [...roots.values()].filter(g => g.userData.light);
      sources.sort((a, b) => Number(b.userData.light === "fire") - Number(a.userData.light === "fire"));
      this.lamps.forEach((lamp, i) => {
        const source = sources[i];
        lamp.intensity = lamp.userData.power = 0;
        if (!source) return;
        const fire = source.userData.light === "fire";
        lamp.position.copy(source.position);
        lamp.position.y += fire ? 13 : 22 * source.scale.y;
        if (!fire) lamp.position.z += 36 * source.scale.z;
        lamp.intensity = lamp.userData.power = fire ? 3600 - 2200 * day : 3400 * (1 - day);
      });
      return day;
    }
  }
  H.SkyLighting = SkyLighting;
})(window.AgentpiaViewer.hd2d);
