import * as THREE from 'three';
import { FLAT_VERT, Flipbook, flatQuad, fxMaterial, type FxElement, type Rect, setSheetElement } from './GunFx';

/**
 * Missile effects in the comic style: a trail that follows the rocket's zig-zag path and cools
 * from white-hot through yellow, orange and neon pink into black smoke, an exhaust flame, a
 * launch burst and a big explosion.
 *
 * The art is one texture sheet, public/vfx/missile_fx.png, rendered in Blender by
 * art/vfx/missile_fx.py. Each kind of effect is one draw call (all trails share one mesh).
 */

const SHEET_URL = './vfx/missile_fx.png';

/** Missile trails, flames, launch bursts and explosions take this element's colours. */
export function setMissileFxElement(element: FxElement): void {
  setSheetElement(SHEET_URL, element);
}

/** Pixel rects in the sheet. Must match the layout in art/vfx/missile_fx.py. */
const CELLS = {
  trail: [0, 0, 1024, 128] as Rect,
  flame: [
    [0, 128, 256, 128],
    [256, 128, 256, 128],
  ] as Rect[],
  launch: [0, 1, 2, 3].map((f) => [512 + f * 128, 128, 128, 128] as Rect),
  boom: [0, 1, 2, 3, 4, 5, 6, 7].map((f) => [(f % 4) * 256, 256 + Math.floor(f / 4) * 256, 256, 256] as Rect),
  smoke: [0, 1, 2, 3].map((f) => [f * 256, 768, 256, 256] as Rect),
};

// ---------------------------------------------------------------------------- flame

/** Exhaust flame size (in the missile's own units; the model is ~3 long in the game). */
const FLAME_LENGTH = 2.4;
const FLAME_WIDTH = FLAME_LENGTH * 0.5;
/** Where the flame's base is in its cell (fraction from the left). */
const FLAME_BASE_U = 0.1;
/** Where the flame starts on the missile (its tail). */
const FLAME_AT = -1.35;

let flameGeos: THREE.BufferGeometry[] | null = null;
let flameMat: THREE.ShaderMaterial | null = null;

/** A flat exhaust flame for a missile model built pointing down +Z (flames out of the back). */
export function missileFlameMesh(): THREE.Mesh {
  const z1 = FLAME_AT + FLAME_LENGTH * FLAME_BASE_U;
  flameGeos ??= CELLS.flame.map((rect) => flatQuad(rect, -FLAME_WIDTH / 2, FLAME_WIDTH / 2, z1 - FLAME_LENGTH, z1, -1));
  flameMat ??= fxMaterial(FLAT_VERT, SHEET_URL);
  const mesh = new THREE.Mesh(flameGeos[0], flameMat);
  mesh.renderOrder = 5;
  return mesh;
}

/** Call every frame: swaps between the flame drawings and jitters its length (`size`: scale). */
export function flickerFlame(mesh: THREE.Mesh, size = 1): void {
  if (flameGeos) mesh.geometry = flameGeos[(Math.random() * flameGeos.length) | 0];
  const s = (0.8 + Math.random() * 0.45) * size;
  mesh.scale.set((Math.random() < 0.5 ? -1 : 1) * size, size, s);
}

// ---------------------------------------------------------------------------- bursts

const LAUNCH = 0;
const BOOM = 1;
const SMOKE = 2;

/** Launch bursts, explosions and lingering smoke puffs. */
export class MissileBursts extends Flipbook {
  constructor(scene: THREE.Scene) {
    super(
      scene,
      SHEET_URL,
      [
        { frames: CELLS.launch, frameTime: 0.06 },
        { frames: CELLS.boom, frameTime: 0.05 },
        { frames: CELLS.smoke, frameTime: 0.11 },
      ],
      64,
      3,
    );
  }

  /** The kick at the launcher. */
  launch(p: THREE.Vector3, scale = 1): void {
    this.spawn(p, LAUNCH, 5.5 * scale);
  }

  private readonly tmp = new THREE.Vector3();

