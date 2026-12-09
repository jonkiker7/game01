import * as THREE from 'three';
import type { Effects } from './Effects';
import { flickerFlame, MISSILE_TRAIL, missileFlameMesh, MissileTrails, setMissileFxElement } from './MissileFx';
import type { FxElement } from './GunFx';
import { type MissileKind, MissileModels } from './MissileModel';
import { setOrdnanceFxElement, SIEGE_TRAIL, SWARM_TRAIL } from './OrdnanceFx';
import { type Hittable, rayToVerticalSegment } from './Projectiles';
import type { World } from './World';

/** How far a missile flies for a given charge (0..1). Shared by the aim indicator. */
export const missileRange = (charge: number) => 3 + 39 * charge;
/** Blast radius and damage for a given charge. */
export const missileBlastRadius = (charge: number) => 3.5 + 3.5 * charge;
export const missileDamage = (charge: number) => 30 + 90 * charge;
/** Aim-line leeway for locking on (radians either side), and extra reach beyond the range. */
export const MISSILE_LOCK_ANGLE = 0.22;
export const MISSILE_LOCK_REACH = 4;
/** A missile explodes early if it passes within this distance of an enemy's edge (on screen). */
const PROXIMITY = 1.2;
/** Positions checked per frame, so a fast missile can't skip past a small drone between frames. */
const SUBSTEPS = 4;
/** Most legs a missile's zig-zag can have. */
const MAX_LEGS = 12;

/**
 * How each rocket kind flies and looks.
 *  - legsPer: one zig-zag leg per this many units of range; amp: weave size (x the default).
 *  - flame: exhaust flame size (0 = none); nozzle: where its nozzle is (model units, see
 *    art/models/missile.py); roll: barrel-roll speed (rad/s).
 */
const KINDS: Record<MissileKind, { legsPer: number; amp: number; flame: number; nozzle: number; roll: number }> = {
  missile: { legsPer: 5, amp: 1, flame: 1, nozzle: -1.05, roll: 9 },
  // Small darting rockets: quick, tight zig-zags.
  swarm: { legsPer: 2.6, amp: 0.55, flame: 0.6, nozzle: -0.7, roll: 16 },
  cluster: { legsPer: 5, amp: 0.9, flame: 1.1, nozzle: -1.0, roll: 6 },
  // A lobbed bomb: a lazy wobble, no motor.
  bomb: { legsPer: 8, amp: 0.5, flame: 0, nozzle: -1.2, roll: 3 },
};
/** Model scale (MissileModels draws them this much bigger than the file). */
const MODEL_SCALE = 1.35;
/** The Siege Bomb's blast is this much wider than a missile's (matches main.ts). */
const SIEGE_BLAST = 1.7;

interface Missile {
  obj: THREE.Group;
  active: boolean;
  t: number;
  duration: number;
  power: number;
  start: THREE.Vector3;
  end: THREE.Vector3;
  arc: number;
  flame: THREE.Mesh;
  /** The rocket model (rolls as it flies). */
  model: THREE.Object3D;
  /** Trail id (see MissileTrails). */
  trail: number;
  /**
   * The weave: a zig-zag of straight legs, side to side and up and down. Corner i is at
   * progress knotU[i], with offsets side[i] and up[i] (before the fade-in/out envelope).
   */
  legs: number;
  knotU: Float32Array;
  side: Float32Array;
  up: Float32Array;
  target: Hittable | null;
  /** A lobbed Siege Bomb (lands, no proximity fuse). */
  lob: boolean;
  kind: MissileKind;
}

const MISSILE_POOL = 12;

/**
 * Missiles fly in a shallow arc to the end of the aim line and explode with splash damage.
 * On the way they weave in a comic zig-zag (sharp straight legs, side to side and up and down)
 * that fades out at both ends, so they still leave the launcher cleanly and land where aimed.
 * Pooled (created once, reused) so firing never stutters on phones.
 */
