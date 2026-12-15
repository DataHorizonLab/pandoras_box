"use strict";

(function (H) {
  const T = H.THREE;
  const size = 1000;
  const levels = ["Near", "Medium", "Far", "Overview"];

  // Keep every boundary vertex even at the coarsest level. Edge cells fan
  // around an interior vertex, so adjacent levels never form T junctions.
  function triangles(w, h, stride) {
    const out = [];
    const at = (x, y) => y * (w + 1) + x;
    for (let y = 0; y < h; y += stride) {
      const bottom = Math.min(y + stride, h);
      for (let x = 0; x < w; x += stride) {
        const right = Math.min(x + stride, w);
        const a = at(x, y);
        const b = at(x, bottom);
        const c = at(right, bottom);
        const d = at(right, y);
        if (stride === 1 || (x && y && right < w && bottom < h)) {
          out.push(a, b, d, b, c, d);
          continue;
        }
        const edge = [a];
        if (!x) for (let j = y + 1; j < bottom; j++) edge.push(at(x, j));
        edge.push(b);
        if (bottom === h) for (let i = x + 1; i < right; i++) edge.push(at(i, bottom));
        edge.push(c);
        if (right === w) for (let j = bottom - 1; j > y; j--) edge.push(at(right, j));
        edge.push(d);
        if (!y) for (let i = right - 1; i > x; i--) edge.push(at(i, y));
        const center = at((x + right) >> 1, (y + bottom) >> 1);
        for (let i = 0; i < edge.length; i++) out.push(center, edge[i], edge[(i + 1) % edge.length]);
      }
    }
    return new T.Uint16BufferAttribute(out, 1);
  }

  function slice(field, x, y, w, h) {
    const geometry = new T.BufferGeometry();
    for (const [name, attr] of Object.entries(field.geometry.attributes)) {
      const row = (w + 1) * attr.itemSize;
      const data = new Float32Array(row * (h + 1));
      for (let j = 0; j <= h; j++) {
        const offset = ((y + j) * (field.nx + 1) + x) * attr.itemSize;
        data.set(attr.array.subarray(offset, offset + row), j * row);
      }
      geometry.setAttribute(name, new T.BufferAttribute(data, attr.itemSize));
    }
    geometry.computeBoundingBox();
    return geometry;
  }

  class ChunkManager {
    constructor(bounds, regions) {
      this.bounds = bounds;
      this.regions = regions;
      this.columns = Math.ceil(bounds.w / size);
      this.chunks = [];
      this.frustum = new T.Frustum();
      this.matrix = new T.Matrix4();
    }

    build(root, field) {
      const material = H.groundMaterial(this.bounds);
      const indices = new Map();
      const cells = size / field.step;
      for (let y = 0; y < field.ny; y += cells) {
        for (let x = 0; x < field.nx; x += cells) {
          const w = Math.min(cells, field.nx - x);
          const h = Math.min(cells, field.ny - y);
          const key = [w, h].join();
          if (!indices.has(key)) {
            const strides = [1, 2, 4, 10].map(s => w % s || h % s ? 1 : s);
            indices.set(key, strides.map(s => triangles(w, h, s)));
          }
          const group = new T.Group();
          root.add(group);
          const geometry = slice(field, x, y, w, h);
          const land = H.mesh(group, geometry, material);
          land.castShadow = false;
          const variants = indices.get(key).map(index => {
            const g = new T.BufferGeometry();
            for (const [name, attr] of Object.entries(geometry.attributes)) g.setAttribute(name, attr);
            return g.setIndex(index);
          });
          land.geometry = variants[0];
          land.userData.variants = variants;
          const box = geometry.boundingBox.clone().expandByVector(new T.Vector3(45, 125, 45));
          const flora = new T.Group();
          group.add(flora);
          this.chunks.push({ group, box, land, flora, variants, level: "Near" });
        }
      }
      field.geometry.dispose();
    }

    owner({ x, y }) {
      const { minX, minY, maxX, maxY } = this.bounds;
      if (x < minX || x >= maxX || y < minY || y >= maxY) return;
      return this.chunks[Math.floor((y - minY) / size) * this.columns + Math.floor((x - minX) / size)];
    }

    update(camera) {
      this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const chunk of this.chunks) {
        chunk.group.visible = this.frustum.intersectsBox(chunk.box);
        if (!chunk.group.visible) continue;
        const distance = chunk.box.distanceToPoint(camera.position);
        const i = distance < 950 ? 0 : distance < 2100 ? 1 : distance < 3800 ? 2 : 3;
        chunk.level = levels[i];
        chunk.land.geometry = chunk.variants[i];
        chunk.flora.visible = i < 3;
        for (const batch of chunk.flora.children) batch.visible = i <= batch.userData.maxLevel;
      }
    }
  }
  H.ChunkManager = ChunkManager;
  H.largeWorld = ({ w, h }) => w > 2200 || h > 1600;
})(window.AgentpiaViewer.hd2d);
