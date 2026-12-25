"use strict";

(function (global) {
  const G = (global.GenesisViewer = global.GenesisViewer || {});
  const HEX_R = 110;
  const SQRT3 = Math.sqrt(3);

  function axialToXZ(q, r) {
    return [HEX_R * (SQRT3 * q + (SQRT3 * 0.5) * r), HEX_R * (1.5 * r)];
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  const DIRECTIONS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  const SIDE_STEPS = 8;
  const RINGS = 10;
  const mix = (a, b, t) => a + (b - a) * t;

  function phaseStyle(THREE, phase = {}, mode) {
    const unit = key => clamp(Number(phase?.[key] || 0), 0, 1);
    const c = unit("cohesion");
    const m = unit("mobility");
    const e = unit("emissivity");
    const o = unit("opacity");
    const density = Math.min(1, Math.log1p(Math.max(0, phase?.energy_density || 0)) / 7);
    const height = 24 + c * 42 + density * 96;
    const color = new THREE.Color(
      0.035 + e * 1.4 + c * 0.38 + density * 0.25,
      0.09 + m * 0.55 + e * 0.45 + density * 0.32,
      0.24 + m * 0.42 + c * 0.48 - e * 0.18
    ).multiplyScalar(0.45 + o * 0.55);
    if (mode === "phase") {
      const teal = new THREE.Color(0x16ffda);
      if (c <= 0.5) color.setHex(0x251886).lerp(teal, (2 * c) ** 2);
      else color.copy(teal).lerp(new THREE.Color(0xffac24), 2 * c - 1);
    }
    return { height, color, emissive: e, alpha: 0.45 + o * 0.55, mobility: m };
  }

  function layout(THREE, sites, mode) {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    let sum = 0;
    const pts = sites.map(s => {
      const [wx, wz] = axialToXZ(s.q, s.r);
      minX = Math.min(minX, wx);
      minZ = Math.min(minZ, wz);
      maxX = Math.max(maxX, wx);
      maxZ = Math.max(maxZ, wz);
      const st = phaseStyle(THREE, s.phase, mode);
      sum += st.height;
      return { s, wx, wz, st };
    });
    if (!pts.length) return { pts, cx: 0, cz: 0, midY: 20, span: 900 };
    const span = Math.max(680, Math.max(maxX - minX, maxZ - minZ) + HEX_R * 4.8);
    return { pts, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, midY: sum / pts.length, span };
  }

  function addGlow(THREE, mesh, pts) {
    const positions = [];
    const colors = [];
    for (const { wx, wz, st } of pts) {
      if (st.emissive < 0.5) continue;
      positions.push(wx, st.height + 6, wz);
      colors.push(st.emissive, st.emissive * 0.78, st.emissive * 0.38);
    }
    if (!positions.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    mesh.add(new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 lightColor;
        void main() {
          lightColor = color;
          vec4 p = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * p;
          gl_PointSize = clamp(52000. / -p.z, 5., 64.);
        }`,
      fragmentShader: `
        varying vec3 lightColor;
        void main() {
          vec2 d = gl_PointCoord - .5;
          gl_FragColor = vec4(lightColor, 0.34 * exp(-7.5 * dot(d, d)));
        }`
    })));
  }

  function lattice(THREE, pts) {
    const geo = new THREE.CylinderGeometry(HEX_R * 0.72, HEX_R * 0.78, 1, 6);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial(), pts.length);
    pts.forEach(({ wx, wz, st }, i) => {
      const matrix = new THREE.Matrix4().makeScale(1, st.height, 1);
      mesh.setMatrixAt(i, matrix.setPosition(wx, st.height / 2, wz));
      mesh.setColorAt(i, st.color);
    });
    return mesh;
  }

  // Inset closed faces; seal open edges & fully-open 3-cell corners seamlessly without hiding real cuts.
  function perimeter(point, lookup, open) {
    const { q, r } = point.s;
    const here = [q, r].join();
    const nbs = DIRECTIONS.map(([dq, dr]) => {
      const key = [q + dq, r + dr].join();
      return open.has(here + ":" + key) ? { key, pt: lookup.get(key) } : null;
    });
    const samples = [];
    DIRECTIONS.forEach((_, side) => {
      const nb = nbs[side]?.pt;
      const prev = nbs[(side + 5) % 6];
      const next = nbs[(side + 1) % 6];
      const prevOpen = Boolean(nb && prev?.pt && open.has(nbs[side].key + ":" + prev.key));
      const nextOpen = Boolean(nb && next?.pt && open.has(nbs[side].key + ":" + next.key));
      const angle = side * Math.PI / 3;
      for (let i = 0; i < SIDE_STEPS; i++) {
        const offset = i / SIDE_STEPS - 0.5;
        const cornerNb = offset < 0 ? (prevOpen ? prev.pt : null) : (nextOpen ? next.pt : null);
        const bridge = !nb ? 0 : cornerNb ? 1 : clamp(2 - Math.abs(offset) * 4, 0, 1);
        const u = cornerNb ? clamp(Math.abs(offset) * 2, 0, 1) : 0;
        const scale = HEX_R * (0.81 + 0.19 * bridge - 0.06 * (2 * offset) ** 4 * (1 - bridge));
        const dx = scale * (SQRT3 / 2 * Math.cos(angle) - offset * Math.sin(angle));
        const dz = scale * (SQRT3 / 2 * Math.sin(angle) + offset * Math.cos(angle));
        samples.push({ dx, dz, bridge, u, other: nb ? nb.st : point.st, third: cornerNb ? cornerNb.st : null });
      }
    });
    return samples;
  }

  function appendCell(point, samples, buffers, phase) {
    const { pos, col, indices } = buffers;
    const { wx, wz, st } = point;
    const center = pos.length / 3;
    pos.push(wx, st.height, wz);
    col.push(st.color.r, st.color.g, st.color.b, phase ? 1 : st.alpha);
    const n = samples.length;
    for (let ring = 1; ring <= RINGS; ring++) {
      const t = ring / RINGS;
      const smooth = t * t * (3 - 2 * t);
      const start = pos.length / 3;
      samples.forEach(({ dx, dz, bridge, u, other, third }, i) => {
        const tw = third ? (2 * u) / (3 + u) : 0;
        const oHeight = third ? mix(other.height, third.height, tw) : other.height;
        const oAlpha = third ? mix(other.alpha, third.alpha, tw) : other.alpha;
        const oColor = third ? other.color.clone().lerp(third.color, tw) : other.color;
        const blend = smooth * bridge * (0.5 + (third ? u / 6 : 0));
        const relief = 1 - smooth * 0.82 * (1 - bridge);
        const y = mix(st.height, oHeight, blend) * relief;
        pos.push(wx + t * dx, y, wz + t * dz);
        const contour = Math.sin(y * 0.32) * (0.04 + st.mobility * 0.06) * (1 - smooth) * (1 - bridge * 0.5);
        const light = phase ? 1 : 0.48 + relief * 0.52 + contour;
        const color = st.color.clone().lerp(oColor, blend).multiplyScalar(light);
        col.push(color.r, color.g, color.b, phase ? 1 : mix(st.alpha, oAlpha, blend));
        const a = start + i;
        const b = start + (i + 1) % n;
        if (ring === 1) indices.push(center, b, a);
        else indices.push(a - n, b, a, a - n, b - n, b);
      });
    }
  }

  function buildSmoothSurface(THREE, sites, edges = [], mode = "field") {
    const result = layout(THREE, sites, mode);
    const lookup = new Map(result.pts.map(p => [[p.s.q, p.s.r].join(), p]));
    const open = new Set();
    for (const pair of edges) {
      if (!Array.isArray(pair) || pair.length !== 2) continue;
      const [a, b] = pair;
      open.add(a + ":" + b);
      open.add(b + ":" + a);
    }
    const buffers = { pos: [], col: [], indices: [] };
    const phase = mode === "phase";
    for (const point of result.pts) {
      appendCell(point, perimeter(point, lookup, open), buffers, phase);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(buffers.pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(buffers.col, 4));
    geo.setIndex(buffers.indices);
    geo.computeVertexNormals();
    const options = { vertexColors: true, side: THREE.DoubleSide };
    const material = phase ? new THREE.MeshBasicMaterial({ ...options, toneMapped: false })
      : new THREE.MeshStandardMaterial({ ...options, transparent: true, roughness: 0.65 });
    result.mesh = new THREE.Mesh(geo, material);
    if (!phase) addGlow(THREE, result.mesh, result.pts);
    return result;
  }

  function buildSurface(THREE, sites, edges, mode = "field") {
    if (mode !== "lattice") return buildSmoothSurface(THREE, sites, edges, mode);
    const result = layout(THREE, sites, mode);
    result.mesh = lattice(THREE, result.pts);
    return result;
  }

  G.surface = { HEX_R, clamp, buildSurface, buildSmoothSurface };
})(window);
