import { CAMERA_DISTANCE } from './CameraRig';
import * as THREE from 'three';
import type { Effects } from './Effects';
import {
  ATTACK_RANGE,
  type Ctx,
  Enemy,
  ENEMY_COLORS, ENEMY_GLOW,
  FLYER_SCALE,
  ROOTED_ATTACKS,
  type Species,
  TOWER_RANGE,
} from './EnemyBase';
import { addOutlines, disposeObject, GLOW, glow } from './materials';
import { mulberry32, wrapAngle } from './math';
import type { Mortars } from './Mortars';
import type { EnemyShots } from './Projectiles';
import { HOVER_HEIGHT, type Ship } from './Ship';
import { fewer, type PatrolSettings, TUNING } from './Tuning';
import type { World } from './World';

import { type Boss, type BossId, createBoss, setDroneFactory } from './Bosses';
import { castShadows } from './Shadows';
import { Crawler, Lancer, Mine, MineLayer, Pulsar, Sniper, Swarmer } from './EnemyTypes';
import { FrostDrifter, SnowOwl, Sporecap, StinkBeetle, Thornbloom, Vulture } from './Natives';
import { resistFor } from './run/Elements';
import { patrolKinds, Patrols } from './Patrols';

export { Enemy, type Species } from './EnemyBase';
/**
 * A Swarm hive (the objective "towers" of Destroy the Hives): a lumpy organic mound about
 * halfway up to the ship, with glowing vents. Instead of firing, it releases swarmers from the
 * mouth on top: the mouth swells and pulses red as the warning, then out they come. Each hive
 * keeps only a few of its own swarmers alive at once (and all the hives together a few more).
 */
const TOWER_HEIGHT = (HOVER_HEIGHT - 6.5) / 2; // the mouth on top (13 units)
/** Swarmers each hive releases at a time, most of its own alive at once, and all hives' together. */
const HIVE_BROOD = 2;
const HIVE_MAX_OWN = 4;
const HIVE_MAX_ALL = 12;

export class Turret extends Enemy {
  readonly radius = 2.8;
  readonly kind = 'turret';
  readonly species = 'turret';
  // Bullets hit the top of the mound (what looks like the hive's head on screen).
  readonly hitBottom = TOWER_HEIGHT - 3;
  readonly hitTop = TOWER_HEIGHT + 3;
  readonly aimHeight = TOWER_HEIGHT;
  /** Swarmers out of every hive on the field (for the overall cap). */
  private static readonly brood = new Set<Enemy>();
  private readonly own: Enemy[] = [];
  private readonly mouth = new THREE.Group();
  private readonly eye: THREE.MeshBasicMaterial;
  private readonly ventMat = glow(ENEMY_GLOW);
  private cooldown = 1.5 + Math.random() * 2;
  private warning = 0; // seconds left of the release warning
  private readonly tmp = new THREE.Vector3();

  constructor(private readonly hpMul = 1) {
    super(70 * hpMul);
    this.salvage = 6;
    this.weight = 0;
    this.dropChance = 0.35;
    const H = TOWER_HEIGHT;
    const stone = this.mat(ENEMY_COLORS.stone, false);
    const dark = this.mat(ENEMY_COLORS.body, false);
    const parts: THREE.Object3D[] = [];
    // A stack of lumpy, tapering lobes, like a termite mound grown by the Swarm.
    const lobes = [
      [0, 4.2, 1.8],
      [0.3, 3.5, 5.2],
      [-0.2, 2.8, 8.3],
      [0.2, 2.2, 11],
    ];
    for (const [i, [x, r, y]] of lobes.entries()) {
      const lobe = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), i % 2 ? dark : stone);
      lobe.position.set(x, y, 0);
      lobe.scale.set(1, 0.85, 1);
      lobe.rotation.set(i * 0.7, i * 1.3, 0);
      parts.push(lobe);
      // Glowing vents (the holes swarmers crawl out of) around each lobe.
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + i * 0.9;
        const vent = new THREE.Mesh(new THREE.SphereGeometry(r * 0.22, 8, 6), this.ventMat);
        vent.position.set(x + Math.cos(a) * r * 0.88, y + 0.2, Math.sin(a) * r * 0.88);
        vent.scale.set(1, 0.6, 1);
        vent.userData.noOutline = true;
        parts.push(vent);
      }
    }
    // Ridged roots spreading out at its foot.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const root = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4.5, 5), dark);
      root.rotation.set(0, -a, Math.PI / 2 - 0.25);
      root.position.set(Math.cos(a) * 4.4, 0.7, Math.sin(a) * 4.4);
      root.rotation.order = 'YZX';
      parts.push(root);
    }
    // The mouth on top: a ring of armored lips around a glowing throat.
    this.mouth.position.y = H + 0.6;
    const lips = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.55, 6, 10), this.mat(ENEMY_COLORS.armor));
    lips.rotation.x = Math.PI / 2;
    this.eye = glow(ENEMY_GLOW);
    const throat = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 8), this.eye);
    throat.scale.y = 0.6;
    throat.userData.noOutline = true;
    this.mouth.add(lips, throat);
    this.root.add(...parts, this.mouth);
    addOutlines(this.root);
  }

  protected think({ ship, dt, spawn }: Ctx): void {
    const { dist } = this.distanceTo(ship);
    const awake = ship.alive && dist < TOWER_RANGE;
    for (let i = this.own.length - 1; i >= 0; i--) {
      if (!this.own[i].alive) {
        Turret.brood.delete(this.own[i]);
        this.own.splice(i, 1);
      }
    }
    for (const e of Turret.brood) if (!e.alive) Turret.brood.delete(e);
    // The mouth breathes; while it's about to release, it swells and pulses hot.
    const w = this.warning > 0 ? 1 - this.warning / 0.9 : 0;
    const swell = 1 + Math.sin(this.time * 2.5) * 0.05 + w * 0.35;
    this.mouth.scale.set(swell, 1 + w * 0.5, swell);
    const pulse = this.warning > 0 ? 1.4 + Math.sin(this.time * 28) * 0.6 : 0.7;
    this.eye.color.set(ENEMY_GLOW).multiplyScalar(GLOW * pulse);
    this.ventMat.color.set(ENEMY_GLOW).multiplyScalar(GLOW * (0.35 + w * 0.6 + Math.sin(this.time * 3) * 0.1));

    if (this.warning > 0) {
      this.warning -= dt;
      if (this.warning <= 0) {
        // Out they come, from the mouth.
        this.mouth.getWorldPosition(this.tmp);
        for (let i = 0; i < HIVE_BROOD; i++) {
          const s = new Swarmer(this.hpMul);
          const a = Math.random() * Math.PI * 2;
          spawn(s, this.tmp.x + Math.cos(a) * 2, this.tmp.z + Math.sin(a) * 2);
          this.own.push(s);
          Turret.brood.add(s);
        }
      }
      return;
    }
    this.cooldown -= dt;
    if (this.cooldown <= 0) {
      this.cooldown = 5 + Math.random() * 2;
      if (awake && this.own.length + HIVE_BROOD <= HIVE_MAX_OWN && Turret.brood.size + HIVE_BROOD <= HIVE_MAX_ALL) this.warning = 0.9;
    }
  }
}