export class MissileSystem {
  /** Called when a missile lands: deal damage, shake the camera, etc. */
  onExplode?: (pos: THREE.Vector3, power: number) => void;

  private readonly missiles: Missile[] = [];
  private readonly tmp = new THREE.Vector3();
  private readonly prev = new THREE.Vector3();
  private readonly sample = new THREE.Vector3();
  private readonly ray = new THREE.Vector3();
  private readonly hitPoint = new THREE.Vector3();
  /** Trails per look: missiles and cluster canisters share one; swarm and siege have their own. */
  private readonly trails: Record<MissileKind, MissileTrails>;
  /** Each kind's rockets in flight, drawn as one instanced mesh (plus its outline). */
  private readonly models: Record<MissileKind, MissileModels>;

  constructor(
    scene: THREE.Scene,
    private readonly world: World,
    private readonly effects: Effects,
  ) {
    const main = new MissileTrails(scene, MISSILE_TRAIL);
    this.trails = {
      missile: main,
      cluster: main,
      swarm: new MissileTrails(scene, SWARM_TRAIL),
      bomb: new MissileTrails(scene, SIEGE_TRAIL),
    };
    this.models = {
      missile: new MissileModels(scene, MISSILE_POOL, 'missile'),
      swarm: new MissileModels(scene, MISSILE_POOL, 'swarm'),
      cluster: new MissileModels(scene, MISSILE_POOL, 'cluster'),
      bomb: new MissileModels(scene, MISSILE_POOL, 'bomb'),
    };
    for (let i = 0; i < MISSILE_POOL; i++) {
      // Built pointing down +Z so Object3D.lookAt() aims it at its target.
      const obj = new THREE.Group();
      const model = this.models.missile.holder();
      const flame = missileFlameMesh();
      obj.add(model, flame);
      obj.visible = false;
      scene.add(obj);
      this.missiles.push({
        obj,
        active: false,
        t: 0,
        duration: 1,
        power: 0,
        start: new THREE.Vector3(),
        end: new THREE.Vector3(),
        arc: 0,
        flame,
        model,
        trail: 0,
        legs: 2,
        knotU: new Float32Array(MAX_LEGS + 1),
        side: new Float32Array(MAX_LEGS + 1),
        up: new Float32Array(MAX_LEGS + 1),
        target: null,
        lob: false,
        kind: 'missile',
      });
    }
  }

  /**
   * @param target optional locked enemy: the missile steers to it, wherever it moves.
   */
  /** Remove missiles in flight (between arenas). */
  /** Colours the missiles, their trails and explosions for the warheads' element. */
  setElement(element: FxElement): void {
    setMissileFxElement(element);
    setOrdnanceFxElement(element);
    for (const k in this.models) this.models[k as MissileKind].setElement(element);
  }

  clear(): void {
    for (const m of this.missiles) {
      m.active = false;
      m.obj.visible = false;
      m.target = null;
    }
    for (const k in this.models) {
      const kind = k as MissileKind;
      this.trails[kind].clear();
      this.models[kind].begin();
      this.models[kind].end();
    }
  }

  /** Upgrade multiplier on blast size (affects the explosion effect too). */
  radiusMul = 1;

