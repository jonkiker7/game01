import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ArenaShape } from './ArenaShape';
import { glow, toon } from './materials';
import { mulberry32, smoothstep } from './math';

/**
 * The cyberpunk city planet (a prototype). Instead of canyons cut into rock, the "canyons" are
 * streets between skyscrapers: their walls are building sides covered in windows, neon strips
 * and signs, the ground you fly over is rooftops, and the streets themselves are so far down
 * you never see them, only flying cars streaming through the gloom. Taller towers wall in the
 * arena.
 *
 * The streets are a grid: STREET-wide every GRID units. A street segment is open unless it
 * would cut through where you arrive, the arena's middle, or its edge; outside the arena it's
 * all buildings. Each block is split into four buildings of slightly different heights.
 *
 * Cheap on a phone: the buildings are one merged mesh for the walls (a small shader paints the
 * windows and neon from the world position, no textures) and one for the rooftops; rooftop
 * props are instanced; the cars are one instanced mesh moved on the CPU.
 */

export const CITY_GRID = 60;
export const CITY_STREET = 18;
/** Buildings: each block is split into 2×2 of these. */
const PIECE = CITY_GRID / 2;
/** How far down the building walls go (the streets are never seen). */
const DEEP = 260;
/** The mesher's cell size (divides the street edges and building edges). */
const CELL = 3;
/** The low wall around each roof's edge. */
const PARAPET = 0.8;

/** What the city needs from the World. */
export interface CityHost {
  ox: number;
  oz: number;
  seed: number;
  shape: ArenaShape;
  group: THREE.Group;
  baseHeight(x: number, z: number): number;
  darkAt(x: number, z: number): number;
  region(): { x0: number; z0: number; x1: number; z1: number };
}