/** Flying drone: closes in, circles you, and fires quick bursts. */
export class Drone extends Enemy {
  /** Wanders and is pushed apart from other flyers while it flies freely (not mid-attack). */
  protected override get canDrift(): boolean {
    return true;
  }

  readonly radius: number;
  readonly kind = 'drone';
  readonly species = 'drone';
  readonly hitBottom: number;
  readonly hitTop: number;
  readonly aimHeight = 0;
  private readonly body = new THREE.Group();
  private readonly ring: THREE.Mesh;
  private readonly velocity = new THREE.Vector2();
  private readonly orbitDir = Math.random() < 0.5 ? 1 : -1;
  private readonly orbitDist = 14 + Math.random() * 6;
  private cooldown = 1.5 + Math.random() * 2;
  private burst = 0;
  private burstTimer = 0;
  private readonly tmp = new THREE.Vector3();

  constructor(hpMul = 1, readonly size = 1) {
    super(30 * hpMul);
    this.radius = 1.9 * size;
    this.hitBottom = -2.5 * size;
    this.hitTop = 3 * size;
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0), this.mat(ENEMY_COLORS.armor));
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), glow(ENEMY_GLOW));
    eye.position.z = -0.75;
    const spikeMat = this.mat(ENEMY_COLORS.body);
    for (let i = 0; i < 4; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.3, 5), spikeMat);
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      spike.position.set(Math.cos(a) * 1.2, 0, Math.sin(a) * 1.2);
      spike.rotation.set(0, -a, -Math.PI / 2);
      this.body.add(spike);
    }
    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.7, 0.08, 6, 24),
      glow(ENEMY_GLOW, { transparent: true, opacity: 0.6 }),
    );
    this.ring.rotation.x = Math.PI / 2;
    this.body.add(core, eye);
    this.root.add(this.body, this.ring);
    if (size > 1) {
      // The alpha: a gold crown of spikes and a halo.
      const gold = glow('#ffc23a', {}, 1.6);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 5), gold);
        spike.position.set(Math.cos(a) * 0.7, 1.2, Math.sin(a) * 0.7);
        this.body.add(spike);
      }
      const halo = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.1, 6, 32), gold);
      halo.rotation.x = Math.PI / 2;
      this.ring.add(halo);
      this.body.scale.setScalar(size);
      this.ring.scale.setScalar(size);
    }
    addOutlines(this.root);
  }

  protected think({ ship, shots, world, dt, onScreen }: Ctx): void {
    const p = this.root.position;
    const { dx, dz, dist } = this.distanceTo(ship);
    const nx = dist > 0.001 ? dx / dist : 0;
    const nz = dist > 0.001 ? dz / dist : 0;

    // Steering: pull toward the orbit distance, and slide sideways around the player.
    let tx = 0;
    let tz = 0;
    if (ship.alive) {
      const radial = (dist - this.orbitDist) * 0.6;
      tx = nx * radial + -nz * this.orbitDir * 8;
      tz = nz * radial + nx * this.orbitDir * 8;
    }
    const len = Math.hypot(tx, tz);
    const maxSpeed = 24; // keeps up with the (fast) player
    if (len > maxSpeed) {
      tx = (tx / len) * maxSpeed;
      tz = (tz / len) * maxSpeed;
    }
    const k = 1 - Math.exp(-2 * dt);
    this.velocity.x += (tx - this.velocity.x) * k;
    this.velocity.y += (tz - this.velocity.y) * k;
    p.x += this.velocity.x * dt;
    p.z += this.velocity.y * dt;
    p.y = world.heightAt(p.x, p.z) + HOVER_HEIGHT + Math.sin(this.time * 2.5) * 0.4;

    this.body.rotation.y = Math.atan2(-nx, -nz);
    this.ring.rotation.z += dt * 3;

    // Fire a 3-shot burst at the player every few seconds.
    this.cooldown -= dt;
    if (this.cooldown <= 0 && ship.alive && dist < ATTACK_RANGE - 4 && onScreen(this)) {
      this.cooldown = (2.4 + Math.random()) / (this.size > 1 ? 1.6 : 1);
      this.burst = this.size > 1 ? 5 : 3;
      this.burstTimer = 0;
    }
    if (this.burst > 0) {
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.burstTimer = 0.14;
        this.burst--;
        this.tmp.set(p.x + nx * 1.2, p.y, p.z + nz * 1.2);
        shots.fire(this.tmp, nx, nz, 19, ship.root.position.y, dist);
      }
    }
  }
}

