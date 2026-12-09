import * as THREE from 'three';
import { audio } from '../audio/Audio';
import type { Effects } from './Effects';
import { GUN_LOOK, RAIL_LOOK, SCATTER_LOOK, tracerGeometry, tracerMaterial, type WeaponLook } from './GunFx';
import { glow } from './materials';

interface Shot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Climbing shots stop rising at this height (enemy orbs level off at the ship's altitude). */
  ceiling: number;
  life: number;
  damage: number;
  /** Pool time when it was fired (set by the pool; tracers grow out of the barrel from it). */
  born?: number;
  /** Tracers only (set by the pool): which drawing, and its random length, width and mirroring. */
  variant?: number;
  stretch?: number;
  breadth?: number;
}

/** One visual layer of a projectile (e.g. bright core, dark outline, soft halo). */
interface Layer {
  material: THREE.Material;
  scale: number;
}

/**
 * A pool of simple straight-flying projectiles. Each visual layer is one InstancedMesh,
 * so it's a single draw call per layer no matter how many shots are on screen.
 */
class ShotPool {
  readonly shots: Shot[] = [];
  private readonly meshes: { mesh: THREE.InstancedMesh; scale: number }[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly forward = new THREE.Vector3(0, 0, 1);
  private readonly dir = new THREE.Vector3();
  private time = 0;

  constructor(
    scene: THREE.Scene,
    geo: THREE.BufferGeometry,
    private readonly max: number,
    private readonly size: THREE.Vector3,
    layers: Layer[],
    private readonly pulse = 0,
    /** Seconds over which a shot grows to full length after firing (0 = full length at once). */
    private readonly grow = 0,
    /** How many shot drawings there are (per-shot random pick; 0 = plain shots). */
    private readonly variants = 0,
  ) {
    for (const layer of layers) {
      const mesh = new THREE.InstancedMesh(geo, layer.material, max);
      mesh.count = 0;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.meshes.push({ mesh, scale: layer.scale });
    }
  }

  clear(): void {
    this.shots.length = 0;
  }

  add(shot: Shot): void {
    if (this.shots.length >= this.max) return;
    shot.born = this.time;
    if (this.variants > 0) {
      // Every shot looks a bit different: one of the drawings, its own size, maybe mirrored.
      shot.variant = (Math.random() * this.variants) | 0;
      shot.stretch = 0.8 + Math.random() * 0.45;
      shot.breadth = (0.85 + Math.random() * 0.35) * (Math.random() < 0.5 ? -1 : 1);
    }
    this.shots.push(shot);
  }

  /** Moves every shot; `hit` returns true to remove a shot. */
  update(dt: number, hit: (s: Shot) => boolean): void {
    this.time += dt;
    const list = this.shots;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.y = Math.min(s.ceiling, s.y + s.vy * dt);
      if (s.life <= 0 || hit(s)) {
        list[i] = list[list.length - 1];
        list.pop();
      }
    }
    const pulse = 1 + Math.sin(this.time * 14) * this.pulse;
    for (const { mesh, scale } of this.meshes) {
      const k = scale * pulse;
      this.s.copy(this.size).multiplyScalar(k);
      const fullLength = this.s.z;
      const fullWidth = this.s.x;
      const variants = mesh.geometry.getAttribute('aVariant') as THREE.InstancedBufferAttribute | undefined;
      for (let i = 0; i < list.length; i++) {
        const sh = list[i];
        // Point each shot along its 3D direction of travel (bullets angle down toward the ground).
        const climbing = sh.y < sh.ceiling ? sh.vy : 0;
        this.q.setFromUnitVectors(this.forward, this.dir.set(sh.vx, climbing, sh.vz).normalize());
        this.p.set(sh.x, sh.y, sh.z);
        if (this.grow > 0) {
          // A tracer starts short at the muzzle and stretches out, so its tail never trails
          // back through the ship.
          const k = Math.min(1, Math.max(0.15, (this.time - (sh.born ?? 0)) / this.grow));
          this.s.z = fullLength * k * (sh.stretch ?? 1);
          this.s.x = fullWidth * (sh.breadth ?? 1);
        }
        if (variants) variants.array[i] = sh.variant ?? 0;
        mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
      }
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (variants) variants.needsUpdate = true;
    }
  }
}

/**
 * Shortest distance between a ray (origin `o`, unit direction `d`) and a vertical segment at
 * (x, z) from height y0 to y1. Writes the closest point on the segment into `out`.
 */
