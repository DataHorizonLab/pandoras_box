"use strict";

(function (H) {
  const T = H.THREE;
  H.waterMaterial = (source, time, basin = false) => {
    const dirty = ["stagnant", "foul"].includes(source.water_quality);
    const key = dirty ? source.water_quality : ["sea", "canal", "wetland"].includes(source.kind) ? source.kind : "clear";
    const calm = dirty ? .18 : source.kind === "wetland" ? .45 : 1;
    return new T.ShaderMaterial({
      side: T.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        time, daylight: time.daylight || { value: 1 }, base: { value: new T.Color(H.palette[key]) },
        speed: { value: calm }, shore: { value: basin ? 1 : 0 },
      },
      vertexShader: `
        attribute float outside;
        varying vec3 point;
        varying vec2 mask;
        varying float boundary;
        void main() {
          point = (modelMatrix * vec4(position, 1.)).xyz;
          mask = uv;
          boundary = outside;
          gl_Position = projectionMatrix * viewMatrix * vec4(point, 1.);
        }`,
      fragmentShader: `
        uniform float time, speed, shore, daylight;
        uniform vec3 base;
        varying vec3 point;
        varying vec2 mask;
        varying float boundary;
        float lattice(vec2 p) {
          vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        float valueNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(lattice(i), lattice(i + vec2(1., 0.)), f.x),
                     mix(lattice(i + vec2(0., 1.)), lattice(i + 1.), f.x), f.y);
        }
        const mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
        float fbm(vec2 p) {
          float h = .57 * valueNoise(p);
          p = turn * p * 2.07 + 13.7;
          h += .29 * valueNoise(p);
          return h + .14 * valueNoise(turn * p * 2.13 - 8.3);
        }
        void main() {
          if (shore < .5 && boundary <= -10.) discard;
          float t = time * speed;
          vec2 p = turn * point.xz * .061;
          vec2 drift = vec2(.09, -.064) * t;
          vec2 warp = vec2(valueNoise(p * .71 + drift), valueNoise(turn * p - drift + 27.));
          float wave = fbm(p + 1.48 * warp + turn * drift);
          vec3 view = cameraPosition - point;
          float detail = 1. - smoothstep(260., 980., length(view));
          vec3 n = normalize(vec3((warp.x - .5) * .22 * detail, 1., (wave - .5) * .35 * detail));
          vec3 eye = normalize(view);
          float sky = pow(1. - clamp(dot(eye, n), 0., 1.), 3.);
          float sun = max(dot(reflect(-eye, n), normalize(vec3(.25, .82, -.62))), 0.);
          float clean = step(.9, speed);
          float edge = abs(mask.x);
          float joinFade = mix(mask.y, 1., shore);
          float shallow = smoothstep(.05, .95, edge) * joinFade;
          vec3 water = mix(vec3(.011, .105, .21), vec3(.044, .54, .39), shallow);
          if (shore > .5) {
            float depth = smoothstep(.04, 1.12, mask.y);
            vec3 sand = mix(vec3(.85, .55, .19), vec3(.04, .72, .62), smoothstep(.0, .35, mask.y));
            vec3 deep = mix(vec3(.005, .074, .21), vec3(.002, .031, .087), smoothstep(1., 2.6, mask.y));
            water = mix(sand, deep, depth);
          }
          vec3 c = mix(base, water, .84 * clean) * (1. + .16 * (wave - .5));
          c = mix(c, vec3(.58, .86, .97), sky * (.08 + .38 * clean));
          c += vec3(1., .94, .76) * pow(sun, 88.) * smoothstep(.46, .78, wave) * detail * clean * daylight;
          float foam = smoothstep(.68, .96, edge) * smoothstep(.46, .8, wave) * (1. - shore);
          foam *= joinFade;
          c = mix(c, vec3(.86, .97, .95), foam * .28 * clean);
          float alpha = .9 * (1. - smoothstep(.78, 1., edge));
          if (shore > .5) alpha *= mix(.49, 1.08, smoothstep(.03, 1., mask.y));
          // Resolve the basin continuation and fading current in one pass.
          float inlet = .9 * (1. - smoothstep(.59, 1., edge));
          alpha *= smoothstep(0., .7, joinFade);
          alpha += inlet * (1. - smoothstep(0., .7, joinFade));
          if (shore < .5) alpha *= smoothstep(-10., 2., boundary);
          gl_FragColor = vec4(c * mix(vec3(.09, .17, .32), vec3(1.), daylight), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  };
})(window.AgentpiaViewer.hd2d);