const CULL_DISTANCE = 130;

/**
 * An enemy hidden far off (beyond the cull distance) skips the per-frame world-matrix update of
 * all its parts; it catches up the frame it's shown again. Anything that asks for a part's world
 * position directly (getWorldPosition) still gets an up-to-date answer.
 */
function updateWhenShown(this: THREE.Object3D, force?: boolean): void {
  if (this.visible) THREE.Object3D.prototype.updateMatrixWorld.call(this, force);
}
/** Rooted enemies within this distance of the ship count toward the wave budget; at most this many of them. */
const ROOTED_NEAR = 110;
const ROOTED_MAX_NEAR = 6;
/** New rooted enemies in a wave appear this far ahead of you: at the screen's edge, where you're heading. */
const ROOTED_AHEAD = 58;
/** The jungle's garden: plants at least this far apart, and from where you arrive. */
const GARDEN_SPACING = 20;
const GARDEN_CLEAR = 40;
/** Enemies waiting on the map at the start sleep until you come this close (about the screen's edge), or shoot them. */
const SLEEPER_WAKE = 75;
/** Sleepers start at least this far from where you arrive, and this far apart. */
const SLEEPER_CLEAR = 85;
const SLEEPER_SPACING = 28;
/** Swarmers come in packs of this many (before TUNING.enemies.count). */
const SWARMER_PACK = 5;
/** These keep their own health when enemies are toughened (TUNING.enemies.health). */
const UNTOUGHENED: Species[] = ['boss', 'bosspart', 'fortress', 'pylon', 'mine'];
/** These keep their own health even under TUNING.enemies.strength (mission objectives and mines). */
const NOT_STRENGTHENED: Species[] = ['fortress', 'pylon', 'mine'];
/** Hives (towers) stand at least this far apart. */
const HIVE_SPACING = 24;
/** Rooted enemies and hives keep this far (beyond its leaves) from any tree, so none grows out of a canopy. */
const CANOPY_CLEAR = 2.5;

/** How enemies arrive during an encounter. */
export interface DroneWaves {
  /** The enemy types this zone uses (each arrival picks one at random). */
  types: Species[];
  max: number; // most enemies alive at once (by weight: a swarm bug counts a quarter)
  interval: number; // seconds between arrivals
}

/** Make a new enemy of a given species. */
export function createEnemy(species: Species, hpMul: number): Enemy {
  switch (species) {
    case 'swarmer':
      return new Swarmer(hpMul);
    case 'lancer':
      return new Lancer(hpMul);
    case 'crawler':
      return new Crawler(hpMul);
    case 'sniper':
      return new Sniper(hpMul);
    case 'minelayer':
      return new MineLayer(hpMul);
    case 'pulsar':
      return new Pulsar(hpMul);
    case 'thornbloom':
      return new Thornbloom(hpMul);
    case 'sporecap':
      return new Sporecap(hpMul);
    case 'vulture':
      return new Vulture(hpMul);
    case 'owl':
      return new SnowOwl(hpMul);
    case 'drifter':
      return new FrostDrifter(hpMul);
    case 'beetle':
      return new StinkBeetle(hpMul);
    case 'mine':
      return new Mine();
    case 'turret':
      return new Turret(hpMul);
    default:
      return new Drone(hpMul);
  }
}

setDroneFactory(() => new Drone(1));

/** The mobile species a zone can draw its pair from. */
export const ZONE_SPECIES: Species[] = ['drone', 'swarmer', 'lancer', 'crawler', 'sniper', 'minelayer', 'pulsar'];
/** The flying ones (every zone gets at least one: the game is mostly about air combat). */
export const FLYING_SPECIES: Species[] = ['drone', 'swarmer', 'lancer', 'sniper', 'minelayer', 'vulture', 'owl', 'drifter', 'beetle'];
/** Each planet's own wildlife, taken over by the Swarm (see Natives.ts). */
export const NATIVE_SPECIES: Species[] = ['thornbloom', 'sporecap', 'vulture', 'owl', 'drifter', 'beetle'];
/** Enemies planted in one spot (they arrive ahead of you, and make up the jungle's garden). */
export const NATIVE_ROOTED: Species[] = ['thornbloom', 'sporecap', 'pulsar'];