function hash2(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Can a street segment (or crossing) at (x, z) be open, or must it be built over? */
function openSpot(w: CityHost, x: number, z: number): boolean {
  const sh = w.shape;
  if (sh.depth(x, z) < 12) return false; // the arena's edge, and everything outside
  if (Math.hypot(x - sh.entry.x, z - sh.entry.z) < 26) return false; // where you fly in
  if (Math.hypot(x - sh.center.x, z - sh.center.z) < 30) return false; // the middle (missions)
  return true;
}

/** Is (x, z) down in a street (open air between buildings)? */
export function cityStreet(w: CityHost, x: number, z: number): boolean {
  const gx = x + w.ox;
  const gz = z + w.oz;
  const k = Math.round(gx / CITY_GRID);
  const j = Math.round(gz / CITY_GRID);
  const inV = Math.abs(gx - k * CITY_GRID) < CITY_STREET / 2;
  const inH = Math.abs(gz - j * CITY_GRID) < CITY_STREET / 2;
  if (!inV && !inH) return false;
  // Back to world coordinates for a grid point.
  const wx = (gxv: number) => gxv - w.ox;
  const wz = (gzv: number) => gzv - w.oz;
  const segV = (kk: number, jj: number) => openSpot(w, wx(kk * CITY_GRID), wz((jj + 0.5) * CITY_GRID));
  const segH = (kk: number, jj: number) => openSpot(w, wx((kk + 0.5) * CITY_GRID), wz(jj * CITY_GRID));
  if (inV && inH) {
    // A crossing: open if any of its four streets is.
    return segV(k, j) || segV(k, j - 1) || segH(k, j) || segH(k - 1, j);
  }
  if (inV) return segV(k, Math.floor(gz / CITY_GRID));
  return segH(Math.floor(gx / CITY_GRID), j);
}

/** A building's roof height (the "ground" at (x, z) on the rooftops). */
export function cityHeight(w: CityHost, x: number, z: number): number {
  const pi = Math.floor((x + w.ox) / PIECE);
  const pj = Math.floor((z + w.oz) / PIECE);
  const cx = (pi + 0.5) * PIECE - w.ox;
  const cz = (pj + 0.5) * PIECE - w.oz;
  const base = w.baseHeight(cx, cz) * 0.5;
  const r = hash2(pi, pj);
  const out = -w.shape.depth(cx, cz);
  if (out > 0) {
    // Taller towers around the arena: lower on the camera's (south) side, so they never hide
    // the play area, rising beyond.
    const k = Math.min(1, out / 38);
    return base + (6 + k * 26 + r * 10) * nearSide(w.shape, cz);
  }
  return base + [0, 1.5, 3][Math.floor(r * 3)];
}

/** A building's random seed (which windows are lit, whether it has a neon strip or a sign). */
function pieceSeed(w: CityHost, x: number, z: number): number {
  return hash2(Math.floor((x + w.ox) / PIECE) + 17, Math.floor((z + w.oz) / PIECE) - 31);
}

function nearSide(shape: ArenaShape, z: number): number {
  const t = (z - shape.center.z) / Math.max(1, shape.radius);
  return 1.35 - 0.95 * smoothstep(-0.2, 0.7, t);
}

// ---------------------------------------------------------------- the buildings

/** The building walls: dark facades with windows (some lit), neon strips and signs, fading into the depths. */
function wallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute vec3 info; // roof height, building seed, darkness (outside the arena)
      varying vec3 vPos;
      varying vec3 vN;
      varying vec3 vInfo;
      void main() {
        vPos = position;
        vN = normal;
        vInfo = info;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vPos;
      varying vec3 vN;
      varying vec3 vInfo;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        float u = abs(vN.x) > 0.5 ? vPos.z : vPos.x;
        float v = vPos.y;
        float roof = vInfo.x;
        float seed = vInfo.y;
        float dark = vInfo.z;
        // Windows: a grid of panes, some lit (warm, cyan or magenta), the rest dim glass.
        vec2 g = vec2(u / 3.2, v / 4.2);
        vec2 cell = floor(g);
        vec2 f = fract(g);
        float pane = step(0.14, f.x) * step(f.x, 0.86) * step(0.2, f.y) * step(f.y, 0.78);
        // Whole runs of a floor's windows are lit together (offices), with the odd one on its own.
        float r = h(vec2(floor(cell.x / 4.0), cell.y) + seed * 13.7);
        float lit = max(step(r, 0.22 + 0.2 * fract(seed * 7.3)), step(h(cell + seed), 0.06));
        vec3 warm = vec3(1.0, 0.72, 0.42);
        vec3 cyan = vec3(0.2, 0.9, 1.0);
        vec3 mag = vec3(1.0, 0.25, 0.85);
        vec3 wc = r < 0.06 ? cyan : (r < 0.11 ? mag : warm);
        vec3 col = vec3(0.05, 0.045, 0.1) * (0.75 + 0.5 * h(vec2(cell.x, seed)));
        col += pane * (lit * wc * 0.8 + (1.0 - lit) * vec3(0.05, 0.06, 0.12));
        float d = roof - v;
        // The parapet (the low wall round the roof's edge): plain and a little lighter.
        if (d < 0.0) {
          gl_FragColor = vec4(vec3(0.2, 0.21, 0.32) * (1.0 - dark), 1.0);
          #include <colorspace_fragment>
          return;
        }
        // A neon strip just under the roof edge (on about half the buildings).
        vec3 neon = fract(seed * 5.7) < 0.5 ? mag : cyan;
        col = mix(col, neon * 1.9, step(fract(seed * 3.1), 0.55) * step(0.5, d) * step(d, 1.2));
        // Tall vertical signs every so often, in blocks like letters.
        float su = abs(fract(u / 23.0 + seed) - 0.5) * 23.0;
        float sign = step(fract(seed * 9.1), 0.45) * step(su, 0.9) * step(3.0, d) * step(d, 16.0) * step(0.3, fract(v * 0.55));
        col = mix(col, (fract(seed * 2.3) < 0.5 ? cyan : mag) * 1.8, sign);
        // Down into the depths it fades to darkness (the streets are never seen).
        col *= smoothstep(-95.0, -4.0, v) * (1.0 - dark);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Build the city: walls and rooftops (merged meshes) over the whole ground region. */
export function buildCity(w: CityHost, street: (x: number, z: number) => boolean, height: (x: number, z: number) => number): void {
  const reg = w.region();
  const nx = Math.ceil((reg.x1 - reg.x0) / CELL);
  const nz = Math.ceil((reg.z1 - reg.z0) / CELL);
  // Snap the grid to multiples of CELL in grid coordinates, so walls land on street edges.
  const x0 = Math.floor((reg.x0 + w.ox) / CELL) * CELL - w.ox;
  const z0 = Math.floor((reg.z0 + w.oz) / CELL) * CELL - w.oz;
  const solid = new Uint8Array(nx * nz);
  const top = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * CELL;
      const z = z0 + (j + 0.5) * CELL;
      const s = street(x, z) ? 0 : 1;
      solid[j * nx + i] = s;
      top[j * nx + i] = s ? height(x, z) : -DEEP;
    }
  }
  const wallPos: number[] = [];
  const wallNorm: number[] = [];
  const wallInfo: number[] = [];
  const roofPos: number[] = [];
  const roofCol: number[] = [];
  const roofColors = ['#262b40', '#2e3450', '#22263a', '#352f4c', '#2a3346'].map((c) => new THREE.Color(c));
  const col = new THREE.Color();

  // A wall quad between (ax, az) and (bx, bz), from y0 up to y1, facing (nX, nZ).
  const wall = (ax: number, az: number, bx: number, bz: number, y0: number, y1: number, nX: number, nZ: number, roof: number, seed: number, dark: number) => {
    // (Drawn double-sided, so the winding doesn't matter.)
    wallPos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
    for (let k = 0; k < 6; k++) {
      wallNorm.push(nX, 0, nZ);
      wallInfo.push(roof, seed, dark);
    }
  };

  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const id = j * nx + i;
      if (!solid[id]) continue;
      const x = x0 + i * CELL;
      const z = z0 + j * CELL;
      const cx = x + CELL / 2;
      const cz = z + CELL / 2;
      const h = top[id];
      const seed = pieceSeed(w, cx, cz);
      const dark = w.darkAt(cx, cz);
      // Walls wherever the neighbour is a street (all the way down) or a lower roof.
      const sides: [number, number, number, number, number, number, number][] = [
        [i - 1, j, x, z + CELL, x, z, -1],
        [i + 1, j, x + CELL, z, x + CELL, z + CELL, 1],
        [i, j - 1, x, z, x + CELL, z, -2],
        [i, j + 1, x + CELL, z + CELL, x, z + CELL, 2],
      ];
      for (const [ni, nj, ax, az, bx, bz, dir] of sides) {
        const inside = ni >= 0 && nj >= 0 && ni < nx && nj < nz;
        const low = inside ? top[nj * nx + ni] : -DEEP;
        if (low >= h - 0.01) continue;
        const nX = dir === -1 ? -1 : dir === 1 ? 1 : 0;
        const nZ = dir === -2 ? -1 : dir === 2 ? 1 : 0;
        wall(ax, az, bx, bz, low, h + PARAPET, nX, nZ, h, seed, dark);
      }
    }
    // Rooftops: runs of cells in this row at the same height become one strip.
    let i = 0;
    while (i < nx) {
      const id = j * nx + i;
      if (!solid[id]) {
        i++;
        continue;
      }
      const h = top[id];
      let e = i + 1;
      while (e < nx && solid[j * nx + e] && Math.abs(top[j * nx + e] - h) < 0.01) e++;
      const xa = x0 + i * CELL;
      const xb = x0 + e * CELL;
      const za = z0 + j * CELL;
      const zb = za + CELL;
      roofPos.push(xa, h, za, xa, h, zb, xb, h, zb, xa, h, za, xb, h, zb, xb, h, za);
      const cx = xa + CELL / 2;
      const cz = za + CELL / 2;
      col.copy(roofColors[Math.floor(pieceSeed(w, cx, cz) * roofColors.length)]).multiplyScalar(1 - w.darkAt(cx, cz));
      for (let k = 0; k < 6; k++) roofCol.push(col.r, col.g, col.b);
      i = e;
    }
  }

  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
  wallGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wallNorm, 3));
  wallGeo.setAttribute('info', new THREE.Float32BufferAttribute(wallInfo, 3));
  const walls = new THREE.Mesh(wallGeo, wallMaterial());
  (walls.material as THREE.ShaderMaterial).side = THREE.DoubleSide;
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofPos, 3));
  roofGeo.setAttribute('color', new THREE.Float32BufferAttribute(roofCol, 3));
  roofGeo.computeVertexNormals();
  const roofs = new THREE.Mesh(roofGeo, toon('#ffffff', { vertexColors: true }));
  for (const m of [walls, roofs]) {
    m.userData.noCast = true;
    m.userData.noOutline = true;
    m.userData.isGround = true;
    w.group.add(m);
  }
}