export function rayToVerticalSegment(
  o: THREE.Vector3,
  d: THREE.Vector3,
  x: number,
  z: number,
  y0: number,
  y1: number,
  out: THREE.Vector3,
): number {
  // Closest approach between the ray's line and the segment's (vertical) line.
  const wx = o.x - x;
  const wz = o.z - z;
  const horiz = d.x * d.x + d.z * d.z; // 1 - d.y², how far from vertical the ray is
  let t = horiz > 1e-6 ? -(d.x * wx + d.z * wz) / horiz : 0;
  if (t < 0) t = 0;
  let y = o.y + d.y * t;
  y = Math.min(y1, Math.max(y0, y));
  // With the segment point clamped, find the ray point closest to it.
  t = Math.max(0, d.x * (x - o.x) + d.y * (y - o.y) + d.z * (z - o.z));
  out.set(x, y, z);
  const px = o.x + d.x * t - x;
  const py = o.y + d.y * t - y;
  const pz = o.z + d.z * t - z;
  return Math.sqrt(px * px + py * py + pz * pz);
}

/** Anything bullets can hit. */
export interface Hittable {
  readonly root: THREE.Object3D;
  readonly radius: number;
  /** Vertical extent bullets can hit, relative to root.position.y (e.g. a tower's gun and platform). */
  readonly hitBottom: number;
  readonly hitTop: number;
  /** Where weapons aim, relative to root.position.y (e.g. a tower's turret head). */
  readonly aimHeight: number;
  alive: boolean;
  damage(amount: number): void;
}

/** How a kind of player bullet looks and flies. */
export interface BulletStyle {
  color: string;
  /** Size of the round (width, height, length). */
  size: [number, number, number];
  speed: number;
  /** Seconds before it fizzles (speed x life = range). */
  life: number;
  /** Pierces through every enemy instead of stopping at the first. */
  pierce: boolean;
  /**
   * Drawn from a gun's effects sheet (see GunFx.ts): toon shots, muzzle flashes and hits.
   * `size` is then (width, unused, length) of the shot quad.
   */
  look?: WeaponLook;
}

export const BULLET_STYLES = {
  machinegun: { color: '#ffe27a', size: [3.4, 1, 6.5], speed: 80, life: 0.55, pierce: false, look: GUN_LOOK },
  scatter: { color: '#ffb35c', size: [2.6, 1, 5], speed: 75, life: 0.32, pierce: false, look: SCATTER_LOOK },
  rail: { color: '#9ff4ff', size: [3.6, 1, 16], speed: 150, life: 0.38, pierce: true, look: RAIL_LOOK },
} satisfies Record<string, BulletStyle>;

/**
 * One kind of player bullet (machine gun, scatter pellets, rail bolts). Each kind has its own
 * pool and look; `onHit` lets upgrades react to hits (lightning, chill, burn).
 */
export class Bullets {
  onHit?: (target: Hittable, damage: number) => void;
  private readonly pool: ShotPool;
  private readonly tmp = new THREE.Vector3();
  private readonly ray = new THREE.Vector3();
  private readonly closest = new THREE.Vector3();
  /** Which enemies each piercing bolt has already hit. */
  private readonly pierced = new WeakMap<object, Set<Hittable>>();

  constructor(
    scene: THREE.Scene,
    private readonly effects: Effects,
    private readonly style: BulletStyle = BULLET_STYLES.machinegun,
  ) {
    const size = new THREE.Vector3(...style.size);
    if (style.look) {
      // Grows to full length over the time it takes to fly its own length.
      const look = style.look;
      this.pool = new ShotPool(scene, tracerGeometry(look, 160), 160, size, [{ material: tracerMaterial(look), scale: 1 }], 0, style.size[2] / style.speed, look.shots.length);
    } else {
      const geo = new THREE.CapsuleGeometry(0.5, 1, 2, 6);
      geo.rotateX(Math.PI / 2); // long axis along +Z
      this.pool = new ShotPool(scene, geo, 160, size, [{ material: glow(style.color), scale: 1 }]);
    }
  }

  clear(): void {
    this.pool.clear();
  }

  /**
   * `dir` is a normalized 3D direction; `carry` is the ship's (x, z) velocity, added so bullets
   * don't lag behind a fast ship.
   */
  fire(from: THREE.Vector3, dir: THREE.Vector3, damage: number, carry?: THREE.Vector2): void {
    const { speed, life } = this.style;
    this.pool.add({
      x: from.x,
      y: from.y,
      z: from.z,
      vx: dir.x * speed + (carry?.x ?? 0),
      vy: dir.y * speed,
      vz: dir.z * speed + (carry?.y ?? 0),
      ceiling: Infinity,
      life,
      damage,
    });
  }

