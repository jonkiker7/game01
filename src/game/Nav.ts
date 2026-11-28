import * as THREE from 'three';
import { addOutlines, toon } from './materials';

/**
 * Ground navigation for an arena: which parts of the rock tops a walking enemy can reach, the
 * bridges that join cut-off islands of rock to the rest, and a path toward the ship (a
 * flow field over a coarse grid, shared by every walker).
 */

/** What Nav needs from the World. */
export interface NavWorld {
  isRock(x: number, z: number, margin?: number): boolean;
  heightAt(x: number, z: number): number;
  /** Arena centre and a radius that covers it. */
  readonly navArea: { x: number; z: number; r: number };
}

export interface Bridge {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Deck height. */
  y: number;
}

const CELL = 4; // grid cell size (world units)
const BRIDGE_HALF = 4; // half the deck's width
const MAX_BRIDGE = 60; // longest gap a bridge will span
const MIN_ISLAND = 12; // cells: smaller bits of rock aren't worth a bridge

export class Nav {
  bridges: Bridge[] = [];
  private n = 0;
  private x0 = 0;
  private z0 = 0;
  /** 1 = walkable (rock top or bridge deck). */
  private walk = new Uint8Array(0);
  /** Steps to the target cell (-1 = can't get there). */
  private dist = new Int32Array(0);
  private targetCell = -1;
  private readonly queue: number[] = [];

  constructor(private readonly world: NavWorld) {}

  /**
   * Map the arena and, if `bridges` is on, bridge every sizeable island of rock to the
   * mainland. Returns the bridge meshes to add to the scene.
   */
  build(bridges: boolean): THREE.Group[] {
    const { x, z, r } = this.world.navArea;
    this.n = Math.ceil((r * 2) / CELL) + 2;
    this.x0 = x - r - CELL;
    this.z0 = z - r - CELL;
    const n = this.n;
    this.walk = new Uint8Array(n * n);
    this.dist = new Int32Array(n * n).fill(-1);
    this.targetCell = -1;
    this.bridges = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.walk[j * n + i] = this.world.isRock(this.cx(i), this.cz(j), 1) ? 1 : 0;
    if (!bridges) return [];
    const meshes: THREE.Group[] = [];
    // Join islands to the mainland one at a time (the closest first), until none are left
    // within reach.
    for (let guard = 0; guard < 12; guard++) {
      const comp = this.components();
      if (comp.sizes.length < 2) break;
      const main = comp.sizes.indexOf(Math.max(...comp.sizes));
      const link = this.closestLink(comp.id, main, comp.sizes);
      if (!link) break;
      const b = this.makeBridge(link.from, link.to);
      this.bridges.push(b);
      meshes.push(bridgeMesh(b));
      this.paint();
    }
    return meshes;
  }

  /** Is (x, z) on a bridge deck (with `margin` to spare on each side)? */
  onBridge(x: number, z: number, margin = 0): boolean {
    for (const b of this.bridges) {
      const dx = b.x1 - b.x0;
      const dz = b.z1 - b.z0;
      const len2 = dx * dx + dz * dz || 1;
      const t = ((x - b.x0) * dx + (z - b.z0) * dz) / len2;
      if (t < -0.05 || t > 1.05) continue;
      const px = b.x0 + dx * t;
      const pz = b.z0 + dz * t;
      if (Math.hypot(x - px, z - pz) <= BRIDGE_HALF - margin) return true;
    }
    return false;
  }

  /** Can a walker stand at (x, z)? */
  walkable(x: number, z: number, margin = 0): boolean {
    return this.world.isRock(x, z, margin) || this.onBridge(x, z, Math.min(margin, 1));
  }