// ---------------------------------------------------------------- rooftop props

type Place = (rand: () => number) => { x: number; z: number };
type Instancer = (parts: { geo: THREE.BufferGeometry; mat: THREE.Material; colors?: string[]; outline?: boolean }[], matrices: THREE.Matrix4[], seed: number) => void;
type Matrix = (x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz: number) => THREE.Matrix4;

/** Air-conditioning units, antennas, water towers, satellite dishes and glowing billboards. */
export function buildRooftops(w: CityHost, place: Place, per: (n: number) => number, height: (x: number, z: number) => number, instanced: Instancer, matrix: Matrix): void {
  const rand = mulberry32(w.seed * 23 + 401);
  const at = (count: number, scale: [number, number]) => {
    const m: THREE.Matrix4[] = [];
    for (let i = 0; i < count; i++) {
      const { x, z } = place(rand);
      const s = scale[0] + rand() * (scale[1] - scale[0]);
      m.push(matrix(x, height(x, z), z, Math.floor(rand() * 4) * (Math.PI / 2), s, s, s));
    }
    return m;
  };
  const metal = ['#4a5068', '#3d4258', '#565c74'];

  // AC units: a box with a round fan on top.
  const acBody = new THREE.BoxGeometry(2.6, 1.4, 2.6).translate(0, 0.7, 0);
  const acFan = new THREE.CylinderGeometry(0.9, 0.9, 0.2, 12).translate(0, 1.5, 0);
  instanced(
    [
      { geo: acBody, mat: toon('#ffffff'), colors: metal },
      { geo: acFan, mat: toon('#1c1f2c'), outline: false },
    ],
    at(per(1300), [0.8, 1.3]),
    411,
  );

  // Antennas: a thin mast with a red light on top.
  const mast = new THREE.CylinderGeometry(0.12, 0.2, 9, 5).translate(0, 4.5, 0);
  const tip = new THREE.SphereGeometry(0.35, 8, 6).translate(0, 9.1, 0);
  instanced(
    [
      { geo: mast, mat: toon('#ffffff'), colors: metal, outline: false },
      { geo: tip, mat: glow('#ff3344', {}, 1.8), outline: false },
    ],
    at(per(500), [0.7, 1.2]),
    421,
  );

  // Water towers: a tank on legs with a pointed lid.
  const tank = new THREE.CylinderGeometry(1.6, 1.6, 2.6, 12).translate(0, 3.3, 0);
  const lid = new THREE.ConeGeometry(1.8, 1.2, 12).translate(0, 5.2, 0);
  const legs = mergeGeometries([-1, 1].flatMap((a) => [-1, 1].map((b) => new THREE.CylinderGeometry(0.12, 0.12, 2.2, 4).translate(a * 1.1, 1.1, b * 1.1))));
  instanced(
    [
      { geo: mergeGeometries([tank, lid]), mat: toon('#ffffff'), colors: ['#5a4a46', '#4c3f3c', '#64534c'] },
      { geo: legs, mat: toon('#2a2a33'), outline: false },
    ],
    at(per(200), [0.9, 1.2]),
    431,
  );

  // Satellite dishes: a tilted bowl on a short post.
  const bowl = new THREE.SphereGeometry(1.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 3).rotateX(-0.9).translate(0, 2.1, 0);
  const post = new THREE.CylinderGeometry(0.15, 0.2, 1.8, 5).translate(0, 0.9, 0);
  instanced(
    [
      { geo: bowl, mat: toon('#ffffff', { side: THREE.DoubleSide }), colors: ['#c8cede', '#aab2c6'] },
      { geo: post, mat: toon('#3a3f52'), outline: false },
    ],
    at(per(330), [0.8, 1.3]),
    441,
  );

  // Billboards: a frame on legs with a glowing magenta or cyan screen.
  const frame = mergeGeometries([
    new THREE.BoxGeometry(7, 3.6, 0.4).translate(0, 4.6, 0),
    new THREE.BoxGeometry(0.3, 3, 0.3).translate(-2.6, 1.5, 0),
    new THREE.BoxGeometry(0.3, 3, 0.3).translate(2.6, 1.5, 0),
  ]);
  const screen = new THREE.PlaneGeometry(6.4, 3).translate(0, 4.6, 0.22);
  const screenBack = new THREE.PlaneGeometry(6.4, 3).rotateY(Math.PI).translate(0, 4.6, -0.22);
  instanced(
    [
      { geo: frame, mat: toon('#22243a') },
      { geo: mergeGeometries([screen, screenBack]), mat: glow('#ffffff', {}, 1.7), colors: ['#ff3fd8', '#2fe6ff', '#ff3fd8', '#2fe6ff', '#ffd23f'], outline: false },
    ],
    at(per(260), [0.8, 1.2]),
    451,
  );
}