  /**
   * A missile explosion `radius` across (the blast radius), with smoke puffs around it.
   * `puffs` overrides how many (busy moments pass 0 to save overdraw).
   */
  boom(p: THREE.Vector3, radius: number, puffs = radius > 4 ? 3 : 2): void {
    this.spawn(p, BOOM, radius * 2.5);
    for (let i = 0; i < puffs; i++) {
      const a = (i / puffs) * Math.PI * 2 + Math.random() * 1.2;
      const d = radius * (0.35 + Math.random() * 0.35);
      this.tmp.set(p.x + Math.cos(a) * d, p.y + 0.5, p.z + Math.sin(a) * d);
      this.spawn(this.tmp, SMOKE, radius * (0.9 + Math.random() * 0.4), 0.16 + i * 0.06);
    }
  }
}

// ---------------------------------------------------------------------------- trails

/** Points kept per trail (a point is recorded every frame the missile moves). */
const POINTS = 40;

/** Which strip of which sheet a set of trails draws, and how fast it cools. */
export interface TrailLook {
  sheet: string;
  rect: Rect;
  /** Seconds for a point of trail to cool from white-hot to the end of the smoke. */
  life: number;
  /** How many trails can be alive at once. */
  count: number;
}

/** The missile's trail: yellow and orange, cooling into pink and black smoke. */
export const MISSILE_TRAIL: TrailLook = { sheet: SHEET_URL, rect: CELLS.trail, life: 0.85, count: 24 };
/** Don't record a new point until the missile has moved this far. */
const MIN_STEP = 0.35;

interface Trail {
  /** Positions, newest first. */
  xyz: Float32Array;
  born: Float32Array;
  /** Per-point width jitter, so the edge is irregular. */
  jit: Float32Array;
  count: number;
  /** The missile is still flying (the trail's head follows it). */
  live: boolean;
  width: number;
}

/**
 * Missile trails: ribbons through the points the missile actually flew through, so they keep
 * its zig-zag. A point's colour comes from its age (the sheet's trail strip, left to right),
 * so the trail cools behind the missile and keeps cooling after it explodes, then vanishes.
 * Ribbons turn to face the camera. All trails are one mesh and one draw call.
 */
export class MissileTrails {
  private readonly trails: Trail[] = [];
  private readonly pos: Float32Array;
  private readonly uv: Float32Array;
  private readonly geo = new THREE.BufferGeometry();
  private time = 0;
  private next = 0;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly view = new THREE.Vector3();
  private readonly u0: number;
  private readonly v0: number;
  private readonly su: number;
  private readonly sv: number;

  private readonly count: number;
  private readonly life: number;

