import * as THREE from 'three';
import { Flipbook, setSheetElement, type FxElement, type Rect } from './GunFx';
import type { TrailLook } from './MissileFx';

/**
 * Effects for the special missile weapons, made in Blender (art/vfx/ordnance_fx.py) as one
 * 1024² sheet in each element's colours (public/vfx/ordnance_fx*.png):
 *  - Swarm Rockets: a thin dashed trail of diamonds and little 4-point sparkle pops.
 *  - Cluster Bomb: spinning bomblets thrown out of the blast, each going POP.
 *  - Siege Bomb: a thick, lumpy smoke trail, a jagged ground slam and a broken shockwave ring.
 * All the sprites are one Flipbook (one draw call); each trail kind is one ribbon mesh.
 */

const SHEET_URL = './vfx/ordnance_fx.png';

export function setOrdnanceFxElement(element: FxElement): void {
  setSheetElement(SHEET_URL, element);
}

const row = (y: number, size: number, n: number, x0 = 0): Rect[] =>
  Array.from({ length: n }, (_, f) => [x0 + f * size, y, size, size] as Rect);

const CELLS = {
  swarmTrail: [0, 0, 1024, 64] as Rect,
  siegeTrail: [0, 64, 1024, 64] as Rect,
  swarmPop: row(128, 128, 4),
  bomblet: row(128, 128, 4, 512),
  clusterPop: row(256, 256, 4),
  siegeSlam: row(512, 256, 4),
  siegeRing: row(768, 256, 4),
};

export const SWARM_TRAIL: TrailLook = { sheet: SHEET_URL, rect: CELLS.swarmTrail, life: 0.5, count: 24 };
export const SIEGE_TRAIL: TrailLook = { sheet: SHEET_URL, rect: CELLS.siegeTrail, life: 1.1, count: 6 };

const SWARM_POP = 0;
const BOMBLET = 1;
const CLUSTER_POP = 2;
const SLAM = 3;
const RING = 4;

export class OrdnanceBursts extends Flipbook {
  private readonly tmp = new THREE.Vector3();
  private readonly toss = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    super(
      scene,
      SHEET_URL,
      [
        { frames: CELLS.swarmPop, frameTime: 0.045 },
        { frames: CELLS.bomblet, frameTime: 0.05, loop: true },
        { frames: CELLS.clusterPop, frameTime: 0.065 },
        { frames: CELLS.siegeSlam, frameTime: 0.08 },
        { frames: CELLS.siegeRing, frameTime: 0.07 },
      ],
      48,
      3,
      40,
    );
  }

  /** A Swarm Rocket's small sparkly pop. */
  swarmPop(p: THREE.Vector3, radius: number): void {
    this.spawn(p, SWARM_POP, radius * 2.6);
  }

  /** A Cluster bomblet going pop. */
  clusterPop(p: THREE.Vector3, radius: number): void {
    this.spawn(p, CLUSTER_POP, radius * 3);
  }

  /** The Siege Bomb's ground slam, with its shockwave ring a moment later. */
  siegeSlam(p: THREE.Vector3, radius: number): void {
    this.spawn(p, SLAM, radius * 2.7);
    this.spawn(p, RING, radius * 2.6, 0.06);
  }

  /**
   * A bomblet thrown from `from` to land at `to` in `t` seconds: a spinning sprite on a lob
   * (gravity is the book's 40 u/s²).
   */
  bomblet(from: THREE.Vector3, to: THREE.Vector3, t: number): void {
    const g = 40;
    this.toss.set((to.x - from.x) / t, (to.y - from.y) / t + 0.5 * g * t, (to.z - from.z) / t);
    this.tmp.copy(from);
    this.spawn(this.tmp, BOMBLET, 2.4, 0, this.toss, t);
  }
}