  /**
   * `kind`: which rocket. 'bomb' is a Siege Bomb, lobbed high to land on the ground where you
   * aimed (or where the locked enemy is now; it doesn't home). Bigger, slower, and only
   * explodes when it lands.
   */
  fire(origin: THREE.Vector3, heading: number, charge: number, target: Hittable | null = null, kind: MissileKind = 'missile'): void {
    const lob = kind === 'bomb';
    const m = this.missiles.find((x) => !x.active);
    if (!m) return;
    let range = missileRange(charge);
    if (target) {
      const tx = target.root.position.x - origin.x;
      const tz = target.root.position.z - origin.z;
      heading = Math.atan2(-tx, -tz);
      range = Math.hypot(tx, tz);
    }
    const dx = -Math.sin(heading);
    const dz = -Math.cos(heading);
    m.target = target;

    m.start.set(origin.x + dx * 1.2, origin.y - 0.8, origin.z + dz * 1.2);
    const ex = origin.x + dx * range;
    const ez = origin.z + dz * range;
    // Unlocked missiles fly level along the aim line and burst in the air at its end,
    // so the line you see on screen is the path the missile takes.
    m.end.set(ex, origin.y - 0.8, ez);
    // Travel time from the full 3D distance (the ship is high above the ground).
    const dist3 = Math.hypot(range, m.start.y - m.end.y);
    m.duration = Math.max(0.2, dist3 / (90 + 50 * charge)); // faster than the ship at full speed
    m.arc = 0.3 + range * 0.03;
    m.lob = lob;
    m.kind = kind;
    const look = KINDS[kind];
    m.flame.visible = look.flame > 0;
    m.obj.scale.setScalar(lob ? 1.3 : 1);
    m.flame.position.z = (look.nozzle - KINDS.missile.nozzle) * MODEL_SCALE;
    if (lob) {
      // Up in a high arc and down onto the ground.
      m.target = null;
      m.end.set(ex, this.world.heightAt(ex, ez) + 0.5, ez);
      m.duration = 0.55 + range / 70;
      m.arc = 10 + range * 0.3;
    }
    m.power = charge;
    m.t = 0;
    this.planWeave(m, range);
    m.active = true;
    m.obj.visible = true;
    m.obj.position.copy(m.start);
    m.trail = this.trails[kind].start(m.start, lob ? 6 : kind === 'swarm' ? 2.2 : 3.4 + charge * 1.4);
    this.effects.missileLaunch(m.start, lob ? 1.5 : 1);
  }

