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
          float detail = 1. - smoothstep(300., 1050., vDist);
          float a = detail * sin(p.y*.66 + t*2. + sin(p.x*.17+t));
          float b = detail * sin(p.x*.36 - p.y*.21 - t*1.3);
          vec3 n = normalize(vec3(.16*b, 1., .24*a));
          vec3 eye = normalize(cameraPosition - point);
          float fresnel = pow(1. - max(dot(eye,n),0.), 3.);
          float glint = pow(max(dot(reflect(-eye,n),normalize(vec3(.25,.8,-.65))),0.),100.);
          float edge = abs(across);
          float clean = step(.9,speed);
          vec3 depth = mix(vec3(.003,.092,.14),vec3(.016,.48,.29),smoothstep(.05,1.,edge));
          vec3 c = mix(base,mix(depth,base,.32),clean)*(1.+.075*a);
          c = mix(c,vec3(.49,.82,.96),fresnel*(.06+.59*clean));
          float crest = sin(.25*p.x+t+a)+cos(.31*p.y-t+b);
          float sparkle = smoothstep(1.87,2.,crest)*detail;
          c += vec3(1.7,1.45,.94)*(glint*detail+sparkle)*clean*daylight;
          float bank = mix(smoothstep(.72,1.,edge+.085*b),1.-smoothstep(.1,1.,edge),shore);
          float falls = smoothstep(.025,.26,slope)*(.72+.28*b);
          float foam = max(bank,falls)*(.52+.16*a+.08*b);
          c = mix(c,vec3(.86,1.,.97),foam*(.24+.76*clean));
          gl_FragColor = vec4(c * mix(vec3(.09,.17,.32), vec3(1.), daylight),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  };
})(window.AgentpiaViewer.hd2d);