  /** Re-aim the flow field at (x, z) (the ship): every walker heads for there. */
  setTarget(x: number, z: number): void {
    const n = this.n;
    if (!n) return;
    // The walkable cell nearest the target (the ship is often over a canyon).
    const ti = this.cell(x, z);
    let best = -1;
    let bestD = Infinity;
    const ci = Math.floor((x - this.x0) / CELL);
    const cj = Math.floor((z - this.z0) / CELL);
    for (let r = 0; r <= 12 && best < 0; r++) {
      for (let j = cj - r; j <= cj + r; j++) {
        for (let i = ci - r; i <= ci + r; i++) {
          if (i < 0 || j < 0 || i >= n || j >= n || !this.walk[j * n + i]) continue;
          const d = Math.hypot(this.cx(i) - x, this.cz(j) - z);
          if (d < bestD) {
            bestD = d;
            best = j * n + i;
          }
        }
      }
    }
    if (best < 0 || (best === this.targetCell && ti >= 0)) return;
    this.targetCell = best;
    // Breadth-first from the target over walkable cells.
    this.dist.fill(-1);
    const q = this.queue;
    q.length = 0;
    q.push(best);
    this.dist[best] = 0;
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      const i = c % n;
      const j = (c - i) / n;
      for (const [di, dj] of DIRS) {
        const a = i + di;
        const b = j + dj;
        if (a < 0 || b < 0 || a >= n || b >= n) continue;
        const k = b * n + a;
        if (!this.walk[k] || this.dist[k] >= 0) continue;
        this.dist[k] = this.dist[c] + 1;
        q.push(k);
      }
    }
  }

  /**
   * Which way to walk from (x, z) to reach the target: a unit direction, or null if there's
   * no path (or no field yet).
   */
  direction(x: number, z: number, out: THREE.Vector2): THREE.Vector2 | null {
    const n = this.n;
    const c = this.cell(x, z);
    if (c < 0) return null;
    const i = c % n;
    const j = (c - i) / n;
    let here = this.dist[c];
    // Standing just off the map (a cell that isn't walkable): use the best neighbour.
    if (here < 0) here = Infinity;
    let best = -1;
    let bestD = here;
    for (const [di, dj] of DIRS8) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= n || b >= n) continue;
      const k = b * n + a;
      const d = this.dist[k];
      if (d < 0 || d >= bestD) continue;
      // No cutting corners past the canyon's edge.
      if (di && dj && (!this.walk[j * n + a] || !this.walk[b * n + i])) continue;
      bestD = d;
      best = k;
    }
    if (best < 0) return null;
    const bi = best % n;
    const bj = (best - bi) / n;
    out.set(this.cx(bi) - x, this.cz(bj) - z);
    const len = out.length();
    return len > 0.01 ? out.multiplyScalar(1 / len) : null;
  }

  // ---- internals

  private cx(i: number): number {
    return this.x0 + (i + 0.5) * CELL;
  }
  private cz(j: number): number {
    return this.z0 + (j + 0.5) * CELL;
  }
  private cell(x: number, z: number): number {
    const i = Math.floor((x - this.x0) / CELL);
    const j = Math.floor((z - this.z0) / CELL);
    if (i < 0 || j < 0 || i >= this.n || j >= this.n) return -1;
    return j * this.n + i;
  }

  /** Label the connected areas of walkable cells. */
  private components(): { id: Int32Array; sizes: number[] } {
    const n = this.n;
    const id = new Int32Array(n * n).fill(-1);
    const sizes: number[] = [];
    const q = this.queue;
    for (let s = 0; s < n * n; s++) {
      if (!this.walk[s] || id[s] >= 0) continue;
      const label = sizes.length;
      let size = 0;
      q.length = 0;
      q.push(s);
      id[s] = label;
      for (let h = 0; h < q.length; h++) {
        const c = q[h];
        size++;
        const i = c % n;
        const j = (c - i) / n;
        for (const [di, dj] of DIRS) {
          const a = i + di;
          const b = j + dj;
          if (a < 0 || b < 0 || a >= n || b >= n) continue;
          const k = b * n + a;
          if (this.walk[k] && id[k] < 0) {
            id[k] = label;
            q.push(k);
          }
        }
      }
      sizes.push(size);
    }
    return { id, sizes };
  }

  /**
   * The shortest straight gap from any sizeable island to the mainland: spread outward from
   * the mainland across the canyons, remembering which mainland cell each step came from.
   */
  private closestLink(id: Int32Array, main: number, sizes: number[]): { from: number; to: number } | null {
    const n = this.n;
    const origin = new Int32Array(n * n).fill(-1);
    const steps = new Int32Array(n * n).fill(-1);
    const q = this.queue;
    q.length = 0;
    for (let c = 0; c < n * n; c++) {
      if (id[c] === main) {
        origin[c] = c;
        steps[c] = 0;
        q.push(c);
      }
    }
    const maxSteps = Math.ceil(MAX_BRIDGE / CELL);
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      const i = c % n;
      const j = (c - i) / n;
      for (const [di, dj] of DIRS) {
        const a = i + di;
        const b = j + dj;
        if (a < 0 || b < 0 || a >= n || b >= n) continue;
        const k = b * n + a;
        if (steps[k] >= 0) continue;
        if (this.walk[k]) {
          // Reached an island cell: a candidate if the island is big enough.
          const isl = id[k];
          if (isl !== main && sizes[isl] >= MIN_ISLAND) {
            const o = origin[c];
            const len = Math.hypot(this.cx(o % n) - this.cx(a), this.cz((o - (o % n)) / n) - this.cz(b));
            if (len <= MAX_BRIDGE && this.clearSpan(o, k)) return { from: o, to: k };
          }
          continue;
        }
        if (steps[c] + 1 > maxSteps) continue;
        // Only spread inside the arena (the canyon cells inside it).
        if (!this.inside(a, b)) continue;
        steps[k] = steps[c] + 1;
        origin[k] = origin[c];
        q.push(k);
      }
    }
    return null;
  }

  private inside(i: number, j: number): boolean {
    const { x, z, r } = this.world.navArea;
    return Math.hypot(this.cx(i) - x, this.cz(j) - z) < r;
  }

  /** A straight bridge between these cells crosses only canyon (no rock in between to clip). */
  private clearSpan(a: number, b: number): boolean {
    const n = this.n;
    const ax = this.cx(a % n);
    const az = this.cz((a - (a % n)) / n);
    const bx = this.cx(b % n);
    const bz = this.cz((b - (b % n)) / n);
    const len = Math.hypot(bx - ax, bz - az);
    return len > CELL * 1.5;
  }

  /** The deck runs a little onto the rock at each end. */
  private makeBridge(from: number, to: number): Bridge {
    const n = this.n;
    let x0 = this.cx(from % n);
    let z0 = this.cz((from - (from % n)) / n);
    let x1 = this.cx(to % n);
    let z1 = this.cz((to - (to % n)) / n);
    const len = Math.hypot(x1 - x0, z1 - z0) || 1;
    const ux = (x1 - x0) / len;
    const uz = (z1 - z0) / len;
    x0 -= ux * CELL;
    z0 -= uz * CELL;
    x1 += ux * CELL;
    z1 += uz * CELL;
    const y = Math.max(this.world.heightAt(x0, z0), this.world.heightAt(x1, z1));
    return { x0, z0, x1, z1, y };
  }

  /** Mark the cells under the bridge decks as walkable. */
  private paint(): void {
    const n = this.n;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        if (!this.walk[j * n + i] && this.onBridge(this.cx(i), this.cz(j), 1)) this.walk[j * n + i] = 1;
      }
    }
  }
}

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const DIRS8: [number, number][] = [...DIRS, [1, 1], [1, -1], [-1, 1], [-1, -1]];