  /**
   * Hits are judged by what the player sees: a bullet hits an enemy when, on screen, it
   * passes over any part of it (a tower's gun or pillar, a drone). In 3D terms: the line from
   * the camera through the bullet comes within the enemy's radius of its vertical hit segment.
   */
  update(
    dt: number,
    targets: readonly Hittable[],
    groundY: (x: number, z: number) => number,
    camera: THREE.Vector3,
  ): void {
    this.pool.update(dt, (s) => {
      this.ray.set(s.x - camera.x, s.y - camera.y, s.z - camera.z).normalize();
      // A bullet over several enemies on screen hits the one whose centre it's closest to (so you
      // can shoot a boss's cannon or weak spot even when the bigger body overlaps it).
      let best: Hittable | null = null;
      let bestScore = Infinity;
      for (const t of targets) {
        if (!t.alive) continue;
        const tp = t.root.position;
        const hit = rayToVerticalSegment(camera, this.ray, tp.x, tp.z, tp.y + t.hitBottom, tp.y + t.hitTop, this.closest);
        if (hit < t.radius) {
          if (this.style.pierce) {
            let set = this.pierced.get(s);
            if (!set) this.pierced.set(s, (set = new Set()));
            if (set.has(t)) continue;
            set.add(t);
            if (this.onHit) this.onHit(t, s.damage);
            else t.damage(s.damage);
            if (this.style.look) this.effects.gunHit(this.closest, false, this.style.look);
            else this.effects.spark(this.closest, this.style.color, 1.6);
            continue;
          }
          const score = hit; // closest on screen to the bullet's line wins (a small part beats a big body behind it)
          if (score < bestScore) {
            bestScore = score;
            best = t;
          }
        }
      }
      if (best) {
        const tp = best.root.position;
        rayToVerticalSegment(camera, this.ray, tp.x, tp.z, tp.y + best.hitBottom, tp.y + best.hitTop, this.closest);
        if (this.onHit) this.onHit(best, s.damage);
        else best.damage(s.damage);
        if (this.style.look) this.effects.gunHit(this.closest, false, this.style.look);
        else this.effects.spark(this.closest, this.style.color, 1);
        return true;
      }
      // Bullets that reach the ground kick up a spark and stop.
      const gy = groundY(s.x, s.z);
      if (s.y < gy + 0.2) {
        this.tmp.set(s.x, gy + 0.3, s.z);
        if (this.style.look) this.effects.gunHit(this.tmp, true, this.style.look);
        else this.effects.spark(this.tmp, '#fff2b0', 0.7);
        return true;
      }
      return false;
    });
  }
}

const ORB_DAMAGE = 7;
/**
 * How close (on screen, at the ship's depth) a shot must pass to hit: the ship's body is about
 * 3.4 units across to each side (fans included), plus the shot's own glowing core.
 */
const PLAYER_HIT_RADIUS = 3.2;

/** Enemy shots: slow, glowing orbs you can see coming and dodge. */
export class EnemyShots {
  private readonly pool: ShotPool;
  private readonly tmp = new THREE.Vector3();
  private readonly ray = new THREE.Vector3();
  private readonly closest = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    private readonly effects: Effects,
  ) {
    // Bright core + thick dark outline (ink style) + faint red halo: readable on any ground colour.
    this.pool = new ShotPool(
      scene,
      new THREE.SphereGeometry(1, 12, 10),
      160,
      new THREE.Vector3(0.6, 0.6, 0.6),
      [
        {
          material: glow('#ff3d6e', {
            transparent: true,
            opacity: 0.3,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
          scale: 2,
        },
        { material: glow('#2a0014', { side: THREE.BackSide }, 1), scale: 1.4 },
        { material: glow('#fff4f7'), scale: 1 },
      ],
      0.12,
    );
  }

  clear(): void {
    this.pool.clear();
  }

  /**
   * Fires a shot along (dirX, dirZ). Shots from the ground climb steadily so they reach
   * `targetY` (the ship's altitude) after about `travel` units, then fly level.
   */
  fire(from: THREE.Vector3, dirX: number, dirZ: number, speed: number, targetY: number, travel: number, damage = ORB_DAMAGE, life = 4): void {
    audio.play('enemyShot');
    const climb = targetY - from.y;
    const vy = climb > 0 ? (climb * speed) / Math.max(travel, 6) : 0;
    this.pool.add({
      x: from.x,
      y: from.y,
      z: from.z,
      vx: dirX * speed,
      vy,
      vz: dirZ * speed,
      ceiling: Math.max(targetY, from.y),
      life,
      damage,
    });
  }

  /**
   * Hits are judged by what you see: a shot hits when, on screen, it overlaps the ship (the line
   * from the camera through the shot passes within the ship's size of its body). Each shot is
   * also checked halfway back along its last step, so fast shots can't skip past.
   */
  update(dt: number, player: Hittable & { invulnerable: number }, camera: THREE.Vector3): void {
    const p = player.root.position;
    this.pool.update(dt, (s) => {
      if (!player.alive || player.invulnerable > 0) return false;
      for (const back of [0, 0.5]) {
        this.tmp.set(s.x - s.vx * dt * back, s.y - s.vy * dt * back, s.z - s.vz * dt * back);
        this.ray.subVectors(this.tmp, camera).normalize();
        const d = rayToVerticalSegment(camera, this.ray, p.x, p.z, p.y - 0.5, p.y + 1.2, this.closest); // the ship's actual height
        if (d < PLAYER_HIT_RADIUS) {
          player.damage(s.damage);
          this.effects.spark(this.tmp.set(s.x, s.y, s.z), '#ff6b8f', 1.5);
          return true;
        }
      }
      return false;
    });
  }

}
