import * as THREE from 'three';
import { CFG } from './config.js';

// ---------------------------------------------------------------------------
// Merged segment geometry: ballast + sleepers + rails + side strips in a
// single vertex-colored BufferGeometry. All segments share this one geometry,
// so the whole track costs a handful of draw calls forever.
// ---------------------------------------------------------------------------

function box(arr, idx, cx, cy, cz, sx, sy, sz, color) {
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  // 8 corners
  const x0 = cx - hx, x1 = cx + hx;
  const y0 = cy - hy, y1 = cy + hy;
  const z0 = cz - hz, z1 = cz + hz;
  const r = ((color >> 16) & 255) / 255, g = ((color >> 8) & 255) / 255, b = (color & 255) / 255;
  // sRGB -> linear-ish (three r150+ handles color management; keep as-is)
  const faces = [
    // [normal axis, corners (4)]
    [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], // +z
    [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], // -z
    [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], // +x
    [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], // -x
    [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], // +y
    [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], // -y
  ];
  for (const f of faces) {
    const base = arr.pos.length / 3;
    for (const v of f) {
      arr.pos.push(v[0], v[1], v[2]);
      arr.col.push(r, g, b);
    }
    arr.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  void idx;
}

function buildSegmentGeometry() {
  const L = CFG.segLen;
  const arr = { pos: [], col: [], idx: [] };
  // ballast bed
  box(arr, 0, 0, -0.15, 0, 7.6, 0.3, L, 0x9a9186);
  // sleepers
  const n = 6;
  for (let i = 0; i < n; i++) {
    box(arr, 0, 0, 0.04, -L / 2 + (i + 0.5) * (L / n), 7.2, 0.08, 0.55, 0x7a5230);
  }
  // rails (2 per lane)
  for (let lane = 0; lane < 3; lane++) {
    const x = CFG.laneX[lane];
    box(arr, 0, x - 0.72, 0.14, 0, 0.12, 0.12, L, 0xb8bcc2);
    box(arr, 0, x + 0.72, 0.14, 0, 0.12, 0.12, L, 0xb8bcc2);
  }
  // side grounds
  box(arr, 0, -5.9, -0.05, 0, 4.4, 0.3, L, 0x7ccf5e);
  box(arr, 0, 5.9, -0.05, 0, 4.4, 0.3, L, 0x7ccf5e);
  // outer sand
  box(arr, 0, -9.6, -0.12, 0, 3.2, 0.2, L, 0xe8c78f);
  box(arr, 0, 9.6, -0.12, 0, 3.2, 0.2, L, 0xe8c78f);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(arr.pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(arr.col, 3));
  geo.setIndex(arr.idx);
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------

export class World {
  constructor(scene, models) {
    this.scene = scene;
    this.models = models;

    scene.background = new THREE.Color(CFG.sky);
    scene.fog = new THREE.Fog(CFG.fog.color, CFG.fog.near, CFG.fog.far);

    // lights
    this.hemi = new THREE.HemisphereLight(0xbfe3ff, 0xd9c79a, 1.15);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2d9, 2.2);
    this.sun.position.set(14, 24, 10);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -18; sc.right = 18; sc.top = 24; sc.bottom = -24;
    sc.near = 4; sc.far = 70;
    scene.add(this.sun);
    scene.add(this.sun.target);

    // far ground plane (static)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(500, 500),
      new THREE.MeshLambertMaterial({ color: 0xd9c78f })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.28;
    ground.receiveShadow = true;
    scene.add(ground);

    // track segments — one shared geometry
    this.segGeo = buildSegmentGeometry();
    this.segMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.segments = [];
    for (let i = 0; i < CFG.segCount; i++) {
      const m = new THREE.Mesh(this.segGeo, this.segMat);
      m.receiveShadow = true;
      m.position.z = -i * CFG.segLen + CFG.segLen / 2;
      scene.add(m);
      this.segments.push(m);
    }

    // prop pool (fixed type counts; recycled by repositioning only)
    this.props = [];
    const plan = [
      ['tree', 12], ['building_a', 8], ['building_b', 8],
      ['lamp', 7], ['fence', 7],
    ];
    for (const [name, count] of plan) {
      for (let i = 0; i < count; i++) {
        const p = models.instantiate(name);
        p.visible = false;
        scene.add(p);
        this.props.push(p);
      }
    }
    this.propCursor = 0;
    this.scatterProps();
  }

  setShadows(on) {
    this.sun.castShadow = on;
  }

  scatterProps() {
    for (const seg of this.segments) {
      this.scatterFor(seg);
    }
  }

  scatterFor(seg) {
    for (let k = 0; k < 3; k++) {
      const p = this.props[this.propCursor];
      this.propCursor = (this.propCursor + 1) % this.props.length;
      if (p.parent) p.parent.remove(p);
      p.visible = true;
      const side = Math.random() < 0.5 ? -1 : 1;
      const x = side * (6.2 + Math.random() * 2.5);
      const z = (Math.random() - 0.5) * CFG.segLen;
      p.position.set(x, 0, z);
      p.rotation.y = (Math.random() - 0.5) * 0.6 + (side < 0 ? Math.PI / 2 : -Math.PI / 2);
      const s = 0.8 + Math.random() * 0.7;
      p.scale.setScalar(s);
      seg.add(p);
    }
  }

  // Move the treadmill. Returns nothing; entities move themselves.
  update(dz) {
    const span = CFG.segCount * CFG.segLen;
    for (const seg of this.segments) {
      seg.position.z += dz;
      if (seg.position.z - CFG.segLen / 2 > CFG.despawnZ + 8) {
        seg.position.z -= span;
        // re-scatter props on recycled segment
        for (let i = seg.children.length - 1; i >= 0; i--) {
          seg.remove(seg.children[i]);
        }
        this.scatterFor(seg);
      }
    }
  }

  reset() {
    for (let i = 0; i < this.segments.length; i++) {
      const seg = this.segments[i];
      seg.position.z = -i * CFG.segLen + CFG.segLen / 2;
      for (let j = seg.children.length - 1; j >= 0; j--) seg.remove(seg.children[j]);
    }
    this.scatterProps();
  }
}