// ---------------------------------------------------------------- flying cars

interface Car {
  x: number;
  y: number;
  z: number;
  /** Along x (true) or z. */
  alongX: boolean;
  speed: number;
}

/** Flying cars streaming along the streets far below, in lanes at different depths. */
export class CityTraffic {
  private readonly cars: Car[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3(1, 1, 1);
  private readonly lo: number;
  private readonly hi: number;
  private readonly loZ: number;
  private readonly hiZ: number;

  constructor(w: CityHost) {
    const reg = w.region();
    this.lo = reg.x0;
    this.hi = reg.x1;
    this.loZ = reg.z0;
    this.hiZ = reg.z1;
    const rand = mulberry32(w.seed * 29 + 501);
    // Every street line crossing the region gets a few lanes of traffic.
    for (const alongX of [true, false]) {
      const a0 = alongX ? reg.z0 : reg.x0;
      const a1 = alongX ? reg.z1 : reg.x1;
      const off = alongX ? w.oz : w.ox;
      for (let k = Math.ceil((a0 + off) / CITY_GRID); k * CITY_GRID - off < a1; k++) {
        const line = k * CITY_GRID - off;
        for (let n = 0; n < 9; n++) {
          const lane = (rand() - 0.5) * (CITY_STREET - 5);
          const b0 = alongX ? reg.x0 : reg.z0;
          const b1 = alongX ? reg.x1 : reg.z1;
          const t = b0 + rand() * (b1 - b0);
          const y = -6 - rand() * 40;
          const speed = (14 + rand() * 26) * (lane > 0 ? 1 : -1);
          this.cars.push(alongX ? { x: t, y, z: line + lane, alongX, speed } : { x: line + lane, y, z: t, alongX, speed });
        }
      }
    }
    // A sleek glowing car: a long body with bright ends (the colour is per car).
    const body = new THREE.CapsuleGeometry(0.5, 2.2, 2, 6).rotateZ(Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(body, glow('#ffffff', {}, 1.6), this.cars.length);
    const colors = ['#ff3fd8', '#2fe6ff', '#ffe0a0', '#ff5050', '#2fe6ff'].map((c) => new THREE.Color(c));
    this.cars.forEach((_, i) => this.mesh.setColorAt(i, colors[Math.floor(rand() * colors.length)]));
    this.mesh.userData.noCast = true;
    this.mesh.userData.noOutline = true;
    this.mesh.frustumCulled = false;
    w.group.add(this.mesh);
    this.update(0);
  }

  update(dt: number): void {
    this.cars.forEach((c, i) => {
      if (c.alongX) {
        c.x += c.speed * dt;
        if (c.x > this.hi) c.x = this.lo;
        if (c.x < this.lo) c.x = this.hi;
      } else {
        c.z += c.speed * dt;
        if (c.z > this.hiZ) c.z = this.loZ;
        if (c.z < this.loZ) c.z = this.hiZ;
      }
      this.q.setFromAxisAngle(this.up, c.alongX ? 0 : Math.PI / 2);
      this.m.compose(this.v.set(c.x, c.y, c.z), this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