  constructor(scene: THREE.Scene, look: TrailLook = MISSILE_TRAIL) {
    const TRAILS = (this.count = look.count);
    this.life = look.life;
    for (let i = 0; i < TRAILS; i++) {
      this.trails.push({
        xyz: new Float32Array(POINTS * 3),
        born: new Float32Array(POINTS),
        jit: new Float32Array(POINTS),
        count: 0,
        live: false,
        width: 1,
      });
    }
    const verts = TRAILS * POINTS * 2;
    this.pos = new Float32Array(verts * 3);
    this.uv = new Float32Array(verts * 2);
    const posAttr = new THREE.BufferAttribute(this.pos, 3);
    const uvAttr = new THREE.BufferAttribute(this.uv, 2);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    uvAttr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', posAttr);
    this.geo.setAttribute('uv', uvAttr);
    const index: number[] = [];
    for (let t = 0; t < TRAILS; t++) {
      for (let k = 0; k < POINTS - 1; k++) {
        const a = (t * POINTS + k) * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    this.geo.setIndex(index);
    const [x, y, w, h] = look.rect;
    this.u0 = x / 1024;
    this.v0 = 1 - (y + h) / 1024;
    this.su = w / 1024;
    this.sv = h / 1024;
    const mat = fxMaterial(FLAT_VERT, look.sheet);
    mat.uniforms.boost.value = 0.15; // only a little glow, so the yellow and orange read
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.userData.noHalo = true;
    scene.add(mesh);
  }

  /** Starts a trail at `p`; returns its id for follow() and end(). */
  start(p: THREE.Vector3, width: number): number {
    // Prefer a trail that has fully faded; otherwise take the next one round.
    let id = this.trails.findIndex((t) => !t.live && t.count === 0);
    if (id < 0) {
      id = this.next;
      this.next = (this.next + 1) % this.count;
    }
    const t = this.trails[id];
    t.count = 0;
    t.live = true;
    t.width = width;
    this.push(t, p);
    return id;
  }

  /** Moves the trail's head to the missile, recording a new point once it has moved enough. */
  follow(id: number, p: THREE.Vector3): void {
    const t = this.trails[id];
    if (!t.live) return;
    const dx = p.x - t.xyz[0];
    const dy = p.y - t.xyz[1];
    const dz = p.z - t.xyz[2];
    if (dx * dx + dy * dy + dz * dz >= MIN_STEP * MIN_STEP) this.push(t, p);
  }

  /** The missile is gone: the trail stops growing and fades out where it is. */
  end(id: number, p?: THREE.Vector3): void {
    const t = this.trails[id];
    if (p && t.live) this.push(t, p);
    t.live = false;
  }

  clear(): void {
    for (const t of this.trails) {
      t.count = 0;
      t.live = false;
    }
  }

  private push(t: Trail, p: THREE.Vector3): void {
    t.xyz.copyWithin(3, 0, (POINTS - 1) * 3);
    t.born.copyWithin(1, 0, POINTS - 1);
    t.jit.copyWithin(1, 0, POINTS - 1);
    t.xyz[0] = p.x;
    t.xyz[1] = p.y;
    t.xyz[2] = p.z;
    t.born[0] = this.time;
    t.jit[0] = 0.7 + Math.random() * 0.6;
    t.count = Math.min(POINTS, t.count + 1);
  }

  update(dt: number, camera: THREE.Vector3): void {
    this.time += dt;
    for (let ti = 0; ti < this.count; ti++) {
      const t = this.trails[ti];
      // Drop points that have finished cooling.
      while (t.count > 0 && this.time - t.born[t.count - 1] > this.life) t.count--;
      const base = ti * POINTS;
      const n = t.count;
      for (let k = 0; k < POINTS; k++) {
        const v = (base + k) * 2;
        if (n < 2) {
          // Nothing to draw: collapse every vertex onto one point.
          this.pos.fill(0, v * 3, v * 3 + 6);
          continue;
        }
        const kk = Math.min(k, n - 1); // unused slots repeat the last point (zero-area quads)
        const j = kk * 3;
        this.a.set(t.xyz[j], t.xyz[j + 1], t.xyz[j + 2]);
        // Along the trail: from the next-older point to the next-newer one.
        const jn = Math.max(0, kk - 1) * 3;
        const jo = Math.min(n - 1, kk + 1) * 3;
        this.b.set(t.xyz[jn] - t.xyz[jo], t.xyz[jn + 1] - t.xyz[jo + 1], t.xyz[jn + 2] - t.xyz[jo + 2]);
        this.view.subVectors(camera, this.a);
        this.side.crossVectors(this.b, this.view).normalize();
        const life = Math.min(1, (this.time - t.born[kk]) / this.life);
        // Cooling is slow at first, so most of the trail in flight is yellow and orange.
        const age = life ** 1.25;
        // Widest just behind the missile, then tapering away to a thin wisp at the far (oldest)
        // end, so the end near the launcher is the thinnest part.
        const taper = life < 0.1 ? 0.75 + life * 2.5 : 1 - 0.9 * ((life - 0.1) / 0.9) ** 0.7;
        const w = t.width * 1.25 * taper * t.jit[kk] * 0.5;
        this.pos[v * 3] = this.a.x + this.side.x * w;
        this.pos[v * 3 + 1] = this.a.y + this.side.y * w;
        this.pos[v * 3 + 2] = this.a.z + this.side.z * w;
        this.pos[v * 3 + 3] = this.a.x - this.side.x * w;
        this.pos[v * 3 + 4] = this.a.y - this.side.y * w;
        this.pos[v * 3 + 5] = this.a.z - this.side.z * w;
        const u = this.u0 + age * this.su * 0.98;
        this.uv[v * 2] = u;
        this.uv[v * 2 + 1] = this.v0 + this.sv;
        this.uv[v * 2 + 2] = u;
        this.uv[v * 2 + 3] = this.v0;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.uv.needsUpdate = true;
  }
}