  /**
   * Plans the zig-zag: about one leg per 5 units of range, corners at uneven spacing, swinging
   * side to side with uneven sizes, and up and down on its own pattern.
   */
  private planWeave(m: Missile, range: number): void {
    const look = KINDS[m.kind];
    const legs = Math.max(2, Math.min(MAX_LEGS, Math.round(range / look.legsPer)));
    m.legs = legs;
    const amp = Math.min(2.4, 0.6 + range * 0.05) * look.amp;
    let sideSign = Math.random() < 0.5 ? -1 : 1;
    let upSign = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i <= legs; i++) {
      const even = i / legs;
      m.knotU[i] = i === 0 || i === legs ? even : even + (Math.random() - 0.5) * (0.6 / legs);
      m.side[i] = sideSign * amp * (0.45 + Math.random() * 0.55);
      m.up[i] = upSign * amp * 0.6 * (0.3 + Math.random() * 0.7);
      sideSign = -sideSign;
      // Up and down doesn't flip every corner, so the two weaves don't line up.
      if (Math.random() < 0.7) upSign = -upSign;
    }
  }

  /**
   * @param camera camera position, for on-screen hit checks (same rule as bullets: a missile
   *   hits whatever it visually passes over).
   */
  update(dt: number, enemies: readonly Hittable[], camera: THREE.Vector3): void {
    for (const m of this.missiles) {
      if (!m.active) continue;
      this.prev.copy(m.obj.position);
      // Homing: keep the end of the flight path on the locked target.
      if (m.target?.alive) {
        const tp = m.target.root.position;
        m.end.set(tp.x, Math.max(tp.y + m.target.aimHeight, this.world.heightAt(tp.x, tp.z) + 0.3), tp.z);
      }
      m.t += dt;
      const u = Math.min(1, m.t / m.duration);
      this.pointOnPath(m, u, m.obj.position);
      this.pointOnPath(m, Math.min(1, u + 0.02), this.tmp);
      if (this.tmp.distanceToSquared(m.obj.position) > 1e-6) m.obj.lookAt(this.tmp);
      this.trails[m.kind].follow(m.trail, m.obj.position);
      const look = KINDS[m.kind];
      if (look.flame > 0) flickerFlame(m.flame, look.flame);
      // Comic barrel roll: the fins spin as it weaves.
      m.model.rotation.z += dt * look.roll;

      // Explode on the first enemy the missile flies into (or over, on screen), not just at the end.
      const hit = u > 0.03 && !m.lob ? this.findHit(this.prev, m.obj.position, enemies, camera) : null;
      if (hit) {
        this.detonate(m, this.hitPoint);
      } else if (u >= 1) {
        this.detonate(m, m.end);
      }
    }
    for (const k in this.models) this.models[k as MissileKind].begin();
    for (const m of this.missiles) if (m.active) this.models[m.kind].draw(m.model);
    for (const k in this.models) this.models[k as MissileKind].end();
    this.trails.missile.update(dt, camera);
    this.trails.swarm.update(dt, camera);
    this.trails.bomb.update(dt, camera);
  }

  /**
   * Checks the stretch the missile travelled this frame against every enemy.
   * Hits if the missile touches an enemy in 3D (e.g. a tower pillar), or if it passes over an
   * enemy's hit area on screen (the camera ray through the missile comes close to it).
   * Sets `hitPoint` to where the explosion should appear.
   */
  private findHit(
    from: THREE.Vector3,
    to: THREE.Vector3,
    enemies: readonly Hittable[],
    camera: THREE.Vector3,
  ): Hittable | null {
    for (let i = 1; i <= SUBSTEPS; i++) {
      const p = this.sample.lerpVectors(from, to, i / SUBSTEPS);
      this.ray.subVectors(p, camera).normalize();
      for (const e of enemies) {
        if (!e.alive) continue;
        const tp = e.root.position;
        const r = e.radius + PROXIMITY;
        // On screen: passes over the enemy's hit area.
        if (rayToVerticalSegment(camera, this.ray, tp.x, tp.z, tp.y + e.hitBottom, tp.y + e.hitTop, this.hitPoint) < r) {
          return e;
        }
        // In 3D: flew into any part of it (a tower's whole pillar counts).
        const ex = tp.x - p.x;
        const ez = tp.z - p.z;
        const ey = p.y - tp.y;
        if (ex * ex + ez * ez < r * r && ey > Math.min(e.hitBottom, 0) && ey < e.hitTop) {
          this.hitPoint.copy(p);
          return e;
        }
      }
    }
    return null;
  }

  private detonate(m: Missile, at: THREE.Vector3): void {
    m.active = false;
    m.obj.visible = false;
    m.target = null;
    const pos = this.tmp.copy(at);
    this.trails[m.kind].end(m.trail, pos);
    const radius = missileBlastRadius(m.power) * this.radiusMul * (m.kind === 'bomb' ? SIEGE_BLAST : 1);
    this.effects.missileExplosion(pos, radius, m.kind);
    this.onExplode?.(pos, m.power);
  }

  /** Straight line from start to end, lifted by a sine arc, plus the zig-zag weave. */
  private pointOnPath(m: Missile, u: number, out: THREE.Vector3): void {
    out.lerpVectors(m.start, m.end, u);
    out.y += Math.sin(u * Math.PI) * m.arc;
    // Which leg of the zig-zag, and how far along it (straight legs make sharp corners).
    let i = 0;
    while (i < m.legs - 1 && u > m.knotU[i + 1]) i++;
    const k = Math.min(1, Math.max(0, (u - m.knotU[i]) / (m.knotU[i + 1] - m.knotU[i] || 1)));
    const side = m.side[i] + (m.side[i + 1] - m.side[i]) * k;
    const up = m.up[i] + (m.up[i + 1] - m.up[i]) * k;
    // Fade in from the launcher and out onto the target.
    const env = Math.min(1, Math.sin(u * Math.PI) * 2.2);
    const dx = m.end.x - m.start.x;
    const dz = m.end.z - m.start.z;
    const len = Math.hypot(dx, dz) || 1;
    out.x += (-dz / len) * side * env;
    out.z += (dx / len) * side * env;
    out.y += up * env;
  }
}