let deckMat: THREE.Material | null = null;
let railMat: THREE.Material | null = null;
let trussMat: THREE.Material | null = null;

/** A plank bridge with rails and a dark truss underneath (like the convoy's). */
function bridgeMesh(b: Bridge): THREE.Group {
  deckMat ??= toon('#a98a5a');
  railMat ??= toon('#e2733a');
  trussMat ??= toon('#3a3448');
  const span = Math.hypot(b.x1 - b.x0, b.z1 - b.z0);
  const bridge = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_HALF * 2, 0.8, span), deckMat);
  deck.position.y = -0.4;
  bridge.add(deck);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, span), railMat);
    rail.position.set(side * (BRIDGE_HALF - 0.2), 1.1, 0);
    bridge.add(rail);
    for (let q = -span / 2; q <= span / 2; q += 3) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.1, 0.3), deckMat);
      post.position.set(side * (BRIDGE_HALF - 0.2), 0.55, q);
      bridge.add(post);
    }
  }
  const truss = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_HALF * 1.3, 1.6, span), trussMat);
  truss.position.y = -1.6;
  bridge.add(truss);
  bridge.position.set((b.x0 + b.x1) / 2, b.y, (b.z0 + b.z1) / 2);
  bridge.rotation.y = Math.atan2(-(b.x1 - b.x0), -(b.z1 - b.z0));
  addOutlines(bridge);
  return bridge;
}