/** A circular arena the fight is confined to. */
export interface ArenaBounds {
  /** Is (x, z) at least `margin` inside the arena's (organic) edge? */
  inside?: (x: number, z: number, margin: number) => boolean;
  x: number;
  z: number;
  r: number;
}

/**
 * Spawns, updates and tracks all enemies. The current encounter (see run/Run.ts) decides
 * what to spawn: turret towers placed in the arena, and drones that keep arriving from its edge.
 */
export class EnemyManager {
  /** Reused each frame: the flyers that may be pushed apart. */
  private readonly drifting: Enemy[] = [];

  /** Flyers flying freely push apart, so they don't stack up in one spot. */
  private spreadOut(dt: number): void {
    const D = TUNING.drift;
    if (D.spacing <= 0 || D.push <= 0) return;
    const list = this.drifting;
    list.length = 0;
    for (const e of this.enemies) if (e.drifts && !this.sleepers.has(e) && e.root.visible) list.push(e);
    for (let i = 0; i < list.length; i++) {
      const a = list[i].root.position;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j].root.position;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const min = list[i].radius + list[j].radius + D.spacing;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2);
        const nx = d > 0.01 ? dx / d : Math.cos(i + j);
        const nz = d > 0.01 ? dz / d : Math.sin(i + j);
        // Harder the closer they are; each takes half.
        const step = Math.min(min - d, D.push * (1 - d / min) * dt) * 0.5;
        a.x -= nx * step;
        a.z -= nz * step;
        b.x += nx * step;
        b.z += nz * step;
      }
    }
  }

  readonly enemies: Enemy[] = [];
  onKill?: (kind: Enemy['kind'], pos: THREE.Vector3, enemy: Enemy) => void;

  /** Banner messages (set by main), for bosses announcing things. */
  hud?: Ctx['hud'];
  /** Enemy health multiplier (later sectors are tougher). */
  hpMul = 1;
  private drones: DroneWaves | null = null;
  private arena: ArenaBounds = { x: 0, z: 0, r: 100 };
  private droneTimer = 2;
  private readonly rand = mulberry32(99);
  /** Enemies waiting asleep on the map (see spawnSleepers). */
  private readonly sleepers = new Set<Enemy>();
  /** Patrol groups (the desert's missions, on trial): see Patrols.ts. */
  readonly patrols: Patrols;
  private patrolTypes: Species[] = [];
  private patrolCfg: PatrolSettings | null = null;
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();
  /** Enemies further than this from the ship are hidden (grows when the camera pulls back). */
  cullDistance = CULL_DISTANCE * Math.max(1, CAMERA_DISTANCE);
  private readonly frustum = new THREE.Frustum();
  private readonly viewProj = new THREE.Matrix4();
  private readonly probe = new THREE.Vector3();
  private readonly probe2 = new THREE.Vector3();
  private readonly camPos = new THREE.Vector3();
  private planeY = 0;
  /** Where the ship was last frame (for effects judged by distance). */
  private readonly lastShip = new THREE.Vector2();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly world: World,
    private readonly effects: Effects,
  ) {
    this.patrols = new Patrols(world, (x, z) => this.spawnPatrolGroup(x, z));
  }

  get turretsLeft(): number {
    let n = 0;
    for (const e of this.enemies) if (e.alive && e.kind === 'turret') n++;
    return n;
  }

  get aliveCount(): number {
    let n = 0;
    for (const e of this.enemies) if (e.alive) n++;
    return n;
  }

  /** Set up a new encounter: where the arena is, how tough enemies are, and drone waves (or none). */
  configure(arena: ArenaBounds, hpMul: number, drones: DroneWaves | null): void {
    this.arena = arena;
    this.hpMul = hpMul;
    // Fewer at once, arriving less often (see TUNING.enemies).
    const k = TUNING.enemies.count;
    this.drones = drones && { ...drones, max: Math.max(1, Math.round(drones.max * k)), interval: drones.interval / k };
    this.droneTimer = 2.5;
  }

  /** Stop drone arrivals (e.g. once an encounter is won). */
  stopDrones(): void {
    this.drones = null;
    this.patrols.stop();
  }

  /** Remove every enemy instantly, with no effects (between arenas / new run). */
  reset(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.root);
      disposeObject(e.root);
    }
    this.enemies.length = 0;
    this.sleepers.clear();
    this.patrols.clear();
    this.drones = null;
    ROOTED_ATTACKS.busy.length = 0;
  }

  /** Blow up every remaining enemy (no drops), e.g. when an encounter ends. */
  destroyAll(): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.alive = false;
      const p = e.root.position;
      // Garden plants far off just go (no pile of explosions you can't see).
      if (e.planted && Math.hypot(p.x - this.lastShip.x, p.z - this.lastShip.y) > 70) continue;
      const ground = this.world.heightAt(p.x, p.z);
      this.effects.explosion(this.tmp.set(p.x, p.y + e.aimHeight, p.z), 3.5, ground);
    }
  }

  /**
   * Plant a garden of rooted enemies across the arena (the jungle), `count` of them picked from
   * `species`, kept apart from each other and clear of `avoid` (where you arrive). They don't
   * count toward the wave budget.
   */
  spawnGarden(
    count: number,
    species: Species[],
    avoid: { x: number; z: number },
    extraAvoid: { x: number; z: number; r: number }[] = [],
    clear = GARDEN_CLEAR,
    spacing = GARDEN_SPACING,
  ): number {
    const a = this.arena;
    const placed: { x: number; z: number }[] = [];
    count = fewer(count);
    for (let tries = 0; tries < count * 40 && placed.length < count; tries++) {
      // Where it would really stand (on rock, off canyon edges), out from under the trees.
      const spot = this.clearSpot(a.x + (this.rand() * 2 - 1) * a.r, a.z + (this.rand() * 2 - 1) * a.r);
      if (!spot) continue;
      const { x, z } = spot;
      if (a.inside ? !a.inside(x, z, 8) : Math.hypot(x - a.x, z - a.z) > a.r - 8) continue;
      if (Math.hypot(x - avoid.x, z - avoid.z) < clear) continue;
      if (extraAvoid.some((v) => Math.hypot(x - v.x, z - v.z) < v.r)) continue;
      if (placed.some((q) => Math.hypot(x - q.x, z - q.z) < spacing)) continue;
      placed.push({ x, z });
      const e = createEnemy(species[Math.floor(this.rand() * species.length)], this.hpMul);
      e.planted = true;
      this.register(e, x, z);
    }
    return placed.length;
  }

  /**
   * Enemies already waiting around the arena when you arrive (`count` picks from `species`; a
   * swarmer pick is a pack). They sleep (hovering in place) until you come near or shoot them,
   * don't count toward the wave budget, and aren't replaced once killed.
   */
  spawnSleepers(count: number, species: Species[], avoid: { x: number; z: number }): number {
    const a = this.arena;
    const placed: { x: number; z: number }[] = [];
    count = fewer(count);
    for (let tries = 0; tries < count * 40 && placed.length < count; tries++) {
      const x = a.x + (this.rand() * 2 - 1) * a.r;
      const z = a.z + (this.rand() * 2 - 1) * a.r;
      if (a.inside ? !a.inside(x, z, 10) : Math.hypot(x - a.x, z - a.z) > a.r - 10) continue;
      if (Math.hypot(x - avoid.x, z - avoid.z) < SLEEPER_CLEAR) continue;
      if (placed.some((q) => Math.hypot(x - q.x, z - q.z) < SLEEPER_SPACING)) continue;
      placed.push({ x, z });
      const kind = species[Math.floor(this.rand() * species.length)];
      const pack = kind === 'swarmer' ? fewer(SWARMER_PACK) : 1;
      for (let i = 0; i < pack; i++) {
        const e = createEnemy(kind, this.hpMul);
        e.planted = true;
        this.register(e, x + (pack > 1 ? (this.rand() - 0.5) * 8 : 0), z + (pack > 1 ? (this.rand() - 0.5) * 8 : 0));
        if (e.kind === 'drone') e.root.position.y += HOVER_HEIGHT;
        this.sleepers.add(e);
      }
    }
    return placed.length;
  }

  /**
   * Patrol groups across the arena (see Patrols.ts): `count` nests, each group mixing the flying
   * kinds in `species` as `cfg` says, kept apart and clear of `avoid` (where you arrive). Only
   * flyers patrol. Returns the number of groups.
   */
  spawnPatrols(count: number, species: Species[], avoid: { x: number; z: number }, cfg: PatrolSettings, corridor: boolean): number {
    const a = this.arena;
    this.patrols.configure(cfg, corridor);
    this.patrolCfg = cfg;
    this.patrolTypes = patrolKinds(species, FLYING_SPECIES);
    const inside = (x: number, z: number) => (a.inside ? a.inside(x, z, 10) : Math.hypot(x - a.x, z - a.z) < a.r - 10);
    const placed: { x: number; z: number }[] = [];
    for (let tries = 0; this.patrolTypes.length && tries < count * 40 && placed.length < count; tries++) {
      const x = a.x + (this.rand() * 2 - 1) * a.r;
      const z = a.z + (this.rand() * 2 - 1) * a.r;
      if (!inside(x, z)) continue;
      if (Math.hypot(x - avoid.x, z - avoid.z) < cfg.arriveClear) continue;
      if (placed.some((q) => Math.hypot(x - q.x, z - q.z) < cfg.nestSpacing)) continue;
      placed.push({ x, z });
      this.patrols.add({ x, z }, this.rand, inside);
    }
    return placed.length;
  }

  /**
   * A mission's ground units (Pulsars or Shield Crawlers), placed at the start like the jungle's
   * plants and never replaced. Crawlers only walk within `tether` of their spot.
   */
  spawnGround(count: number, species: Species, avoid: { x: number; z: number }, keepClear: { x: number; z: number; r: number }[], tether: number): void {
    const before = this.enemies.length;
    this.spawnGarden(count, [species], avoid, keepClear, 60, 40);
    for (const e of this.enemies.slice(before)) if (e instanceof Crawler) e.tether(tether);
  }

  /** One patrol group's members at (x, z). */
  private spawnPatrolGroup(x: number, z: number): Enemy[] {
    // Different kinds where there's a choice (a mixed group), each picked by the waves' weights.
    const c = this.patrolCfg;
    const want = Math.max(1, Math.round(c?.kindsPerGroup ?? 2));
    const kinds: Species[] = [];
    let options = [...this.patrolTypes];
    for (let i = 0; i < want; i++) {
      if (!options.length) options = [...this.patrolTypes]; // fewer kinds than wanted: repeat
      const k = options[Math.floor(Math.random() * options.length)];
      kinds.push(k);
      options = options.filter((t) => t !== k);
    }
    const out: Enemy[] = [];
    for (const kind of kinds) {
      const n = Math.max(1, Math.round(kind === 'swarmer' ? (c?.swarmersPerKind ?? 2) : (c?.perKind ?? 1)));
      for (let i = 0; i < n; i++) {
        const e = createEnemy(kind, this.hpMul);
        e.planted = true;
        this.register(e, x + (Math.random() - 0.5) * 8, z + (Math.random() - 0.5) * 8);
        out.push(e);
      }
    }
    return out;
  }

  /**
   * Whether a planted enemy at (x, z) would stand clear of tree canopies, checked where it will
   * really stand (register moves ground enemies onto the nearest rock top, off canyon edges).
   */
  private clearSpot(x: number, z: number): { x: number; z: number } | null {
    // A margin wider than any planted enemy, so register leaves it where it is.
    const r = this.world.nearestRock(x, z, 4.5);
    return this.world.clearOfProps(r.x, r.z, CANOPY_CLEAR) ? r : null;
  }

  /** One ordinary drone at (x, z): flight training's practice target. */
  spawnDrone(x: number, z: number): Enemy {
    const d = new Drone(this.hpMul);
    this.register(d, x, z);
    return d;
  }

  /** Place `count` turret towers in a loose ring around (cx, cz). */
  /**
   * `count` towers between `minR` and `maxR` from (cx, cz). With `avoid`, each is kept at least
   * `avoid.r` from that point (where you arrive), if there's room.
   */
  spawnTurrets(cx: number, cz: number, count: number, minR: number, maxR: number, avoid?: { x: number; z: number; r: number }): void {
    const start = this.rand() * Math.PI * 2;
    count = fewer(count);
    for (let i = 0; i < count; i++) {
      let x = cx;
      let z = cz;
      let bestD = -Infinity;
      for (let tries = 0; tries < 40; tries++) {
        // Its own direction first; after a few tries, anywhere around.
        const a = tries > 5 ? this.rand() * Math.PI * 2 : start + (i / count) * Math.PI * 2 + (this.rand() - 0.5) * (tries ? 2.4 : 0.5);
        const r = count === 1 ? 0 : minR + this.rand() * (maxR - minR);
        const px = cx + Math.cos(a) * r;
        const pz = cz + Math.sin(a) * r;
        // Out from under the trees (a spot under a canopy only if nothing better turns up).
        const spot = this.clearSpot(px, pz);
        const [sx, sz] = spot ? [spot.x, spot.z] : [px, pz];
        // ...and never right next to another hive.
        const crowded = this.enemies.some((e) => e.alive && e.kind === 'turret' && Math.hypot(e.root.position.x - sx, e.root.position.z - sz) < HIVE_SPACING);
        const clear = spot !== null && !crowded;
        const d = (avoid ? Math.hypot(sx - avoid.x, sz - avoid.z) : 1) - (clear ? 0 : 1000);
        if (d > bestD) [x, z, bestD] = [sx, sz, d];
        if (clear && (!avoid || d >= avoid.r)) break;
      }
      this.register(new Turret(this.hpMul), x, z);
    }
  }

  private navTimer = 0;

  update(dt: number, ship: Ship, shots: EnemyShots, mortars: Mortars, camera: THREE.Camera): void {
    this.camPos.setFromMatrixPosition(camera.matrixWorld);
    this.planeY = ship.root.position.y;
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.viewProj);
    const onScreen = (e: Enemy) => {
      this.probe.copy(e.root.position);
      this.probe.y += e.aimHeight;
      return this.frustum.containsPoint(this.probe);
    };
    const spawn = (e: Enemy, x: number, z: number) => this.register(e, x, z);
    const ctx: Ctx = { ship, shots, mortars, world: this.world, dt, onScreen, effects: this.effects, spawn, hud: this.hud };
    const sp = ship.root.position;
    this.lastShip.set(sp.x, sp.z);
    ROOTED_ATTACKS.now += dt;
    // Walking enemies find their way to the ship (re-aimed twice a second).
    this.navTimer -= dt;
    if (this.navTimer <= 0) {
      this.navTimer = 0.5;
      this.world.nav.setTarget(sp.x, sp.z);
    }
    this.patrols.update(dt, ship);
    for (const e of this.enemies) {
      const d = Math.hypot(e.root.position.x - sp.x, e.root.position.z - sp.z);
      const far = d > this.cullDistance;
      e.root.visible = !far;
      if (this.sleepers.has(e)) {
        if (d > SLEEPER_WAKE && e.healthLeft >= 1) continue;
        this.sleepers.delete(e);
      }
      if (e.alive && (!far || (e.kind !== 'turret' && !e.rooted))) e.update(ctx);
    }
    this.spreadOut(dt);
    // Remove destroyed enemies.
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.sleepers.delete(e);
        this.scene.remove(e.root);
        disposeObject(e.root); // free its GPU copies, or every kill leaks a few
        this.enemies.splice(i, 1);
      }
    }

    // Waves arrive from just off-screen.
    if (this.drones && ship.alive && this.drones.types.length > 0) {
      this.droneTimer -= dt;
      if (this.droneTimer <= 0) {
        this.droneTimer = this.drones.interval;
        // Rooted enemies far behind you don't count (you've flown past them), so planets full of
        // plants keep sending more; but only so many rooted ones nearby: then flyers come instead.
        let used = 0;
        let rootedNear = 0;
        for (const e of this.enemies) {
          if (!e.alive || e.elite) continue;
          const near = Math.hypot(e.root.position.x - sp.x, e.root.position.z - sp.z) < ROOTED_NEAR;
          if (e.rooted && !near) continue;
          if (e.rooted) rootedNear++;
          if (!e.planted) used += e.weight; // the garden never holds up waves
        }
        if (used < this.drones.max) {
          let types = this.drones.types;
          if (rootedNear >= ROOTED_MAX_NEAR) {
            const flyers = types.filter((t) => FLYING_SPECIES.includes(t));
            if (flyers.length) types = flyers;
          }
          this.spawnWave(ship, types[Math.floor(this.rand() * types.length)]);
        }
      }
    }
  }

  /**
   * Splash damage (missiles), judged on screen: the blast and every enemy are projected to the
   * ship's altitude along the camera's line of sight, so anything that looks inside the blast
   * is hit, whether it's a drone at your height or a tower gun below.
   */
  damageAt(point: THREE.Vector3, radius: number, amount: number, hit?: (e: Enemy, amount: number) => void): void {
    const b = this.projectToPlane(point, this.probe);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const v = this.visualPosition(e, this.probe2);
      const r = radius + e.radius;
      const dx = v.x - b.x;
      const dz = v.z - b.z;
      if (dx * dx + dz * dz < r * r) {
        if (hit) hit(e, amount);
        else e.damage(amount);
      }
    }
  }

  /** Living enemies nearest to (x, z) by on-screen position, within `range`, excluding `skip`. */
  nearest(x: number, z: number, range: number, count: number, skip?: Set<Enemy>): Enemy[] {
    const found: { e: Enemy; d: number }[] = [];
    for (const e of this.enemies) {
      if (!e.alive || !e.aimable || skip?.has(e)) continue;
      const v = this.visualPosition(e, this.probe2);
      const d = Math.hypot(v.x - x, v.z - z);
      if (d < range) found.push({ e, d });
    }
    return found.sort((a, b) => a.d - b.d).slice(0, count).map((f) => f.e);
  }

  /** Every living enemy whose on-screen position is within `radius` of (x, z) at ship altitude. */
  forEachNear(x: number, z: number, radius: number, fn: (e: Enemy) => void): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const v = this.visualPosition(e, this.probe2);
      const r = radius + e.radius;
      if ((v.x - x) ** 2 + (v.z - z) ** 2 < r * r) fn(e);
    }
  }

  /** Slide a point along the camera's line of sight up to the ship's altitude. */
  projectToPlane(point: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    out.copy(point);
    const c = this.camPos;
    if (out.y >= this.planeY - 0.01 || c.y <= this.planeY) return out;
    const k = (this.planeY - c.y) / (out.y - c.y);
    return out.set(c.x + (out.x - c.x) * k, this.planeY, c.z + (out.z - c.z) * k);
  }

  /**
   * Where an enemy *appears* to be at the ship's altitude: follow the line from the camera
   * through the enemy's gun until it reaches the ship's height. A tower gun far below the ship
   * looks like it's at this spot on screen, so aiming here lines up with what the player sees.
   */
  visualPosition(e: Enemy, out: THREE.Vector3): THREE.Vector3 {
    out.copy(e.root.position);
    out.y += e.aimHeight;
    return this.projectToPlane(out, out);
  }

  /**
   * Aim assist: the closest living enemy inside a cone in front of the ship, judged by where
   * enemies appear on screen. Makes thumb-aiming forgiving on a small screen.
   */
  findInCone(x: number, z: number, heading: number, range: number, halfAngle: number): Enemy | null {
    let best: Enemy | null = null;
    let bestDist = range;
    for (const e of this.enemies) {
      if (!e.alive || !e.aimable) continue;
      const v = this.visualPosition(e, this.probe2);
      const dx = v.x - x;
      const dz = v.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist > bestDist) continue;
      const off = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - heading));
      if (off < halfAngle + Math.atan2(e.radius, dist)) {
        best = e;
        bestDist = dist;
      }
    }
    return best;
  }

  private register(e: Enemy, x: number, z: number): void {
    // Tougher enemies (see TUNING.enemies); bosses and mission objectives keep their own health.
    if (!UNTOUGHENED.includes(e.species)) {
      const t = TUNING.enemies;
      const role = FLYING_SPECIES.includes(e.species) ? t.flyerHealth : e.kind === 'turret' || NATIVE_ROOTED.includes(e.species) ? t.towerHealth : 1;
      e.toughen(t.health * role);
    }
    // Every enemy, bosses too, a bit stronger (TUNING.enemies.strength); objectives and mines aren't.
    if (!NOT_STRENGTHENED.includes(e.species)) e.toughen(TUNING.enemies.strength);
    // Element resistances from the planet and the species (bosses by their id).
    e.resist = resistFor(e.species === 'boss' ? (e as Boss).id : e.species, this.world.biome);
    // Flyers (not mines, which sit on the ground, nor boss parts) are drawn bigger to stand out.
    if (e.kind === 'drone' && e.species !== 'mine' && e.species !== 'bosspart' && e.species !== 'boss') e.growModel(FLYER_SCALE);
    // Anything standing on the ground goes on a rock top, never over a canyon.
    if (e.kind !== 'drone' && e.species !== 'bosspart') ({ x, z } = this.world.nearestRock(x, z, e.radius + 1));
    e.root.position.set(x, this.world.heightAt(x, z), z);
    // Things standing on the ground cast real shadows; flyers keep it simple (see Shadows.ts).
    if (e.kind !== 'drone') castShadows(e.root);
    e.onKilled = (dead) => {
      const pos = this.tmp.copy(dead.root.position);
      const ground = this.world.heightAt(pos.x, pos.z);
      if (dead.kind === 'turret') {
        // Blow the gun off the top, then the base of the tower.
        this.effects.explosion(this.tmp2.set(pos.x, ground + 2, pos.z), 6, ground);
        pos.y += dead.aimHeight;
      }
      this.effects.explosion(pos, dead.kind === 'turret' ? 5 : 3.5, ground);
      this.onKill?.(dead.kind, pos, dead);
    };
    this.enemies.push(e);
    e.root.updateMatrixWorld = updateWhenShown;
    this.scene.add(e.root);
  }

  /** Add any enemy at (x, z) (missions use this for their own units). */
  /**
   * The open spot nearest (x, z) where something `r` wide can stand on rock clear of trees and
   * other tall props (searching outward up to `reach`); (x, z) itself if there's none.
   */
  openGround(x: number, z: number, r: number, reach = 80): { x: number; z: number } {
    for (let d = 0; d <= reach; d += 4) {
      const steps = d === 0 ? 1 : Math.max(8, Math.round(d * 0.8));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const spot = this.world.nearestRock(x + Math.cos(a) * d, z + Math.sin(a) * d, r + 1);
        if (this.world.clearOfProps(spot.x, spot.z, r + CANOPY_CLEAR)) return spot;
      }
    }
    return { x, z };
  }

  add(e: Enemy, x: number, z: number): Enemy {
    this.register(e, x, z);
    return e;
  }

  /** A boss in the middle of the arena. */
  spawnBoss(id: BossId, x: number, z: number): Boss {
    const b = createBoss(id, this.hpMul);
    this.register(b, x, z);
    return b;
  }

  /** The contract's alpha drone: a big, tough drone arriving from the arena's edge. */
  spawnElite(): Enemy {
    const a = this.rand() * Math.PI * 2;
    const r = this.arena.r * 0.6;
    const e = new Drone(this.hpMul * 9, 1.8);
    e.elite = true;
    this.register(e, this.arena.x + Math.cos(a) * r, this.arena.z + Math.sin(a) * r);
    return e;
  }

  /**
   * An enemy arriving from just off-screen around the ship (inside the arena), so in big arenas
   * they still find you quickly.
   */
  private spawnWave(ship: Ship, species: Species): void {
    const p = ship.root.position;
    let x = 0;
    let z = 0;
    // Rooted ones come up at the screen's edge where you're heading, so you meet them.
    const rooted = NATIVE_ROOTED.includes(species);
    const v = ship.velocity;
    const heading = v.length() > 3 ? Math.atan2(v.y, v.x) : Math.atan2(-Math.cos(ship.heading), -Math.sin(ship.heading));
    for (let tries = 0; tries < (rooted ? 24 : 8); tries++) {
      const a = rooted ? heading + (this.rand() - 0.5) * (tries < 12 ? 1.2 : 2.4) : this.rand() * Math.PI * 2;
      const r = rooted ? ROOTED_AHEAD + this.rand() * 10 : 75 + this.rand() * 20;
      x = p.x + Math.cos(a) * r;
      z = p.z + Math.sin(a) * r;
      const inside = this.arena.inside ? this.arena.inside(x, z, 6) : Math.hypot(x - this.arena.x, z - this.arena.z) < this.arena.r - 4;
      // Plants keep out from under tree canopies.
      if (!inside) continue;
      if (!rooted) break;
      const spot = this.clearSpot(x, z);
      if (spot) {
        [x, z] = [spot.x, spot.z];
        break;
      }
    }
    // Still outside after a few tries: pull it in to the arena's edge.
    const dx = x - this.arena.x;
    const dz = z - this.arena.z;
    const d = Math.hypot(dx, dz);
    if (this.arena.inside) {
      // Organic edge: step toward the ship (always inside) until the spot is in the arena.
      for (let k = 0; k < 12 && !this.arena.inside(x, z, 6); k++) {
        x += (p.x - x) * 0.25;
        z += (p.z - z) * 0.25;
      }
    } else if (d > this.arena.r - 4) {
      x = this.arena.x + (dx / d) * (this.arena.r - 4);
      z = this.arena.z + (dz / d) * (this.arena.r - 4);
    }
    if (species === 'swarmer') {
      // Swarmers come as a pack.
      for (let i = 0; i < fewer(SWARMER_PACK); i++) this.register(new Swarmer(this.hpMul), x + (this.rand() - 0.5) * 8, z + (this.rand() - 0.5) * 8);
      return;
    }
    this.register(createEnemy(species, this.hpMul), x, z);
  }

}
