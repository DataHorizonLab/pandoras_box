"use strict";

(function (H) {
  const T = H.THREE;

  H.springPool = f => {
    const [x, y] = f.points[0];
    const radius = Math.max(9, f.width * .92);
    const points = Array.from({ length: 32 }, (_, i) => {
      const a = i * Math.PI / 16;
      return [x + radius * Math.cos(a), y + radius * Math.sin(a)];
    });
    return { source: f.source, water: true, polygon: true, points, width: radius, mouths: [f], spring: true };
  };

  function spray(group, time, radius, rising) {
    const geometry = new T.BufferGeometry();
    const dots = [];
    for (let i = 0; i < 64; i++) {
      dots.push(H.hash("drop" + i) - .5, H.hash("phase" + i), H.hash("foam" + i) - .5);
    }
    geometry.setAttribute("position", new T.Float32BufferAttribute(dots, 3));
    const material = new T.ShaderMaterial({
      uniforms: { time, radius: { value: radius }, lift: { value: rising ? 1 : 0 } },
      transparent: true, depthWrite: false,
      vertexShader: `
        uniform float time, radius, lift;
        varying float glow;
        void main() {
          float t = fract(position.y + time * mix(1.8, .48, lift));
          glow = sin(t * 3.14159);
          vec3 p = vec3(position.x, mix(glow * .21, t * .74, lift), position.z) * radius;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
          gl_PointSize = clamp(125. * radius / max(1., gl_Position.w), 1., 7.);
        }`,
      fragmentShader: `
        varying float glow;
        void main() {
          gl_FragColor = vec4(.74, 1., .97, glow * (1. - smoothstep(.12, .5, length(gl_PointCoord - .5))));
        }`,
    });
    const mist = new T.Points(geometry, material);
    geometry.boundingSphere = new T.Sphere(new T.Vector3(), radius * 1.2);
    group.add(mist);
  }

  function waterfall(grotto, time, radius, rise) {
    const sheet = new T.PlaneGeometry(1, 1, 8, 12);
    const { position, uv } = sheet.attributes;
    for (let i = 0; i < position.count; i++) {
      const travel = 1 - uv.getY(i);
      const side = uv.getX(i) - .5;
      const ripple = Math.cos(uv.getX(i) * 23 + travel * 2) * .045;
      position.setXYZ(i, radius * (travel * .58 - .48 + ripple),
        rise * (.97 - 1.04 * travel ** 2), radius * side * (.56 + .4 * travel));
    }
    const falls = H.mesh(grotto, sheet, new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { time, daylight: time.daylight || { value: 1 } },
      vertexShader: `
        varying vec2 flow;
        void main() {
          flow = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec2 flow;
        uniform float time, daylight;
        void main() {
          float streak = sin(flow.x * 56. + .6 * sin(flow.y * 9. + time * 8.));
          float pulse = cos(flow.y * 29. + streak * 2. + time * 13.);
          float foam = smoothstep(.34, 1., streak + .4 * pulse) + 1. - smoothstep(.04, .27, flow.y);
          vec3 water = mix(vec3(.08, .51, .65), vec3(.86, .99, 1.), min(1., foam));
          gl_FragColor = vec4(water * mix(.19, 1., daylight), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    falls.castShadow = false;
    spray(grotto, time, radius, false);
  }

  H.oasisFault = (parent, bounds, f, time) => {
    const [x, y] = f.points.reduce((a, b) => a[1] < b[1] ? a : b);
    const fault = new T.Group();
    fault.name = "artesian";
    parent.add(fault);
    fault.position.copy(H.toWorld(x, y + 6, f.level + 1, bounds));
    for (let i = -3; i <= 3; i++) {
      const color = [0xdb9853, 0xb46037, 0xf1b874][Math.abs(i) % 3];
      const rock = H.mesh(fault, new T.DodecahedronGeometry(1), new T.MeshStandardMaterial({ color }));
      rock.position.set(i * 10, 1, -10 - Math.abs(i % 2) * 4);
      rock.scale.set(10, 24 - Math.abs(i) * 5, 10);
      rock.rotation.set(.12, i, .35);
    }
    spray(fault, time, 15, true);
  };

  H.springRocks = (parent, bounds, f, sample, time) => {
    const [x, y] = f.points[0];
    const [u, v] = f.points[1];
    const axis = Math.atan2(v - y, u - x);
    const r = f.pool?.width ?? Math.max(9, f.width * .92);
    const level = (f.pool || f.startJoin).level + 1;
    const grotto = new T.Group();
    parent.add(grotto);
    grotto.name = "cascade";
    grotto.position.copy(H.toWorld(x - .48 * r * Math.cos(axis), y - .48 * r * Math.sin(axis), level, bounds));
    grotto.rotation.y = -axis;
    const ledge = sample(x - 1.5 * r * Math.cos(axis), y - 1.5 * r * Math.sin(axis));
    const rise = Math.max(r * 1.25, ledge - level + r * .4);
    for (const side of [-1, 0, 1]) {
      const stone = H.mesh(grotto, new T.DodecahedronGeometry(1),
        new T.MeshStandardMaterial({ color: side ? H.palette.slate : 0x38454a }));
      stone.position.set(-r * (side ? .52 : .91), rise * .26, side * r * .61);
      stone.scale.set(r * .81, rise * (side ? 1.13 : .89), r * .64);
      stone.rotation.y = side * .4;
    }
    waterfall(grotto, time, r, rise);
    function cluster(a, b, size, angle, color, height) {
      const mesh = H.mesh(parent, new T.DodecahedronGeometry(1), new T.MeshStandardMaterial({ color }));
      const floor = sample(a, b);
      const base = Math.hypot(a - x, b - y) < 2 * r ? Math.max(level - size * .4, floor) : floor;
      mesh.position.copy(H.toWorld(a, b, base + size * .18, bounds));
      mesh.scale.set(size, size * height, size * .82);
      mesh.rotation.set(.18, -angle, .23);
      return mesh;
    }
    for (const [i, scale] of [.38, .55, .72, .63, .49, .34].entries()) {
      const angle = axis + 1.13 + i * .81;
      const a = x + r * Math.cos(angle);
      const b = y + r * Math.sin(angle);
      cluster(a, b, r * scale, angle, [H.palette.slate, 0x79826a, 0x62665c][i % 3], 1.45);
      if (!(i % 2)) continue;
      const sx = a + r * .46 * Math.cos(angle + .9);
      const sy = b + r * .46 * Math.sin(angle + .9);
      for (let j = -1; j <= 1; j++) {
        const leaf = cluster(sx, sy, r * .15, angle, [0x518442, 0x85ac46, 0x699747][j + 1], j ? 2 : 2.8);
        leaf.rotation.order = "YXZ";
        leaf.rotation.z = j * .75;
        leaf.position.y += r * .1;
      }
    }
    for (let i = 11; i < f.points.length - 1; i += 13 + i % 8) {
      const [a, b] = f.points[i];
      const [c, d] = f.points[i + 1];
      if (Math.abs(sample(c, d) - sample(a, b)) < .18) continue;
      const angle = Math.atan2(d - b, c - a) + (i % 3 ? 1 : -1) * Math.PI / 2;
      const pad = f.width * (.45 + .16 * H.hash("bank" + i));
      cluster(a + pad * Math.cos(angle), b + pad * Math.sin(angle), .9 + i % 4 * .3, angle, 0x81906b, .82);
    }
  };
})(window.AgentpiaViewer.hd2d);
