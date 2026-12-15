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
        varying float across, vDist;
        void main() {
          point = (modelMatrix * vec4(position, 1.)).xyz;
          across = uv.x;
          vDist = distance(cameraPosition, point);
          gl_Position = projectionMatrix * viewMatrix * vec4(point, 1.);
        }`,
      fragmentShader: `
        uniform float time, speed, shore, daylight;
        uniform vec3 base;
        varying vec3 point;
        varying float across, vDist;
        void main() {
          float t = time * speed;
          vec2 p = point.xz;
          float detail = 1. - smoothstep(300., 1050., vDist);
          float a = detail * sin(p.y*.66 + t*2. + sin(p.x*.17+t));
          float b = detail * sin(p.x*.36 - p.y*.21 - t*1.3);
          vec3 n = normalize(vec3(.16*b, 1., .24*a));
          vec3 eye = normalize(cameraPosition - point);
          float fresnel = pow(1. - max(dot(eye,n),0.), 3.);
          float glint = pow(max(dot(reflect(-eye,n),normalize(vec3(.25,.8,-.65))),0.),100.);
          vec3 c = mix(base*(1.+.075*a), mix(vec3(.01,.28,.32),vec3(.12,.52,.82),fresnel), .14 + .52*fresnel);
          float foam = smoothstep(.72,1.,abs(across)+.09*b+shore);
          c += vec3(1.,.89,.62)*glint*speed*detail*.85;
          c = mix(c,vec3(.74,.95,.9),foam*(.32+.12*a));
          gl_FragColor = vec4(c * mix(vec3(.09,.17,.32), vec3(1.), daylight),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  };
})(window.AgentpiaViewer.hd2d);
