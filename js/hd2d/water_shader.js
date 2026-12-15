"use strict";

(function (H) {
  const T = H.THREE;
  const P = H.palette;
  H.waterMaterial = (source, time, shore) => {
    const dirty = ["stagnant", "foul"].includes(source.water_quality);
    const key = dirty ? source.water_quality : ["sea", "canal"].includes(source.kind) ? source.kind : "clear";
    return new T.ShaderMaterial({
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        time, daylight: time.daylight || { value: 1 }, base: { value: new T.Color(P[key]) },
        speed: { value: dirty ? .18 : 1 }, shore: { value: shore ? 1 : 0 },
      },
      vertexShader: `
        varying vec3 point;
        varying float across, vDist, slope;
        void main() {
          point = (modelMatrix * vec4(position, 1.)).xyz;
          across = uv.x;
          slope = 1. - abs(normal.y);
          vDist = distance(cameraPosition, point);
          gl_Position = projectionMatrix * viewMatrix * vec4(point, 1.);
        }`,
      fragmentShader: `
        uniform float time, speed, shore, daylight;
        uniform vec3 base;
        varying vec3 point;
        varying float across, vDist, slope;
        void main() {
          float t = time * speed;
          vec2 p = point.xz;
          float detail = 1. - smoothstep(260., 980., vDist);
          float w1 = sin(p.x * .085 + p.y * .14 + t * 1.15);
          float w2 = cos(p.x * .13 - p.y * .095 - t * .9);
          float w3 = sin((p.x + p.y) * .22 + t * 1.65) * .45;
          float ripple = detail * (w1 * .45 + w2 * .35 + w3 * .2);
          vec3 n = normalize(vec3(.075 * w2 * detail, 1., .085 * w1 * detail));
          vec3 eye = normalize(cameraPosition - point);
          float fresnel = pow(1. - max(dot(eye, n), 0.), 3.2);
          float glint = pow(max(dot(reflect(-eye, n), normalize(vec3(.25, .82, -.62))), 0.), 72.);
          float edge = abs(across);
          float clean = step(.9, speed);
          vec3 deepCol = mix(vec3(.02, .16, .24), vec3(.05, .44, .39), smoothstep(.1, 1., edge));
          vec3 c = mix(base, mix(deepCol, base, .42), clean) * (1. + .045 * ripple);
          c = mix(c, vec3(.58, .86, .97), fresnel * (.08 + .46 * clean));
          float caustic = smoothstep(.62, .95, w1 * w2 + .35) * detail;
          c += vec3(1.15, 1.08, .85) * (glint * .85 * detail + caustic * .18) * clean * daylight;
          float bank = mix(smoothstep(.78, 1., edge + .06 * w2), 1. - smoothstep(.12, 1., edge), shore);
          float falls = smoothstep(.03, .28, slope) * (.55 + .25 * w2);
          float foam = max(bank * .58, falls) * (.45 + .15 * ripple);
          c = mix(c, vec3(.9, .98, .97), clamp(foam, 0., .75) * (.2 + .72 * clean));
          gl_FragColor = vec4(c * mix(vec3(.09, .17, .32), vec3(1.), daylight), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  };
})(window.AgentpiaViewer.hd2d);
