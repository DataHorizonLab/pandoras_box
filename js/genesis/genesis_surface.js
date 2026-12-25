"use strict";

// Cohesion-driven C->A continuous surface (fluid/nebula dome at low cohesion -> rounded plateau at high cohesion).
(function (global) {
  const G = (global.GenesisViewer = global.GenesisViewer || {});
  const HEX_R = 110;
  const SQRT3 = Math.sqrt(3);
  const DIRECTIONS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  const SIDE_STEPS = 8;
  const RINGS = 10;

  const axialToXZ = (q, r) => [HEX_R * (SQRT3 * q + SQRT3 * 0.5 * r), HEX_R * (1.5 * r)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth01 = t => {
    const x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  };

  function phaseStyle(THREE, phase = {}, mode) {
    const unit = key => clamp(Number(phase?.[key] || 0), 0, 1);
    const c = unit("cohesion");
    const m = unit("mobility");
    const e = unit("emissivity");
    const o = unit("opacity");
    const density = Math.min(1, Math.log1p(Math.max(0, phase?.energy_density || 0)) / 7);
    const height = 22 + c * 40 + density * 88;
    const color = new THREE.Color(
      0.04 + e * 1.15 + c * 0.36 + density * 0.24,
      0.11 + m * 0.52 + e * 0.42 + density * 0.34,
      0.28 + m * 0.44 + c * 0.46 - e * 0.14
    ).multiplyScalar(0.5 + o * 0.5);
    if (mode === "phase") {
      const teal = new THREE.Color(0x16ffda);
      if (c <= 0.5) color.setHex(0x251886).lerp(teal, (2 * c) ** 2);
      else color.copy(teal).lerp(new THREE.Color(0xffac24), 2 * c - 1);
    }
    return { height, color, cohesion: c, emissive: e, alpha: 0.48 + o * 0.52, mobility: m };
  }

  function layout(THREE, sites, mode) {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity, sum = 0;
    const pts = sites.map(s => {
      const [wx, wz] = axialToXZ(s.q, s.r);
      minX = Math.min(minX, wx); minZ = Math.min(minZ, wz);
      maxX = Math.max(maxX, wx); maxZ = Math.max(maxZ, wz);
      const st = phaseStyle(THREE, s.phase, mode);
      sum += st.height;
      return { s, wx, wz, st };
    });
    if (!pts.length) return { pts, cx: 0, cz: 0, midY: 20, span: 900 };
    const span = Math.max(680, Math.max(maxX - minX, maxZ - minZ) + HEX_R * 4.8);
    return { pts, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, midY: sum / pts.length, span };
  }

  function addGlow(THREE, mesh, pts) {
    const positions = [], colors = [];
    for (const { wx, wz, st } of pts) {
      if (st.emissive < 0.5) continue;
      const glow = 0.25 + (st.emissive - 0.5) * 1.5;
      positions.push(wx, st.height + 4, wz);
      colors.push(st.color.r * 0.7 + glow * 0.45, st.color.g * 0.8 + glow * 0.35, st.color.b * 0.9 + glow * 0.25);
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
          gl_PointSize = clamp(150000. / -p.z, 24., 160.);
        }`,
      fragmentShader: `
        varying vec3 lightColor;
        void main() {
          vec2 d = gl_PointCoord - .5;
          gl_FragColor = vec4(lightColor, 0.11 * exp(-5.0 * dot(d, d)));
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

  function blurCyclic(values, passes) {
    let cur = values.slice();
    const n = cur.length;
    for (let p = 0; p < passes; p++) {
      const next = new Array(n);
      for (let i = 0; i < n; i++) next[i] = 0.25 * cur[(i + n - 1) % n] + 0.5 * cur[i] + 0.25 * cur[(i + 1) % n];
      cur = next;
    }
    return cur;
  }

  // Round closed coastlines into smooth organic blobs/plateaus while sealing open hex edges & 3-cell corners.
  function perimeter(point, lookup, open) {
    const { q, r } = point.s;
    const here = [q, r].join();
    const cFactor = smooth01((point.st.cohesion - 0.25) / 0.5);
    const closedR = HEX_R * mix(0.77, 0.84, cFactor);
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
        const bridge = !nb ? 0 : cornerNb ? 1 : smooth01(1.65 - Math.abs(offset) * 3.3);
        const u = cornerNb ? clamp(Math.abs(offset) * 2, 0, 1) : 0;
        const hx = HEX_R * (SQRT3 / 2 * Math.cos(angle) - offset * Math.sin(angle));
        const hz = HEX_R * (SQRT3 / 2 * Math.sin(angle) + offset * Math.cos(angle));
        const rHex = Math.hypot(hx, hz) || 1;
        const cx = (hx / rHex) * closedR;
        const cz = (hz / rHex) * closedR;
        const dx = mix(cx, hx, bridge);
        const dz = mix(cz, hz, bridge);
        samples.push({ dx, dz, bridge, u, other: nb ? nb.st : point.st, third: cornerNb ? cornerNb.st : null });
      }
    });
    const soft = blurCyclic(samples.map(s => s.bridge), 4);
    samples.forEach((s, i) => { s.softBridge = soft[i]; });
    return samples;
  }

  function appendCell(point, samples, buffers, phase) {
    const { pos, col, indices } = buffers;
    const { wx, wz, st } = point;
    const cFactor = smooth01((st.cohesion - 0.25) / 0.5);
    const floorY = mix(0.06, 0.15, cFactor);
    const rimAlpha = mix(0.22, 0.90, cFactor);
    const center = pos.length / 3;
    pos.push(wx, st.height, wz);
    col.push(st.color.r, st.color.g, st.color.b, phase ? 1 : st.alpha);
    const n = samples.length;
    for (let ring = 1; ring <= RINGS; ring++) {
      const t = ring / RINGS;
      const smooth = smooth01(t);
      const dome = Math.pow(Math.max(0, Math.cos(t * Math.PI * 0.5)), 1.25);
      const plateau = 1 - Math.pow(t, 4.5);
      const curve = mix(dome, plateau, cFactor);
      const closedRelief = mix(floorY, 1, curve);
      const start = pos.length / 3;
      samples.forEach(({ dx, dz, bridge, softBridge, u, other, third }, i) => {
        const bEff = mix(softBridge, bridge, t * t);
        const tw = third ? (2 * u) / (3 + u) : 0;
        const oHeight = third ? mix(other.height, third.height, tw) : other.height;
        const oAlpha = third ? mix(other.alpha, third.alpha, tw) : other.alpha;
        const oColor = third ? other.color.clone().lerp(third.color, tw) : other.color;
        const blend = smooth * bridge * (0.5 + (third ? u / 6 : 0));
        const relief = mix(closedRelief, 1, bEff);
        const y = mix(st.height, oHeight, blend) * relief;
        pos.push(wx + t * dx, y, wz + t * dz);
        const light = phase ? 1 : mix(0.68, 1, relief);
        const color = st.color.clone().lerp(oColor, blend).multiplyScalar(light);
        const baseAlpha = mix(st.alpha, oAlpha, blend);
        const alpha = phase ? 1 : baseAlpha * mix(mix(rimAlpha, 1, curve), 1, bEff);
        col.push(color.r, color.g, color.b, alpha);
        const a = start + i;
        const b = start + (i + 1) % n;
        if (ring === 1) indices.push(center, b, a);
        else indices.push(a - n, b, a, a - n, b - n, b);
      });
    }
  }

  // Average normals across coincident open-edge vertices so connected terrain shades C1-smoothly.
  function smoothSeamNormals(geo) {
    if (!geo.attributes?.normal) return;
    const pos = geo.attributes.position.array;
    const norm = geo.attributes.normal.array;
    const buckets = new Map();
    for (let i = 0; i < pos.length; i += 3) {
      const key = Math.round(pos[i] + 0.13) + "," + Math.round(pos[i + 1] + 0.13) + "," + Math.round(pos[i + 2] + 0.13);
      let list = buckets.get(key);
      if (!list) buckets.set(key, (list = []));
      list.push(i);
    }
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      let nx = 0, ny = 0, nz = 0;
      for (const i of list) { nx += norm[i]; ny += norm[i + 1]; nz += norm[i + 2]; }
      const len = Math.hypot(nx, ny, nz) || 1;
      for (const i of list) { norm[i] = nx / len; norm[i + 1] = ny / len; norm[i + 2] = nz / len; }
    }
    geo.attributes.normal.needsUpdate = true;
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
    for (const point of result.pts) appendCell(point, perimeter(point, lookup, open), buffers, phase);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(buffers.pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(buffers.col, 4));
    geo.setIndex(buffers.indices);
    geo.computeVertexNormals();
    smoothSeamNormals(geo);
    const avgC = result.pts.length
      ? result.pts.reduce((acc, p) => acc + p.st.cohesion, 0) / result.pts.length : 0.5;
    const options = { vertexColors: true, side: THREE.DoubleSide };
    const material = phase ? new THREE.MeshBasicMaterial({ ...options, toneMapped: false })
      : new THREE.MeshStandardMaterial({
        ...options, transparent: true, roughness: mix(0.35, 0.78, avgC), metalness: mix(0.08, 0.02, avgC),
      });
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
