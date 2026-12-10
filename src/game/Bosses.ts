import * as THREE from 'three';
import { type Ctx, Enemy, ENEMY_COLORS, ENEMY_GLOW } from './EnemyBase';
import { Crawler, Swarmer } from './EnemyTypes';
import { Thornbloom } from './Natives';
import { addOutlines, GLOW, glow, rimToon, toon } from './materials';
import { approachAngle } from './math';
import type { Blip } from './Radar';
import { HOVER_HEIGHT, type Ship } from './Ship';

/*
 * Bosses. Each is a big Enemy (the "core") plus, for some, separate hittable parts
 * (BossPart). Every attack has a tell: red lanes, warning rings, a glow or a stomp.
 * Below half health each boss enters phase 2: faster attacks and more helpers.
 *
 *   Skyreaver      flying gunship: bullet spirals, a lane-charge across the arena,
 *                  missile volleys, calls in swarmers and drones
 *   Juggernaut     giant tank: two side cannons (destroy them to expose the core) fire
 *                  bomb barrages; a charged main-cannon beam; ground shockwaves; brings crawlers
 *   Jungle Titan   rooted plant colossus: only its open pod can be hurt (the weak spot moves);
 *                  tentacle slams, lingering spore clouds, seed spirals, calls in swarmers
 *   Sandworm       the desert boss: tunnels under the sand (a dust cloud shows where it is and
 *                  where it'll surface), bursts up under you, sweeps a blast of sand breath,
 *                  then sinks, leaving a quicksand sinkhole that drags you in. It can only be
 *                  hurt while it's above ground.
 *   Frost Wyrm     the ice planet's boss: a flying serpent; shoot the glowing cores off its body
 *                  segments, dodge its freezing breath and expanding ice rings; splits in two
 *                  below half health.
 */

export type BossId = 'flyer' | 'tank' | 'titan' | 'worm' | 'wyrm';
export const BOSS_NAMES: Record<BossId, string> = { flyer: 'SKYREAVER', tank: 'JUGGERNAUT', titan: 'JUNGLE TITAN', worm: 'SANDWORM', wyrm: 'FROST WYRM' };

const RED = '#ff3d3d';
const warnMat = () => glow(RED, { transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }, 1.4);

/** Shared boss behaviour: health, phase 2, helpers, and part bookkeeping. */
export abstract class Boss extends Enemy {
  readonly species = 'boss';
  abstract readonly id: BossId;
  protected adds: Enemy[] = [];
  protected readonly parts: BossPart[] = [];
  protected attackTimer = 2.5;
  private partsSpawned = false;

  get name(): string {
    return BOSS_NAMES[this.id];
  }

  /** 0..1 for the health bar. */
  get healthFraction(): number {
    return Math.max(0, this.hp) / this.maxHp;
  }

  get phase2(): boolean {
    return this.healthFraction < 0.5;
  }

  /** What to tell the player to do (the line under the radar). */
  objectiveLine(): string {
    return `DESTROY ${this.name}`;
  }

  /** Radar marks: the boss, plus any parts worth shooting. */
  blips(out: Blip[]): void {
    out.push({ x: this.root.position.x, z: this.root.position.z, kind: 'target' });
  }

  /** Called once on the first update (parts need the boss to be in the world first). */
  protected setupParts(_ctx: Ctx): void {}

  update(ctx: Ctx): void {
    if (!this.partsSpawned) {
      this.partsSpawned = true;
      this.setupParts(ctx);
    }
    this.adds = this.adds.filter((a) => a.alive);
    super.update(ctx);
  }

  /** Bosses freeze only to level-5 Cryo (see run/Elements.ts), and only briefly. */
  freeze(seconds: number, level: number): void {
    super.freeze(Math.min(seconds * 0.5, 1.5), level);
  }

  protected summon(ctx: Ctx, e: Enemy, dist = 26): void {
    const a = Math.random() * Math.PI * 2;
    const p = ctx.ship.root.position;
    ctx.spawn(e, p.x + Math.cos(a) * dist, p.z + Math.sin(a) * dist);
    this.adds.push(e);
  }

  /** Damage passed on from a part (goes straight to health, past any shield on the core). */
  takeShared(amount: number, blast: boolean, _part?: BossPart): void {
    Enemy.prototype.damage.call(this, amount, blast);
  }

  protected addPart(ctx: Ctx, part: BossPart): void {
    this.parts.push(part);
    const p = this.root.position;
    ctx.spawn(part, p.x, p.z);
    part.resist = this.resist; // parts resist like the boss they belong to
  }

  /** Ship inside a strip of `halfWidth` along a ray (origin, angle `a` as a heading), up to `len`? */
  protected inLane(ship: Ship, ox: number, oz: number, a: number, len: number, halfWidth: number): boolean {
    const fx = -Math.sin(a);
    const fz = -Math.cos(a);
    const dx = ship.root.position.x - ox;
    const dz = ship.root.position.z - oz;
    const along = dx * fx + dz * fz;
    const across = Math.abs(dx * -fz + dz * fx);
    return along > -2 && along < len && across < halfWidth + ship.radius;
  }
}

/**
 * A separate hittable piece of a boss (a side cannon, a pod). Either it has its own health
 * (destroy it), or it passes damage to the boss (`shared`). It can be shielded (immune).
 */
export class BossPart extends Enemy {
  readonly kind: 'drone' | 'ground';
  readonly species = 'bosspart';
  readonly radius: number;
  readonly hitBottom: number;
  readonly hitTop: number;
  readonly aimHeight: number;
  shielded = false;
  /** Damage goes to this boss instead of the part's own health… */
  shared: Boss | null = null;
  /** …scaled by this (a weak spot takes extra, an armored bit less). */
  sharedMul = 1;
  readonly look = new THREE.Group();
  /** Free-form data for the boss that owns it (which side, its angle, …). */
  data: Record<string, unknown> = {};

  constructor(hp: number, radius: number, low: number, high: number, ground: boolean) {
    super(hp);
    this.kind = ground ? 'ground' : 'drone';
    this.radius = radius;
    this.hitBottom = low;
    this.hitTop = high;
    this.aimHeight = (low + high) / 2;
    this.salvage = 10;
    this.weight = 0;
    this.dropChance = 0.6;
    this.root.add(this.look);
  }

  material(color: string, flashes = true): THREE.MeshToonMaterial {
    return this.mat(color, flashes);
  }

  damage(amount: number, blast = false): void {
    if (!this.alive || this.shielded) return;
    if (this.shared) {
      this.flash = 0.08;
      this.shared.takeShared(amount * this.sharedMul, blast, this);
      return;
    }
    super.damage(amount, blast);
  }

  /** A part that passes its damage on passes freezing on too (to the boss's own rules). */
  freeze(seconds: number, level: number): void {
    if (this.shared) this.shared.freeze(seconds, level);
    else super.freeze(Math.min(seconds * 0.5, 1.5), level);
  }

  /**
   * Set alight: a part that passes its damage to the boss (the Titan's pods) passes the burn on
   * too. Burning hurts health directly, so it would otherwise burn through the part's own
   * token health and destroy it.
   */
  ignite(dps: number, seconds: number, level: number): void {
    if (this.shared) {
      if (!this.shielded) this.shared.ignite(dps * this.sharedMul, seconds, level);
      return;
    }
    super.ignite(dps, seconds, level);
  }

  protected think(): void {}
}


// ---------------------------------------------------------------- Skyreaver (flying)

export class Skyreaver extends Boss {
  readonly id = 'flyer';
  readonly kind = 'drone';
  readonly radius = 8;
  readonly hitBottom = -3.5;
  readonly hitTop = 3.5;
  readonly aimHeight = 0;
  private state: 'move' | 'spiral' | 'aim' | 'charge' | 'volley' = 'move';
  private stateTime = 0;
  private spin = 0;
  private fireTimer = 0;
  private shotsLeft = 0;
  private readonly vel = new THREE.Vector2();
  private orbit = Math.random() * Math.PI * 2;
  private readonly dashDir = new THREE.Vector2();
  private dashLeft = 0;
  private dashHit = false;
  private readonly lane: THREE.Mesh;
  private readonly laneMat = warnMat();
  private readonly engines = glow('#ff7a3a', {}, 1.6);
  private readonly eye = glow(ENEMY_GLOW, {}, 1.6);
  private readonly body = new THREE.Group();
  private readonly tmp = new THREE.Vector3();
  private next = 0;

  constructor(hpMul = 1) {
    super(1800 * hpMul);
    this.salvage = 150;
    this.weight = 0;
    this.dropChance = 0;
    const armor = rimToon(ENEMY_COLORS.armor, ENEMY_GLOW, 0.75);
    const hull = new THREE.Mesh(new THREE.SphereGeometry(4.5, 20, 12), this.mat(ENEMY_COLORS.armor));
    hull.scale.set(1.2, 0.55, 2);
    const spine = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 12), this.mat(ENEMY_COLORS.body));
    spine.position.y = 1.6;
    const parts: THREE.Object3D[] = [hull, spine];
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(11, 0.6, 5), this.mat(ENEMY_COLORS.body));
      wing.position.set(s * 8, 0, 1);
      wing.rotation.y = s * 0.35;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(1.2, 4, 6), armor);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(s * 13.5, 0, 3);
      const engine = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 3.6, 10), this.mat(ENEMY_COLORS.armor));
      engine.rotation.x = Math.PI / 2;
      engine.position.set(s * 4.5, -0.4, 7.5);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), this.engines);
      flame.position.set(s * 4.5, -0.4, 9.5);
      flame.scale.set(0.9, 0.9, 1.6);
      // Missile pods under the wings.
      for (const k of [0, 1]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.2, 8), this.mat(ENEMY_COLORS.armor));
        pod.rotation.x = Math.PI / 2;
        pod.position.set(s * (6 + k * 2.4), -0.8, 0);
        parts.push(pod);
      }
      parts.push(wing, tip, engine, flame);
    }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1.3, 14, 10), this.eye);
    eye.position.set(0, 0.6, -8.4);
    parts.push(eye);
    this.body.add(...parts);
    this.root.add(this.body);
    this.lane = new THREE.Mesh(new THREE.BoxGeometry(16, 0.1, 1), this.laneMat);
    this.lane.visible = false;
    this.lane.userData.noOutline = true;
    this.root.add(this.lane);
    addOutlines(this.body);
  }

  protected think(ctx: Ctx): void {
    const { ship, world, dt, shots, mortars } = ctx;
    const p = this.root.position;
    const s = ship.root.position;
    const dx = s.x - p.x;
    const dz = s.z - p.z;
    const dist = Math.hypot(dx, dz);
    const flyY = world.heightAt(p.x, p.z) + HOVER_HEIGHT + 3;
    const speedUp = this.phase2 ? 1.35 : 1;
    this.stateTime += dt;
    this.engines.color.set('#ff7a3a').multiplyScalar(GLOW * (this.state === 'charge' ? 2.4 : 1.2 + Math.sin(this.time * 10) * 0.2));

    if (this.state === 'move') {
      // Circle the ship at a distance, facing it.
      this.orbit += dt * 0.35;
      const tx = s.x + Math.cos(this.orbit) * 40 - p.x;
      const tz = s.z + Math.sin(this.orbit) * 40 - p.z;
      const len = Math.hypot(tx, tz);
      const sp = Math.min(len * 1.5, 30);
      const k = 1 - Math.exp(-1.5 * dt);
      this.vel.x += ((len > 0.01 ? tx / len : 0) * sp - this.vel.x) * k;
      this.vel.y += ((len > 0.01 ? tz / len : 0) * sp - this.vel.y) * k;
      this.root.rotation.y = approachAngle(this.root.rotation.y, Math.atan2(-dx, -dz), 1.5 * dt);
      this.attackTimer -= dt * speedUp;
      if (this.attackTimer <= 0 && ship.alive) this.startAttack(ctx);
    } else if (this.state === 'spiral') {
      // A rotating spiral of shots from the hull.
      this.vel.multiplyScalar(Math.exp(-3 * dt));
      this.fireTimer -= dt;
      if (this.fireTimer <= 0) {
        this.fireTimer = 0.14;
        this.spin += 0.27;
        const arms = this.phase2 ? 6 : 4;
        this.tmp.set(p.x, s.y, p.z);
        for (let i = 0; i < arms; i++) {
          const a = this.spin + (i / arms) * Math.PI * 2;
          shots.fire(this.tmp, Math.cos(a), Math.sin(a), 20, s.y, 1, 7, 5);
        }
      }
      if (this.stateTime > 3) this.toMove();
    } else if (this.state === 'aim') {
      // A wide red lane through the ship: it's about to charge.
      this.vel.multiplyScalar(Math.exp(-6 * dt));
      this.laneMat.opacity = 0.2 + 0.3 * (0.5 + 0.5 * Math.sin(this.time * 24));
      this.body.position.x = (Math.random() - 0.5) * 0.4;
      if (this.stateTime > (this.phase2 ? 0.9 : 1.2)) {
        this.state = 'charge';
        this.stateTime = 0;
        this.lane.visible = false;
        this.body.position.x = 0;
        this.dashHit = false;
        this.vel.copy(this.dashDir).multiplyScalar(95);
      }
    } else if (this.state === 'charge') {
      this.dashLeft -= 95 * dt;
      if (!this.dashHit && ship.alive && ship.invulnerable <= 0 && dist < this.radius + ship.radius) {
        ship.damage(25);
        this.dashHit = true;
      }
      if (this.dashLeft <= 0) {
        this.vel.multiplyScalar(0.2);
        this.toMove();
      }
    } else if (this.state === 'volley') {
      // Missiles from the wing pods, each landing in a warning ring around the ship.
      this.vel.multiplyScalar(Math.exp(-3 * dt));
      this.fireTimer -= dt;
      if (this.fireTimer <= 0 && this.shotsLeft > 0) {
        this.fireTimer = 0.22;
        this.shotsLeft--;
        const a = Math.random() * Math.PI * 2;
        const r = this.shotsLeft === 0 ? 0 : 6 + Math.random() * 16;
        this.tmp.set(p.x + (Math.random() - 0.5) * 12, p.y, p.z);
        mortars.fireAt(this.tmp, s.x + ship.velocity.x * 0.4 + Math.cos(a) * r, s.y, s.z + ship.velocity.y * 0.4 + Math.sin(a) * r, 9, 14, 1.3);
      }
      if (this.shotsLeft <= 0 && this.stateTime > 1.6) this.toMove();
    }
    p.x += this.vel.x * dt;
    p.z += this.vel.y * dt;
    p.y = flyY + Math.sin(this.time * 1.4) * 0.6;
    this.body.rotation.z = Math.sin(this.time * 0.9) * 0.05 - this.vel.x * 0.002;
    this.eye.color.set(ENEMY_GLOW).multiplyScalar(GLOW * (this.state === 'move' ? 1 : 2));
  }

  private startAttack(ctx: Ctx): void {
    const { ship } = ctx;
    const order = ['spiral', 'charge', 'volley', 'summon'] as const;
    const pick = order[this.next++ % order.length];
    this.stateTime = 0;
    if (pick === 'spiral') {
      this.state = 'spiral';
      this.fireTimer = 0.3;
    } else if (pick === 'charge') {
      const p = this.root.position;
      const s = ship.root.position;
      const dx = s.x - p.x;
      const dz = s.z - p.z;
      const d = Math.max(0.01, Math.hypot(dx, dz));
      this.dashDir.set(dx / d, dz / d);
      this.dashLeft = d + 35;
      this.root.rotation.y = Math.atan2(-dx, -dz);
      this.lane.scale.z = this.dashLeft;
      this.lane.position.set(0, -2.5, -this.dashLeft / 2);
      this.lane.visible = true;
      this.state = 'aim';
    } else if (pick === 'volley') {
      this.state = 'volley';
      this.shotsLeft = this.phase2 ? 8 : 5;
      this.fireTimer = 0.2;
    } else {
      // Call in helpers: a swarmer pack (and drones in phase 2), then carry on.
      if (this.adds.length < (this.phase2 ? 10 : 6)) {
        const hp = 1;
        for (let i = 0; i < 4; i++) this.summon(ctx, new Swarmer(hp), 30 + i * 2);
        if (this.phase2) this.summon(ctx, makeDrone(ctx), 34);
      }
      this.toMove(0.6);
      return;
    }
  }

  private toMove(wait?: number): void {
    this.state = 'move';
    this.stateTime = 0;
    this.attackTimer = wait ?? (this.phase2 ? 1.4 : 2.2);
  }
}

/** The plain drone lives in Enemies.ts; bosses get one through ctx.spawn's factory. */
let droneFactory: (() => Enemy) | null = null;
export function setDroneFactory(f: () => Enemy): void {
  droneFactory = f;
}
function makeDrone(_ctx: Ctx): Enemy {
  return droneFactory ? droneFactory() : new Swarmer(1);
}

// ---------------------------------------------------------------- Juggernaut (tank)

const TANK_H = 7; // hull top
const TANK_SHIELDED = 0.15; // damage that gets through the core's shield while the cannons stand

export class Juggernaut extends Boss {
  readonly id = 'tank';
  readonly kind = 'ground';
  readonly radius = 9;
  readonly hitBottom = 1;
  readonly hitTop = TANK_H + 4;
  readonly aimHeight = TANK_H;
  private readonly turret = new THREE.Group();
  private readonly beamLane: THREE.Mesh;
  private readonly beamLaneMat = warnMat();
  private readonly beam: THREE.Mesh;
  private readonly beamMat = glow('#ffd0d0', { transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }, 2);
  private readonly wave: THREE.Mesh;
  private readonly waveMat = glow('#ff7a3a', { transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }, 1.6);
  private readonly coreMat = glow('#ffb03a', {}, 1);
  private readonly shieldMat = glow('#6ff7ff', { transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }, 1.2);
  private readonly shield: THREE.Mesh;
  private state: 'drive' | 'aim' | 'beam' | 'stomp' | 'barrage' = 'drive';
  private stateTime = 0;
  private aimLock = 0;
  private waveR = -1;
  private waveHit = false;
  private shotsLeft = 0;
  private fireTimer = 0;
  private next = 0;
  private summonTimer = 8;
  private readonly cannons: BossPart[] = [];
  private readonly tmp = new THREE.Vector3();
  private readonly legs: THREE.Object3D[] = [];
  private shieldFlash = 0;
  private cannonsShown = 2;

  constructor(hpMul = 1) {
    super(1500 * hpMul);
    this.salvage = 150;
    this.weight = 0;
    this.dropChance = 0;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(13, 4.2, 18), this.mat(ENEMY_COLORS.armor));
    hull.position.y = TANK_H - 2.4;
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(15, 1.6, 20), this.mat(ENEMY_COLORS.body));
    skirt.position.y = 2.6;
    this.root.add(hull, skirt);
    // Treads.
    for (const s of [-1, 1]) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(3, 3.2, 21), this.mat(ENEMY_COLORS.body));
      tread.position.set(s * 8.2, 1.6, 0);
      this.legs.push(tread);
      this.root.add(tread);
    }
    // The core: armored and shielded until both side cannons are gone.
    const core = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 12), this.coreMat);
    core.position.set(0, TANK_H + 0.6, 3);
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(3.4, 18, 12), this.shieldMat);
    this.shield.position.copy(core.position);
    this.shield.userData.noOutline = true;
    this.root.add(core, this.shield);
    // Main turret with a long gun.
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4, 2.4, 10), this.mat(ENEMY_COLORS.body));
    dome.position.y = 1.2;
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 10, 10), this.mat(ENEMY_COLORS.armor));
    gun.rotation.x = Math.PI / 2;
    gun.position.set(0, 1.4, -6.5);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), glow(ENEMY_GLOW, {}, 1.8));
    muzzle.position.set(0, 1.4, -11.6);
    this.turret.add(dome, gun, muzzle);
    this.turret.position.set(0, TANK_H, -3);
    this.root.add(this.turret);
    // Beam telegraph lane and the beam itself (in the turret's frame, at flying height).
    const up = HOVER_HEIGHT - TANK_H;
    this.beamLane = new THREE.Mesh(new THREE.BoxGeometry(7, 0.1, 1), this.beamLaneMat);
    this.beamLane.visible = false;
    this.beam = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 1), this.beamMat);
    this.beam.visible = false;
    for (const m of [this.beamLane, this.beam]) {
      m.position.y = up;
      m.userData.noOutline = true;
      this.turret.add(m);
    }
    // Shockwave ring at flying height.
    this.wave = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), this.waveMat);
    this.wave.rotation.x = -Math.PI / 2;
    this.wave.position.y = HOVER_HEIGHT;
    this.wave.visible = false;
    this.wave.userData.noOutline = true;
    this.root.add(this.wave);
    addOutlines(this.root);
  }

  protected setupParts(ctx: Ctx): void {
    for (const s of [-1, 1]) {
      const c = new BossPart(320 * (this.maxHp / 1500), 3.4, -2, 4, true);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.4, 1.6, 8), c.material(ENEMY_COLORS.body));
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 4.2, 8), c.material(ENEMY_COLORS.armor));
      barrel.rotation.x = Math.PI / 2.6;
      barrel.position.set(0, 1.4, -1.6);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), glow('#ffb03a', {}, 1.8));
      eye.position.set(0, 1.2, 0.8);
      c.look.add(base, barrel, eye);
      addOutlines(c.look);
      // "Shoot here": a spinning gold reticle at flying height above each cannon.
      const reticle = new THREE.Group();
      const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(3.6, 4.3, 32),
        glow('#ffd36b', { transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }, 1.5),
      );
      ringMesh.rotation.x = -Math.PI / 2;
      reticle.add(ringMesh);
      for (let k = 0; k < 4; k++) {
        const tick = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 1.8), glow('#ffd36b', {}, 1.6));
        const a = (k / 4) * Math.PI * 2;
        tick.position.set(Math.cos(a) * 5.2, 0, Math.sin(a) * 5.2);
        tick.rotation.y = -a + Math.PI / 2;
        reticle.add(tick);
      }
      reticle.position.y = 0.4; // hugging the cannon itself, so it reads as "shoot this"
      reticle.traverse((o) => (o.userData.noOutline = true));
      reticle.name = 'reticle';
      c.look.add(reticle);
      c.data = { side: s };
      this.cannons.push(c);
      this.addPart(ctx, c);
    }
    this.placeParts();
  }

  private get exposed(): boolean {
    return this.cannons.every((c) => !c.alive);
  }

  /** While the side cannons stand, aim assist and missiles lock onto them, not the shielded core. */
  get aimable(): boolean {
    return this.exposed;
  }

  get phase2(): boolean {
    return this.exposed || this.healthFraction < 0.5;
  }

  /** While the cannons stand, the shield lets only a little damage through to the core. */
  damage(amount: number, blast = false): void {
    if (!this.exposed) {
      this.shieldFlash = 0.12;
      super.damage(amount * TANK_SHIELDED, blast);
      return;
    }
    super.damage(amount, blast);
  }

  objectiveLine(): string {
    const left = this.cannons.filter((c) => c.alive).length;
    return left > 0 ? `SHOOT THE SIDE CANNONS · ${left} LEFT` : 'CORE EXPOSED · DESTROY IT';
  }

  blips(out: Blip[]): void {
    const live = this.cannons.filter((c) => c.alive);
    if (live.length > 0) for (const c of live) out.push({ x: c.root.position.x, z: c.root.position.z, kind: 'reward', color: '#ffd36b' });
    else out.push({ x: this.root.position.x, z: this.root.position.z, kind: 'target' });
  }

  private placeParts(): void {
    const p = this.root.position;
    const yaw = this.root.rotation.y;
    for (const c of this.cannons) {
      const s = c.data.side as number;
      const lx = s * 7.5;
      const lz = 2;
      c.root.position.set(p.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), p.y + TANK_H, p.z - lx * Math.sin(yaw) + lz * Math.cos(yaw));
      c.root.rotation.y = yaw;
    }
  }

  protected think(ctx: Ctx): void {
    const { ship, world, dt, mortars } = ctx;
    const p = this.root.position;
    const s = ship.root.position;
    const dx = s.x - p.x;
    const dz = s.z - p.z;
    const dist = Math.hypot(dx, dz);
    this.stateTime += dt;
    this.shieldFlash = Math.max(0, this.shieldFlash - dt);
    this.shield.visible = !this.exposed;
    // Spin the cannons' reticles; announce each cannon going down and the core opening.
    for (const c of this.cannons) {
      const r = c.look.getObjectByName('reticle');
      if (r) r.rotation.y += dt * 1.5;
    }
    const live = this.cannons.filter((c) => c.alive).length;
    if (live < this.cannonsShown) {
      ctx.hud?.show(live > 0 ? 'CANNON DESTROYED · 1 LEFT' : 'SHIELD DOWN · HIT THE CORE', 2.4);
      this.cannonsShown = live;
    }
    this.shieldMat.opacity = 0.22 + (this.shieldFlash > 0 ? 0.4 : 0);
    this.coreMat.color.set('#ffb03a').multiplyScalar(GLOW * (this.exposed ? 1.6 + Math.sin(this.time * 8) * 0.4 : 0.7));

    // Drive slowly toward the ship, turning like a tank.
    this.root.rotation.y = approachAngle(this.root.rotation.y, Math.atan2(-dx, -dz), 0.45 * dt);
    if (this.state === 'drive' && dist > 28) {
      const fx = -Math.sin(this.root.rotation.y);
      const fz = -Math.cos(this.root.rotation.y);
      // Tanks don't drive off cliffs.
      if (world.isRock(p.x + fx * 5 * dt, p.z + fz * 5 * dt, this.radius)) {
        p.x += fx * 5 * dt;
        p.z += fz * 5 * dt;
      }
    }
    p.y = world.heightAt(p.x, p.z);
    this.placeParts();

    // Turret tracks the ship (except while the beam is locked).
    const turretAim = Math.atan2(-dx, -dz) - this.root.rotation.y;
    if (this.state !== 'aim' || this.stateTime < this.aimLock) this.turret.rotation.y = approachAngle(this.turret.rotation.y, turretAim, 1.6 * dt);

    // Shockwave expands until it leaves the arena.
    if (this.waveR >= 0) {
      this.waveR += 30 * dt;
      this.wave.scale.setScalar(Math.max(0.01, this.waveR));
      this.waveMat.opacity = Math.max(0.2, 1 - this.waveR / 90);
      if (!this.waveHit && ship.alive && ship.invulnerable <= 0 && Math.abs(dist - this.waveR) < 2.6) {
        ship.damage(16);
        this.waveHit = true;
      }
      if (this.waveR > 90) {
        this.waveR = -1;
        this.wave.visible = false;
      }
    }

    // Helpers.
    this.summonTimer -= dt;
    if (this.summonTimer <= 0) {
      this.summonTimer = this.phase2 ? 12 : 16;
      const crawlers = this.adds.filter((a) => a.species === 'crawler').length;
      if (crawlers < (this.phase2 ? 3 : 2)) this.summon(ctx, new Crawler(1), 32);
    }

    switch (this.state) {
      case 'drive':
        this.attackTimer -= dt * (this.phase2 ? 1.4 : 1);
        if (this.attackTimer <= 0 && ship.alive) this.startAttack();
        break;
      case 'aim': {
        // Red lane along the gun: tracks, then locks, then fires.
        const len = 140;
        this.beamLane.scale.z = len;
        this.beamLane.position.z = -len / 2 - 8;
        this.beamLaneMat.opacity = this.stateTime < this.aimLock ? 0.2 : 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(this.time * 40));
        if (this.stateTime > this.aimLock + 0.55) {
          this.beamLane.visible = false;
          this.beam.visible = true;
          this.beam.scale.z = len;
          this.beam.position.z = -len / 2 - 8;
          const yaw = this.root.rotation.y + this.turret.rotation.y;
          this.turret.getWorldPosition(this.tmp);
          if (ship.alive && ship.invulnerable <= 0 && this.inLane(ship, this.tmp.x, this.tmp.z, yaw, len + 10, 3.2)) ship.damage(28);
          this.state = 'beam';
          this.stateTime = 0;
        }
        break;
      }
      case 'beam':
        this.beamMat.opacity = Math.max(0, 0.9 - this.stateTime * 2.6);
        if (this.stateTime > 0.35) {
          this.beam.visible = false;
          this.toDrive();
        }
        break;
      case 'stomp':
        // Rears up, then slams down: the shockwave rolls out.
        this.root.position.y = p.y + Math.sin(Math.min(1, this.stateTime / 0.8) * Math.PI) * 1.5;
        if (this.stateTime > 0.8) {
          this.waveR = 2;
          this.waveHit = false;
          this.wave.visible = true;
          this.toDrive();
        }
        break;
      case 'barrage': {
        // Each side cannon still standing fires bombs at and around the ship.
        this.fireTimer -= dt;
        const live = this.cannons.filter((c) => c.alive);
        if (this.fireTimer <= 0 && this.shotsLeft > 0 && live.length > 0) {
          this.fireTimer = 0.3;
          this.shotsLeft--;
          const c = live[this.shotsLeft % live.length];
          const a = Math.random() * Math.PI * 2;
          const r = this.shotsLeft < 2 ? 0 : 8 + Math.random() * 14;
          this.tmp.copy(c.root.position);
          this.tmp.y += 2;
          mortars.fireAt(this.tmp, s.x + ship.velocity.x * 0.5 + Math.cos(a) * r, s.y, s.z + ship.velocity.y * 0.5 + Math.sin(a) * r, 10, 14);
        }
        if (this.shotsLeft <= 0 || live.length === 0) this.toDrive(1);
        break;
      }
    }
  }

  private startAttack(): void {
    const options = this.exposed ? (['aim', 'stomp'] as const) : (['barrage', 'aim', 'stomp'] as const);
    const pick = options[this.next++ % options.length];
    this.stateTime = 0;
    this.state = pick;
    if (pick === 'aim') {
      this.aimLock = this.phase2 ? 0.8 : 1.1;
      this.beamLane.visible = true;
    } else if (pick === 'barrage') {
      this.shotsLeft = 6;
      this.fireTimer = 0.4;
    }
  }

  private toDrive(wait?: number): void {
    this.state = 'drive';
    this.stateTime = 0;
    this.attackTimer = wait ?? (this.phase2 ? 1.6 : 2.4);
  }
}

// ---------------------------------------------------------------- Jungle Titan (rooted plant)

const POD_R = 13;
const TITAN_ARMORED = 0.35; // damage taken by the trunk and closed pods
const TITAN_WEAK_SPOT = 1.5; // damage taken by the open pod
const POD_H = 11;

interface Slam {
  x: number;
  z: number;
  t: number;
  marker: THREE.Mesh;
  vine: THREE.Mesh;
  done: boolean;
}

interface Cloud {
  x: number;
  z: number;
  t: number;
  mesh: THREE.Mesh;
  tick: number;
}

export class JungleTitan extends Boss {
  readonly id = 'titan';
  readonly kind = 'ground';
  readonly radius = 7;
  readonly hitBottom = 0;
  readonly hitTop = 24;
  readonly aimHeight = 16;
  private readonly pods: BossPart[] = [];
  private openPod = 0;
  private podTimer = 0;
  private podDamage = 0;
  private state: 'idle' | 'slam' | 'spores' | 'seeds' = 'idle';
  private stateTime = 0;
  private fireTimer = 0;
  private spin = 0;
  private next = 0;
  private summonTimer = 10;
  private readonly slams: Slam[] = [];
  private readonly clouds: Cloud[] = [];
  private readonly petals: THREE.Object3D[] = [];
  private readonly bulb = glow('#ff6fb8', {}, 1.2);
  private readonly tmp = new THREE.Vector3();
  private readonly ringGeo = new THREE.RingGeometry(6.3, 7, 40);
  private readonly vineGeo = new THREE.CylinderGeometry(1.4, 2.4, 1, 8);
  private readonly vineMat = toon('#2f7a4e');
  private readonly cloudGeo = new THREE.SphereGeometry(9, 16, 10);
  private readonly cloudMat = glow('#b6ff5a', { transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }, 1);

  constructor(hpMul = 1) {
    super(1200 * hpMul);
    this.salvage = 150;
    this.weight = 0;
    this.dropChance = 0;
    // Gnarled trunk, a crown of petals and a glowing bulb.
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 6.5, 18, 10), this.mat('#3f5a2e'));
    trunk.position.y = 9;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(5.5, 16, 12), this.mat('#6a2f63'));
    crown.position.y = 20;
    crown.scale.y = 0.8;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 12), this.bulb);
    bulb.position.y = 24;
    this.root.add(trunk, crown, bulb);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), this.mat('#e5609c'));
      petal.scale.set(2.2, 0.4, 5.5);
      petal.position.set(Math.cos(a) * 6, 21, Math.sin(a) * 6);
      petal.rotation.y = -a + Math.PI / 2;
      petal.rotation.x = -0.4;
      this.petals.push(petal);
      this.root.add(petal);
    }
    // Roots spreading over the ground.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const root = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.6, 14, 6), this.mat('#3f5a2e', false));
      root.position.set(Math.cos(a) * 7, 1.2, Math.sin(a) * 7);
      root.rotation.set(Math.PI / 2 - 0.15, 0, -a + Math.PI / 2);
      root.rotation.order = 'YXZ';
      this.root.add(root);
    }
    addOutlines(this.root);
  }

  /** The trunk is tough: it takes a fraction of the damage. The open pod is the weak spot. */
  damage(amount: number, blast = false): void {
    Enemy.prototype.damage.call(this, amount * TITAN_ARMORED, blast);
  }

  protected setupParts(ctx: Ctx): void {
    for (let i = 0; i < 3; i++) {
      const pod = new BossPart(1, 3.2, -3, 3.5, true);
      pod.shared = this;
      const shell = new THREE.Mesh(new THREE.SphereGeometry(3, 14, 10), pod.material('#6a2f63'));
      shell.scale.y = 1.2;
      const heart = new THREE.Mesh(new THREE.SphereGeometry(1.7, 12, 10), glow('#ffd36b', {}, 1.6));
      heart.name = 'heart';
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.2, POD_H, 6), pod.material('#3f5a2e', false));
      stalk.position.y = -POD_H / 2;
      pod.look.add(shell, heart, stalk);
      addOutlines(pod.look);
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      pod.data = { angle: a, shell };
      this.pods.push(pod);
      this.addPart(ctx, pod);
      pod.root.position.set(this.root.position.x + Math.cos(a) * POD_R, this.root.position.y + POD_H, this.root.position.z + Math.sin(a) * POD_R);
    }
    this.setOpen(0);
  }

  /** Open one pod (the weak spot); the others close up. */
  private setOpen(i: number): void {
    this.openPod = i;
    this.podTimer = 9;
    this.podDamage = 0;
    for (const [k, pod] of this.pods.entries()) {
      const open = k === i;
      pod.sharedMul = open ? TITAN_WEAK_SPOT : TITAN_ARMORED;
      const shell = pod.data.shell as THREE.Mesh;
      shell.scale.set(open ? 0.75 : 1, open ? 0.6 : 1.2, open ? 0.75 : 1);
      shell.position.y = open ? -1.2 : 0;
    }
  }

  takeShared(amount: number, blast: boolean, part?: BossPart): void {
    super.takeShared(amount, blast);
    if (part !== this.pods[this.openPod]) return;
    this.podDamage += amount;
    // A pod that's taken a beating snaps shut and another one opens.
    if (this.podDamage > this.maxHp * 0.12) this.setOpen((this.openPod + 1 + Math.floor(Math.random() * 2)) % 3);
  }

  protected think(ctx: Ctx): void {
    const { ship, world, dt, shots } = ctx;
    const p = this.root.position;
    const s = ship.root.position;
    const flyY = world.heightAt(s.x, s.z) + HOVER_HEIGHT;
    this.stateTime += dt;
    for (const [i, petal] of this.petals.entries()) petal.rotation.x = -0.4 + Math.sin(this.time * 1.5 + i) * 0.12;
    this.bulb.color.set('#ff6fb8').multiplyScalar(GLOW * (1 + Math.sin(this.time * 3) * 0.3));
    for (const [k, pod] of this.pods.entries()) {
      const heart = pod.look.getObjectByName('heart') as THREE.Mesh;
      const m = heart.material as THREE.MeshBasicMaterial;
      m.color.set(k === this.openPod ? '#ffd36b' : '#5a3a2a').multiplyScalar(GLOW * (k === this.openPod ? 1.4 + Math.sin(this.time * 6) * 0.4 : 0.5));
      pod.root.position.y = p.y + POD_H + Math.sin(this.time * 1.2 + k) * 0.4;
    }
    this.podTimer -= dt;
    if (this.podTimer <= 0) this.setOpen((this.openPod + 1) % 3);

    this.updateSlams(ship, world, dt);
    this.updateClouds(ship, dt);

    this.summonTimer -= dt;
    if (this.summonTimer <= 0) {
      this.summonTimer = this.phase2 ? 11 : 15;
      if (this.adds.length < (this.phase2 ? 9 : 5)) {
        for (let i = 0; i < 4; i++) this.summon(ctx, new Swarmer(1), 28);
        if (this.phase2 && !this.adds.some((a) => a.species === 'thornbloom')) this.summon(ctx, new Thornbloom(1), 40); // (no Pulsars in the jungle)
      }
    }

    switch (this.state) {
      case 'idle':
        this.attackTimer -= dt * (this.phase2 ? 1.4 : 1);
        if (this.attackTimer <= 0 && ship.alive) this.startAttack(ship, flyY);
        break;
      case 'slam':
      case 'spores':
        if (this.stateTime > 1.8) this.toIdle();
        break;
      case 'seeds': {
        // A spiral of seeds from the open pod.
        this.fireTimer -= dt;
        if (this.fireTimer <= 0) {
          this.fireTimer = 0.16;
          this.spin += 0.31;
          const pod = this.pods[this.openPod];
          this.tmp.copy(pod.root.position);
          const arms = this.phase2 ? 5 : 3;
          for (let i = 0; i < arms; i++) {
            const a = this.spin + (i / arms) * Math.PI * 2;
            shots.fire(this.tmp, Math.cos(a), Math.sin(a), 16, s.y, 8, 6, 5);
          }
        }
        if (this.stateTime > 3) this.toIdle();
        break;
      }
    }
  }

  private startAttack(ship: Ship, flyY: number): void {
    const order = ['slam', 'spores', 'seeds', 'slam'] as const;
    const pick = order[this.next++ % order.length];
    this.state = pick;
    this.stateTime = 0;
    const s = ship.root.position;
    if (pick === 'slam') {
      // Tentacles burst up under (and around) the ship.
      const n = this.phase2 ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = i === 0 ? 0 : 9 + Math.random() * 10;
        this.addSlam(s.x + ship.velocity.x * 0.5 + Math.cos(a) * r, s.z + ship.velocity.y * 0.5 + Math.sin(a) * r, flyY, i * 0.15);
      }
    } else if (pick === 'spores') {
      const n = this.phase2 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        this.addCloud(s.x + Math.cos(a) * (6 + i * 10), s.z + Math.sin(a) * (6 + i * 10), flyY);
      }
    } else if (pick === 'seeds') {
      this.fireTimer = 0.3;
    }
  }

  private toIdle(): void {
    this.state = 'idle';
    this.stateTime = 0;
    this.attackTimer = this.phase2 ? 1.5 : 2.3;
  }

  // Slams and clouds are drawn in the titan's own (unrotated) frame, so offsets are world offsets.
  private addSlam(x: number, z: number, flyY: number, delay: number): void {
    const p = this.root.position;
    const marker = new THREE.Mesh(this.ringGeo, warnMat());
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(x - p.x, flyY - p.y - 0.6, z - p.z);
    marker.userData.noOutline = true;
    const vine = new THREE.Mesh(this.vineGeo, this.vineMat);
    vine.visible = false;
    vine.position.set(x - p.x, 0, z - p.z);
    this.root.add(marker, vine);
    this.slams.push({ x, z, t: -delay, marker, vine, done: false });
  }

  private updateSlams(ship: Ship, world: { heightAt: (x: number, z: number) => number }, dt: number): void {
    const p = this.root.position;
    for (let i = this.slams.length - 1; i >= 0; i--) {
      const sl = this.slams[i];
      sl.t += dt;
      const warn = 1.3;
      (sl.marker.material as THREE.MeshBasicMaterial).opacity = sl.t < 0 ? 0 : 0.25 + 0.4 * Math.min(1, sl.t / warn);
      if (sl.t >= warn && !sl.done) {
        sl.done = true;
        // The vine bursts up from the ground through flying height.
        const ground = world.heightAt(sl.x, sl.z);
        const top = ship.root.position.y + 6;
        sl.vine.visible = true;
        sl.vine.scale.set(1, top - ground, 1);
        sl.vine.position.y = ground - p.y + (top - ground) / 2;
        const d = Math.hypot(ship.root.position.x - sl.x, ship.root.position.z - sl.z);
        if (ship.alive && ship.invulnerable <= 0 && d < 7 + ship.radius) ship.damage(20);
      }
      if (sl.t > warn + 0.6) {
        this.root.remove(sl.marker, sl.vine);
        (sl.marker.material as THREE.Material).dispose();
        this.slams.splice(i, 1);
      }
    }
  }

  private addCloud(x: number, z: number, flyY: number): void {
    const p = this.root.position;
    const mesh = new THREE.Mesh(this.cloudGeo, this.cloudMat);
    mesh.position.set(x - p.x, flyY - p.y, z - p.z);
    mesh.scale.setScalar(0.1);
    mesh.userData.noOutline = true;
    this.root.add(mesh);
    this.clouds.push({ x, z, t: 0, mesh, tick: 0 });
  }

  private updateClouds(ship: Ship, dt: number): void {
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i];
      c.t += dt;
      // Puff up over a second, linger, then fade.
      const grow = Math.min(1, c.t / 1);
      c.mesh.scale.setScalar(Math.max(0.1, grow * (1 + Math.sin(c.t * 2) * 0.05)));
      c.tick -= dt;
      const d = Math.hypot(ship.root.position.x - c.x, ship.root.position.z - c.z);
      if (grow >= 1 && c.tick <= 0 && d < 9 && ship.alive && ship.invulnerable <= 0) {
        c.tick = 0.5;
        ship.damage(4);
      }
      if (c.t > 8) {
        this.root.remove(c.mesh);
        this.clouds.splice(i, 1);
      }
    }
  }
}

// ---------------------------------------------------------------- Sandworm (desert)

const WORM_HEIGHT = 20; // how far the head rises above the sand
const BREATH_RANGE = 152;
/** Breath wedge half-widths (radians): the single blast, and each of the three below half health (both 50° wide). */
const WORM_BREATH_HALF = (25 * Math.PI) / 180;
const WORM_TRIPLE_HALF = (25 * Math.PI) / 180;
/** How fast it turns after you while aiming, and while blasting (radians per second). */
const WORM_AIM_TURN = (75 * Math.PI) / 180;
const WORM_SWEEP = (20 * Math.PI) / 180;
const WORM_SWEEP_TRIPLE = (15 * Math.PI) / 180;

/** Turn angle `a` toward `target` by at most `step` (the short way round). */
function turnToward(a: number, target: number, step: number): number {
  const d = Math.atan2(Math.sin(target - a), Math.cos(target - a));
  return a + Math.max(-step, Math.min(step, d));
} // the sand spray reaches a long way
const VORTEX_RADIUS = 22;
/** Half-width (radians) of the stream of sand; it sweeps across a wider wedge. */
const BREATH_BAND = 0.3;
/** Warnings drawn on the sand: plain (not additive) red, which shows up on bright sand. */
function sandWarn(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: '#e8102a', transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
}

/**
 * Its attacks are all its own:
 *   Ambush      the dust swells and a red ring flashes, then it bursts up right there.
 *   Sand breath a red wedge marks where it's aiming (it turns after you, but you can slip out),
 *               then a long blast of sand fills it and sweeps slowly after you (phase 2:
 *               three thinner wedges spread evenly around it).
 *   Sinkhole    as it digs back down it leaves a swirling quicksand pit that drags you toward
 *               the middle, which hurts (phase 2: pulls from twice as far and harder, a 4× hurting middle, lasts longer).
 */
/** The Sandworm's health and how hard all its attacks hit (owner: ×3 health, ×2 damage). */
const WORM_HP = 2700;
const WORM_HURT = 2;

export class Sandworm extends Boss {
  readonly id = 'worm';
  readonly kind = 'ground';
  readonly radius = 5;
  readonly aimHeight = 12;
  /** 0 = under the sand, 1 = fully up. */
  private rise = 0;
  private state: 'burrow' | 'tell' | 'emerge' | 'aim' | 'breath' | 'sink' = 'burrow';
  private t = 0;
  private aimAngle = 0;
  private tick = 0;
  private readonly target = new THREE.Vector2();
  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly dust = new THREE.Group();
  private readonly puffs: THREE.Mesh[] = [];
  private readonly warn: THREE.Mesh;
  private readonly warnMaterial = sandWarn();
  private readonly maw = glow(ENEMY_GLOW, {}, 1.8);
  private readonly tmp = new THREE.Vector3();
  // Sand breath: ground wedges (red while aiming, sand while blasting).
  /** The breath's wedges: one normally, three spread around it below half health. */
  private readonly cones: { group: THREE.Group; mesh: THREE.Mesh; streams: THREE.Mesh[] }[] = [];
  private readonly coneWarn = sandWarn();
  private readonly coneSand = new THREE.MeshBasicMaterial({ color: '#fff0c8', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  // Sinkhole: swirling rings, placed in world space (the worm moves on without it).
  private readonly vortex = new THREE.Group();
  private readonly vortexRings: THREE.Object3D[] = [];
  private readonly vortexAt = new THREE.Vector2();
  private vortexT = -1;
  private vortexTick = 0;
  /** The sinkhole's size (4× below half health). */
  private vortexScale = 1;
  /** The sinkhole's hurting middle (4× below half health, while the pull area is only 2×). */
  private vortexCore = 1;
  private readonly pit: THREE.Mesh;
  /** Where it stays: the middle circle of its arena (set when it spawns). */
  home: { x: number; z: number; r: number } | null = null;

  get aimable(): boolean {
    return this.exposed;
  }
  /** Only hittable while it's up out of the sand. */
  get exposed(): boolean {
    return this.rise > 0.35;
  }
  get hitBottom(): number {
    return this.exposed ? 0 : -999;
  }
  get hitTop(): number {
    return this.exposed ? WORM_HEIGHT * this.rise + 3 : -998;
  }
  /** Half the breath wedge's width (radians): 25° each side, for the single and each of the three. */
  private get halfAngle(): number {
    return this.phase2 ? WORM_TRIPLE_HALF : WORM_BREATH_HALF;
  }

  constructor(hpMul = 1) {
    super(WORM_HP * hpMul);
    this.salvage = 150;
    this.weight = 0;
    this.dropChance = 0;
    // A segmented body curving up out of the ground, ending in a round, toothed maw.
    const n = 8;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const r = 3.4 - k * 0.6;
      const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), this.mat(i % 2 ? ENEMY_COLORS.body : ENEMY_COLORS.armor));
      seg.position.set(Math.sin(k * 1.4) * 2.5, k * WORM_HEIGHT, 0);
      seg.scale.y = 0.85;
      this.body.add(seg);
    }
    const skull = new THREE.Mesh(new THREE.SphereGeometry(3.8, 16, 12), this.mat(ENEMY_COLORS.armor));
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(2.6, 20), this.maw);
    mouth.rotation.x = -Math.PI / 2;
    mouth.position.y = 3.3;
    this.head.add(skull, mouth);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.8, 5), this.mat('#f1e3c2'));
      tooth.position.set(Math.cos(a) * 2.9, 3.6, Math.sin(a) * 2.9);
      tooth.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
      this.head.add(tooth);
    }
    this.head.position.set(Math.sin(1.4) * 2.5, WORM_HEIGHT + 1, 0);
    this.body.add(this.head);
    this.body.visible = false;
    this.root.add(this.body);
    // The dust cloud that travels with it under the sand.
    const dustMat = new THREE.MeshBasicMaterial({ color: '#d9b07a', transparent: true, opacity: 0.55, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(2.2 + (i % 3) * 0.6, 10, 8), dustMat);
      puff.userData.noOutline = true;
      this.puffs.push(puff);
      this.dust.add(puff);
    }
    this.root.add(this.dust);
    // Where it's about to surface.
    this.warn = new THREE.Mesh(new THREE.RingGeometry(6.6, 8, 40), this.warnMaterial);
    this.warn.rotation.x = -Math.PI / 2;
    this.warn.position.y = 3; // above the sand's bumps, so it's never hidden
    this.warn.visible = false;
    this.warn.userData.noOutline = true;
    this.root.add(this.warn);
    // The breath wedges (pointing along +x before they're turned toward the aim), each with
    // streaks of sand flying down its middle.
    const wedgeGeo = new THREE.CircleGeometry(BREATH_RANGE, 40, -BREATH_BAND, BREATH_BAND * 2);
    const streakGeo = new THREE.SphereGeometry(1, 8, 6);
    for (let c = 0; c < 3; c++) {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(wedgeGeo, this.coneWarn);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 3;
      mesh.userData.noOutline = true;
      group.add(mesh);
      const streams: THREE.Mesh[] = [];
      for (let i = 0; i < 22; i++) {
        const st = new THREE.Mesh(streakGeo, this.coneSand);
        st.userData.noOutline = true;
        streams.push(st);
        group.add(st);
      }
      group.visible = false;
      this.root.add(group);
      this.cones.push({ group, mesh, streams });
    }
    // The sinkhole: rings of sand swirling inward around a dark middle.
    const pitMat = new THREE.MeshBasicMaterial({ color: '#4a2f1c', transparent: true, opacity: 0.75, depthWrite: false });
    const pit = (this.pit = new THREE.Mesh(new THREE.CircleGeometry(4, 24), pitMat));
    pit.rotation.x = -Math.PI / 2;
    pit.position.y = 0.35;
    pit.userData.noOutline = true;
    this.vortex.add(pit);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#c8935a', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      // A broken ring (three arcs) so you can see it spin.
      const ring = new THREE.Group();
      for (let j = 0; j < 3; j++) {
        const arc = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 20, 1, (j / 3) * Math.PI * 2, 1.4), ringMat);
        arc.rotation.x = -Math.PI / 2;
        arc.userData.noOutline = true;
        ring.add(arc);
      }
      ring.position.y = 0.3 + i * 0.02;
      this.vortexRings.push(ring);
      this.vortex.add(ring);
    }
    this.vortex.visible = false;
    this.root.add(this.vortex);
    addOutlines(this.body);
  }

  damage(amount: number, blast = false): void {
    if (!this.exposed) return; // safe under the sand
    super.damage(amount, blast);
  }

  objectiveLine(): string {
    if (this.exposed) return `SHOOT ${this.name} NOW!`;
    if (this.vortexT >= 0) return 'STAY OUT OF THE SINKHOLE!';
    return 'WATCH THE DUST: IT SURFACES THERE';
  }

  /** The ship's flying height (warnings are drawn there, so they line up with it on screen). */
  private flyY = 30;

  protected think({ ship, world, dt, effects }: Ctx): void {
    const p = this.root.position;
    const s = ship.root.position;
    p.y = world.heightAt(p.x, p.z);
    this.flyY = s.y;
    this.warn.position.y = this.flyY - 2 - p.y;
    this.t += dt;
    const fast = this.phase2 ? 1.35 : 1;
    // The dust: churning puffs over the spot, bigger just before it surfaces.
    const churn = this.state === 'tell' ? 1.5 + this.t : this.state === 'burrow' ? 1 : 0.5;
    this.dust.visible = this.state === 'burrow' || this.state === 'tell' || this.state === 'emerge' || this.state === 'sink';
    this.puffs.forEach((puff, i) => {
      const a = this.time * (1.5 + i * 0.3) + i;
      puff.position.set(Math.cos(a) * 2.6 * churn, 1 + Math.abs(Math.sin(a * 1.3)) * 1.6 * churn, Math.sin(a) * 2.6 * churn);
      puff.scale.setScalar(0.7 + 0.35 * churn);
    });

    switch (this.state) {
      case 'burrow': {
        // Tunnel toward where the ship is heading.
        if (this.t <= dt) {
          const a = Math.random() * Math.PI * 2;
          this.target.set(s.x + ship.velocity.x * 0.8 + Math.cos(a) * 4, s.z + ship.velocity.y * 0.8 + Math.sin(a) * 4);
          // It never leaves its circle: if you're outside, it heads for the nearest edge.
          const h = this.home;
          if (h) {
            const hx = this.target.x - h.x;
            const hz = this.target.y - h.z;
            const hd = Math.hypot(hx, hz);
            if (hd > h.r) this.target.set(h.x + (hx / hd) * h.r, h.z + (hz / hd) * h.r);
          }
        }
        const dx = this.target.x - p.x;
        const dz = this.target.y - p.z;
        const d = Math.hypot(dx, dz);
        const step = 16 * fast * dt;
        if (d > step) {
          p.x += (dx / d) * step;
          p.z += (dz / d) * step;
        }
        if ((d <= step && this.t > 1) || this.t > 4.5) this.go('tell');
        break;
      }
      case 'tell':
        // Ambush: the ring flashes where it's about to burst out.
        this.warn.visible = true;
        this.warnMaterial.opacity = 0.35 + 0.5 * Math.abs(Math.sin(this.t * 9));
        if (this.t > 1.2 / fast) {
          this.warn.visible = false;
          this.go('emerge');
          effects.explosion(this.tmp.set(p.x, p.y + 2, p.z), 7, p.y);
          const d = Math.hypot(s.x - p.x, s.z - p.z);
          if (ship.alive && ship.invulnerable <= 0 && d < 8 + ship.radius) ship.damage(22 * WORM_HURT);
        }
        break;
      case 'emerge':
        this.rise = Math.min(1, this.t / 0.45);
        if (this.rise >= 1) {
          this.aimAngle = Math.atan2(s.z - p.z, s.x - p.x); // it comes up facing you
          this.go('aim');
        }
        break;
      case 'aim':
        // Rear back and mark the wedge it's about to blast. It turns after you (quickly, but
        // you can slip out of the red), and the aim locks just before it fires.
        if (this.t < 0.6) this.aimAngle = turnToward(this.aimAngle, Math.atan2(s.z - p.z, s.x - p.x), WORM_AIM_TURN * dt);
        this.face(this.aimAngle);
        this.coneWarn.opacity = 0.35 + 0.3 * Math.abs(Math.sin(this.t * 8));
        // Three of them, spread evenly around it, below half health.
        this.showCones(this.aimAngle, true);
        if (this.t > 1.1 / fast) {
          this.go('breath');
          this.tick = 0;
        }
        break;
      case 'breath': {
        // Sand blasts out over the warned wedge, which then sweeps slowly after you (you can
        // outrun it sideways). The damage is exactly the sand you see.
        const len = this.phase2 ? 2 : 1.6;
        this.aimAngle = turnToward(this.aimAngle, Math.atan2(s.z - p.z, s.x - p.x), (this.phase2 ? WORM_SWEEP_TRIPLE : WORM_SWEEP) * dt);
        const centre = this.aimAngle;
        this.face(centre);
        this.coneSand.opacity = 0.55 + 0.12 * Math.sin(this.t * 30);
        this.showCones(centre, false);
        this.tick -= dt;
        if (this.tick <= 0 && ship.alive && ship.invulnerable <= 0) {
          if (this.coneAngles(centre).some((a) => this.inWedge(s.x - p.x, s.z - p.z, a))) {
            ship.damage(5 * WORM_HURT);
            this.tick = 0.25;
          }
        }
        if (this.t > len + 0.3) {
          for (const c of this.cones) c.group.visible = false;
          this.go('sink');
          // Sinkhole: the sand caves in where it's digging down.
          this.vortexAt.set(p.x, p.z);
          this.vortexScale = this.phase2 ? 2 : 1; // below half health: pulls from twice as far…
          this.vortexCore = this.phase2 ? 4 : 1; // …and its hurting middle is 4× the size
          this.vortexT = 0;
          this.vortexTick = 0;
        }
        break;
      }
      case 'sink':
        // Slowly digs back down (still hittable until it's mostly under).
        this.rise = Math.max(0, 1 - this.t / 2.6);
        if (this.rise <= 0) this.go('burrow');
        break;
    }
    this.body.visible = this.rise > 0;
    this.body.position.y = -WORM_HEIGHT * (1 - this.rise) - 1;
    this.updateVortex(ship, world, dt);
  }

  /** The breath's directions: one, or three spread evenly around it below half health. */
  private coneAngles(dir: number): number[] {
    return this.phase2 ? [dir, dir + (Math.PI * 2) / 3, dir - (Math.PI * 2) / 3] : [dir];
  }

  /** Point the breath wedges: as red warnings (covering the whole sweep) or blasting sand. */
  /** How much the wedge mesh is stretched sideways to cover the whole sweep. */
  private get wedgeStretch(): number {
    return Math.tan(this.halfAngle) / Math.tan(BREATH_BAND);
  }

  /** Is (dx, dz) from the worm inside the wedge pointing along `angle`? Exactly the drawn shape. */
  private inWedge(dx: number, dz: number, angle: number): boolean {
    const u = dx * Math.cos(angle) + dz * Math.sin(angle); // along the wedge
    const v = (-dx * Math.sin(angle) + dz * Math.cos(angle)) / this.wedgeStretch; // across, unstretched
    return u > 0 && u * u + v * v < BREATH_RANGE * BREATH_RANGE && Math.abs(Math.atan2(v, u)) < BREATH_BAND;
  }

  private showCones(dir: number, warning: boolean): void {
    const angles = this.coneAngles(dir);
    const stretch = this.wedgeStretch;
    const halfWidth = Math.tan(BREATH_BAND) * stretch; // across the wedge, per unit along it
    this.cones.forEach((c, n) => {
      c.group.visible = n < angles.length;
      if (!c.group.visible) return;
      c.group.rotation.y = -angles[n];
      c.group.position.y = this.flyY - 2 - this.root.position.y; // at flying height, so it lines up with the ship
      c.mesh.position.y = 0;
      c.mesh.material = warning ? this.coneWarn : this.coneSand;
      c.mesh.scale.set(1, stretch, 1);
      c.streams.forEach((st, i) => {
        st.visible = !warning;
        if (warning) return;
        // Streaks of sand fanning out across the whole wedge.
        const cycle = this.t * 1.4 + i / c.streams.length;
        const f = cycle % 1;
        const side = Math.sin(i * 2.39 + Math.floor(cycle) * 1.7);
        st.position.set(f * BREATH_RANGE, 1 + Math.sin(i * 7.3) * 1.5, side * f * BREATH_RANGE * halfWidth * 0.85);
        st.scale.set(2.4 + f * 6, 0.9 + f * 2, 0.9 + f * 3);
      });
    });
  }

  private face(angle: number): void {
    // The model's head leans along its local +x.
    this.body.rotation.y = -angle;
  }

  /** The sinkhole drags the ship toward its middle; the middle hurts. */
  private updateVortex(ship: Ctx['ship'], _world: Ctx['world'], dt: number): void {
    if (this.vortexT < 0) {
      this.vortex.visible = false;
      return;
    }
    this.vortexT += dt;
    const life = this.phase2 ? 6 : 4.5;
    const grow = Math.min(1, this.vortexT / 0.8) * Math.min(1, (life - this.vortexT) / 0.6);
    const p = this.root.position;
    const vx = this.vortexAt.x;
    const vz = this.vortexAt.y;
    const k = this.vortexScale;
    const R = VORTEX_RADIUS * k;
    this.vortex.visible = true;
    this.vortex.position.set(vx - p.x, this.flyY - 3 - p.y, vz - p.z); // at flying height, like the other warnings
    this.pit.scale.setScalar(this.vortexCore);
    this.vortexRings.forEach((ring, i) => {
      // Rings shrink toward the middle and spin, over and over.
      const f = 1 - ((this.vortexT * 0.5 + i / this.vortexRings.length) % 1);
      ring.scale.setScalar(Math.max(0.01, (4 + f * (VORTEX_RADIUS - 4)) * k * grow));
      ring.rotation.y = this.vortexT * (2 + i * 0.4);
    });
    const s = ship.root.position;
    const dx = vx - s.x;
    const dz = vz - s.z;
    const d = Math.hypot(dx, dz);
    if (ship.alive && d < R && d > 0.5) {
      const pull = (this.phase2 ? 11 : 7.5) * (0.4 + 0.6 * (1 - d / R)) * grow;
      const step = Math.min(d, pull * dt);
      s.x += (dx / d) * step;
      s.z += (dz / d) * step;
    }
    this.vortexTick -= dt;
    if (d < 4.5 * this.vortexCore && this.vortexTick <= 0 && ship.alive && ship.invulnerable <= 0 && grow > 0.5) {
      ship.damage(6 * WORM_HURT);
      this.vortexTick = 0.5;
    }
    if (this.vortexT > life) this.vortexT = -1;
  }

  private go(state: Sandworm['state']): void {
    this.state = state;
    this.t = 0;
  }
}

// ---------------------------------------------------------------- Frost Wyrm (ice planet)

/** Body segments behind the head, and the gap between them along its path. */
const WYRM_SEGMENTS = 5;
const WYRM_SPACING = 5.6;
/** How much of its health the body segments hold between them (the head holds the rest). */
const WYRM_BODY_SHARE = 0.8;
const WYRM_SPEED = 30;
const WYRM_TURN = 1.8; // radians per second
const BREATH_LEN = 58;
const BREATH_HALF_WIDTH = 4.5;
const RING_SPEED = 32;
const RING_MAX = 150;
const RING_BAND = 2.6;
/** The ice ring's gaps: this many, evenly spaced, each this wide (so there's always one nearby). */
const RING_GAPS = 4;
const RING_GAP = (40 * Math.PI) / 180;
// Deep blues, so it stands out against the white snow (the cores glow bright cyan).
const ICE = '#3f78c4';
const ICE_DEEP = '#1c3466';
const CORE = '#5fe3ff';

interface WyrmChain {
  x: number;
  z: number;
  /** Heading (forward is (-sin, -cos), like the ship). */
  yaw: number;
  /** Where it's been, newest first, about half a unit apart. */
  trail: THREE.Vector2[];
  segs: BossPart[];
  /** The second wyrm's head (the first's is the boss itself). */
  headPart: BossPart | null;
  headModel: THREE.Object3D;
  /** Its wings (pivots at the shoulders), flapping as it flies. */
  wings: THREE.Object3D[];
  state: 'roam' | 'aim' | 'breath';
  t: number;
  /** Seconds until its next attack. */
  next: number;
  orbit: number;
  lane: THREE.Mesh;
  mist: THREE.Mesh;
  tick: number;
  bite: number;
}

interface IceRing {
  x: number;
  z: number;
  r: number;
  /** Where its gaps are (angles from its middle). */
  gaps: number[];
  hit: boolean;
  group: THREE.Group;
}

/**
 * The ice planet's boss: a long serpent of ice plates, looping through the air after you.
 *   Weak spots  each body segment has a glowing core; shoot one out and that segment shatters,
 *               so the wyrm gets shorter. The armored head only takes half damage until its
 *               body is gone.
 *   Frost breath it turns its head toward you (a red lane warns where), then breathes a stream
 *               of freezing mist: caught in it, you're slowed to a crawl for a few seconds.
 *   Ice ring    a ring of icicles bursts out from its head and races outward, with four gaps to
 *               fly through (or barrel-roll through the ice).
 *   Below half health it splits in two: the back half grows a head of its own and hunts you
 *   too.
 */
export class FrostWyrm extends Boss {
  readonly id = 'wyrm';
  readonly kind = 'drone';
  readonly radius = 4.4;
  readonly hitBottom = -3.5;
  readonly hitTop = 3.5;
  readonly aimHeight = 0;
  private readonly chains: WyrmChain[] = [];
  private readonly rings: IceRing[] = [];
  private ringsToCast = 0;
  private ringDelay = 0;
  private split = false;
  private home = new THREE.Vector2();
  private flyY = 35;
  private readonly segLimit: number;
  private readonly breaks: THREE.Vector3[] = [];
  private readonly warnMaterial = warnMat();
  private readonly mistMat = new THREE.MeshBasicMaterial({ color: '#2f9bff', transparent: true, opacity: 0.55, depthWrite: false });
  private readonly iceMat = new THREE.MeshBasicMaterial({ color: '#1f6fd6' });
  private readonly icicleGeo = new THREE.ConeGeometry(1.1, 5, 5);
  private readonly tmp = new THREE.Vector3();
  private frostTick = 0;
  private attack = 0;

  constructor(hpMul = 1) {
    super(1600 * hpMul);
    this.salvage = 150;
    this.weight = 0;
    this.dropChance = 0;
    this.segLimit = (this.maxHp * WYRM_BODY_SHARE) / WYRM_SEGMENTS;
    const head = this.buildHead((c, f) => this.mat(c, f));
    this.root.add(head);
    this.chains.push(this.makeChain(head, null));
  }

  /** A horned, toothed dragon head pointing along -z, with red eyes. */
  private buildHead(mat: (c: string, flashes?: boolean) => THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const skull = new THREE.Mesh(new THREE.SphereGeometry(3.4, 16, 12), mat(ICE));
    skull.scale.set(1, 0.75, 1.5);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(2.2, 5, 8), mat(ICE_DEEP));
    snout.rotation.x = -Math.PI / 2;
    snout.position.z = -5.5;
    g.add(skull, snout);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.7, 5, 6), mat('#eef9ff'));
      horn.position.set(s * 2, 2.2, 2);
      horn.rotation.set(-1, 0, s * -0.4);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), glow(ENEMY_GLOW, {}, 1.8));
      eye.position.set(s * 1.6, 1, -2.6);
      g.add(horn, eye);
    }
    for (let i = 0; i < 6; i++) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.4, 5), mat('#ffffff', false));
      fang.rotation.x = Math.PI;
      fang.position.set((i - 2.5) * 0.6, -1.2, -5.2 + Math.abs(i - 2.5) * 0.5);
      g.add(fang);
    }
    addOutlines(g);
    return g;
  }

  private makeChain(headModel: THREE.Object3D, headPart: BossPart | null): WyrmChain {
    const lane = new THREE.Mesh(new THREE.BoxGeometry(BREATH_HALF_WIDTH * 2, 0.2, BREATH_LEN), this.warnMaterial);
    const mist = new THREE.Mesh(new THREE.BoxGeometry(BREATH_HALF_WIDTH * 2, 1.4, BREATH_LEN), this.mistMat);
    for (const m of [lane, mist]) {
      m.visible = false;
      m.userData.noOutline = true;
      this.root.add(m);
    }
    const wings = this.buildWings(headModel, headPart ? 0.8 : 1);
    return { x: 0, z: 0, yaw: 0, trail: [], segs: [], headPart, headModel, wings, state: 'roam', t: 0, next: 2.5, orbit: Math.random() * Math.PI * 2, lane, mist, tick: 0, bite: 0 };
  }

  /**
   * A pair of bat-like ice wings at the back of the head: a bony arm along the front edge and a
   * see-through membrane. Returns the shoulder pivots (they flap by rolling around z).
   */
  private buildWings(onto: THREE.Object3D, size: number): THREE.Object3D[] {
    const membrane = new THREE.MeshBasicMaterial({ color: '#2f86e0', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    const bone = new THREE.MeshBasicMaterial({ color: '#1c3466' });
    const shape = new THREE.Shape();
    // The wing's outline, from the shoulder (0, 0) out to the tip (x = span), scalloped at the back.
    shape.moveTo(0, -1);
    shape.lineTo(11, -2.5);
    shape.lineTo(13, 1.5);
    shape.lineTo(9.5, 1);
    shape.lineTo(8, 3.5);
    shape.lineTo(5, 2.2);
    shape.lineTo(3, 4.5);
    shape.lineTo(0, 2.5);
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(Math.PI / 2); // lie flat, the leading edge facing forward (-z)
    const pivots: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 2.2 * size, 1.2 * size, 3 * size);
      const wing = new THREE.Mesh(geo, membrane);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 12, 6), bone);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(6, 0, -1.6);
      arm.rotation.y = 0.12;
      for (const m of [wing, arm]) m.userData.noOutline = true;
      const holder = new THREE.Group();
      holder.add(wing, arm);
      holder.scale.set(side * size, size, size); // the left wing is the right one mirrored
      pivot.add(holder);
      pivot.userData.side = side;
      onto.add(pivot);
      pivots.push(pivot);
    }
    return pivots;
  }

  /** One body segment: an ice-plated ball with spikes on its back and a glowing core. */
  private makeSegment(ctx: Ctx, size: number): BossPart {
    const part = new BossPart(1, 3.2 * size, -3 * size, 3 * size, false);
    part.shared = this;
    const body = new THREE.Mesh(new THREE.SphereGeometry(3 * size, 14, 10), part.material(ICE_DEEP));
    body.scale.set(1, 0.8, 1.2);
    const plate = new THREE.Mesh(new THREE.SphereGeometry(2.4 * size, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), part.material(ICE));
    plate.position.y = 0.6 * size;
    const core = new THREE.Mesh(new THREE.SphereGeometry(1.3 * size, 12, 10), glow(CORE, {}, 2));
    core.position.y = 1.2 * size;
    part.look.add(body, plate, core);
    for (const k of [-1, 0, 1]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.6 * size, 2.6 * size, 5), part.material('#eef9ff', false));
      spike.position.set(k * 1.4 * size, 2.4 * size, 0);
      spike.rotation.z = k * -0.35;
      part.look.add(spike);
    }
    addOutlines(part.look);
    part.data = { dmg: 0 };
    this.addPart(ctx, part);
    return part;
  }

  protected setupParts(ctx: Ctx): void {
    const p = this.root.position;
    this.home.set(p.x, p.z);
    const c = this.chains[0];
    c.x = p.x;
    c.z = p.z;
    for (let i = 0; i < WYRM_SEGMENTS; i++) c.segs.push(this.makeSegment(ctx, 1 - (i / WYRM_SEGMENTS) * 0.35));
    // A straight trail behind it to start with.
    for (let i = 0; i < 200; i++) c.trail.push(new THREE.Vector2(p.x, p.z + i * 0.5));
  }

  private get bodyLeft(): number {
    return this.chains.reduce((n, c) => n + c.segs.length + (c.headPart ? 1 : 0), 0);
  }

  /** The armored head takes half damage while any of the body is left. */
  damage(amount: number, blast = false): void {
    super.damage(this.bodyLeft > 0 ? amount * 0.5 : amount, blast);
  }

  /** A hit on a segment (or the second head): when it's taken its share, it shatters. */
  takeShared(amount: number, blast: boolean, part?: BossPart): void {
    super.takeShared(amount, blast, part);
    if (!part || !part.alive) return;
    const d = part.data as { dmg: number };
    d.dmg += amount;
    if (d.dmg >= this.segLimit) this.shatter(part);
  }

  private shatter(part: BossPart): void {
    part.alive = false;
    this.breaks.push(part.root.position.clone());
    for (const c of this.chains) {
      if (c.headPart === part) {
        // The second head breaks: its whole body goes with it.
        for (const s of c.segs) {
          s.alive = false;
          this.breaks.push(s.root.position.clone());
        }
        c.segs = [];
      }
    }
  }

  objectiveLine(): string {
    return this.bodyLeft > 0 ? 'SHOOT THE GLOWING CORES ON ITS BODY' : `FINISH OFF THE ${this.name}'S HEAD`;
  }

  blips(out: Blip[]): void {
    for (const c of this.chains) if (!c.headPart || c.headPart.alive) out.push({ x: c.x, z: c.z, kind: 'target' });
  }

  protected think(ctx: Ctx): void {
    const { ship, world, dt, effects } = ctx;
    const s = ship.root.position;
    const p = this.root.position;
    this.flyY = world.heightAt(p.x, p.z) + HOVER_HEIGHT + 3;
    const fast = this.phase2 ? 1.2 : 1;

    // Shattered segments burst into ice.
    for (const at of this.breaks) effects.explosion(at, 6, world.heightAt(at.x, at.z));
    this.breaks.length = 0;

    // Below half health: the back half breaks away and grows a head of its own.
    if (this.phase2 && !this.split) {
      this.split = true;
      const a = this.chains[0];
      if (a.segs.length >= 2) {
        const cut = Math.ceil(a.segs.length / 2);
        const tail = a.segs.splice(cut);
        const headPart = new BossPart(1, 4, -3.5, 3.5, false);
        headPart.shared = this;
        headPart.sharedMul = 0.5; // armored, like the first head
        headPart.data = { dmg: -this.segLimit }; // takes two segments' worth to break
        const model = this.buildHead((c, f) => headPart.material(c, f));
        model.scale.setScalar(0.8);
        headPart.look.add(model);
        this.addPart(ctx, headPart);
        const b = this.makeChain(headPart.look, headPart);
        b.segs = tail;
        const from = Math.min(a.trail.length - 1, Math.round(((cut + 0.5) * WYRM_SPACING) / 0.5));
        b.trail = a.trail.slice(from).map((v) => v.clone());
        b.x = b.trail[0].x;
        b.z = b.trail[0].y;
        b.yaw = a.yaw + Math.PI * 0.6;
        b.next = 1.5;
        this.chains.push(b);
        ctx.hud?.show('THE FROST WYRM SPLITS IN TWO!', 2.2);
      }
    }

    for (const [n, c] of this.chains.entries()) {
      if (c.headPart && !c.headPart.alive) {
        c.lane.visible = c.mist.visible = false;
        continue;
      }
      c.segs = c.segs.filter((x) => x.alive);
      this.fly(c, n, ctx, fast);
      // Flap: big slow beats while cruising, quicker while it breathes.
      const beat = this.time * (c.state === 'roam' ? 5 : 8) + n;
      for (const w of c.wings) w.rotation.z = (w.userData.side as number) * (0.15 + Math.sin(beat) * 0.55);
      if (n === 0) {
        // The first head is the boss itself.
        p.x = c.x;
        p.z = c.z;
        p.y = this.flyY + Math.sin(this.time * 1.6) * 0.8;
        c.headModel.rotation.y = c.yaw;
      }
      this.breathe(c, ctx, fast);
      // Biting: flying into a head hurts.
      c.bite = Math.max(0, c.bite - dt);
      if (c.bite <= 0 && ship.alive && ship.invulnerable <= 0 && Math.hypot(s.x - c.x, s.z - c.z) < 5 + ship.radius) {
        ship.damage(12);
        c.bite = 1;
      }
    }
    const a = this.chains[0];

    // Ice rings: cast between breaths, by the first head.
    this.attack -= dt;
    if (a.state === 'roam' && this.attack <= 0 && this.ringsToCast === 0) {
      this.attack = (this.phase2 ? 6 : 7.5) / fast;
      this.ringsToCast = this.phase2 ? 2 : 1;
      this.ringDelay = 0.4;
    }
    if (this.ringsToCast > 0) {
      this.ringDelay -= dt;
      if (this.ringDelay <= 0) {
        this.ringsToCast--;
        this.ringDelay = 1.1;
        this.castRing(a.x, a.z, Math.atan2(s.z - a.z, s.x - a.x));
      }
    }
    this.updateRings(ctx);

    // Slowed by frost: a little sparkle of ice around the ship.
    if (ship.slowTime > 0) {
      this.frostTick -= dt;
      if (this.frostTick <= 0) {
        this.frostTick = 0.12;
        effects.spark(this.tmp.set(s.x + (Math.random() - 0.5) * 3, s.y, s.z + (Math.random() - 0.5) * 3), '#bff4ff', 1.2);
      }
    }
  }

  /** Steer a head, then lay its body along the path it's flown. */
  private fly(c: WyrmChain, n: number, { ship, world, dt }: Ctx, fast: number): void {
    const s = ship.root.position;
    // Loop around you (each head on its own circle), heading home if it strays too far.
    c.orbit += dt * (0.5 + n * 0.15) * (n % 2 ? -1 : 1);
    let tx = s.x + Math.cos(c.orbit) * (34 + n * 10);
    let tz = s.z + Math.sin(c.orbit) * (34 + n * 10);
    if (Math.hypot(c.x - this.home.x, c.z - this.home.y) > 90) {
      tx = this.home.x;
      tz = this.home.y;
    }
    // While breathing it turns toward you instead (slowly).
    if (c.state !== 'roam') {
      tx = s.x;
      tz = s.z;
    }
    const want = Math.atan2(-(tx - c.x), -(tz - c.z));
    const turn = c.state === 'roam' ? WYRM_TURN : c.state === 'aim' ? 1.4 : 0.5;
    const d = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw));
    c.yaw += Math.max(-turn * dt, Math.min(turn * dt, d));
    const speed = WYRM_SPEED * fast * (c.state === 'roam' ? 1 : 0.35);
    c.x += -Math.sin(c.yaw) * speed * dt;
    c.z += -Math.cos(c.yaw) * speed * dt;
    // Record the path.
    const last = c.trail[0];
    if (!last || Math.hypot(c.x - last.x, c.z - last.y) >= 0.5) c.trail.unshift(new THREE.Vector2(c.x, c.z));
    const keep = Math.ceil(((c.segs.length + 2) * WYRM_SPACING) / 0.5) + 20;
    if (c.trail.length > keep) c.trail.length = keep;
    // The second head is a part: move it.
    if (c.headPart) {
      c.headPart.root.position.set(c.x, world.heightAt(c.x, c.z) + HOVER_HEIGHT + 3 + Math.sin(this.time * 1.6 + 2) * 0.8, c.z);
      c.headPart.look.rotation.y = c.yaw;
    }
    // Each segment sits further back along the path, bobbing like it's swimming.
    c.segs.forEach((seg, i) => {
      const k = Math.min(c.trail.length - 2, Math.round(((i + 1) * WYRM_SPACING) / 0.5));
      const at = c.trail[Math.max(0, k)];
      const ahead = c.trail[Math.max(0, k - 2)];
      const y = world.heightAt(at.x, at.y) + HOVER_HEIGHT + 3 + Math.sin(this.time * 3 - i * 0.7) * 1.2;
      seg.root.position.set(at.x, y, at.y);
      seg.look.rotation.y = Math.atan2(-(ahead.x - at.x), -(ahead.y - at.y));
    });
  }

  /** Frost breath: a red lane where it's about to breathe, then freezing mist that slows you. */
  private breathe(c: WyrmChain, { ship, dt }: Ctx, fast: number): void {
    const s = ship.root.position;
    c.t += dt;
    c.next -= dt;
    const place = (m: THREE.Mesh) => {
      const fx = -Math.sin(c.yaw);
      const fz = -Math.cos(c.yaw);
      m.position.set(c.x + fx * (BREATH_LEN / 2 + 3) - this.root.position.x, this.flyY - 1 - this.root.position.y, c.z + fz * (BREATH_LEN / 2 + 3) - this.root.position.z);
      m.rotation.y = c.yaw;
    };
    if (c.state === 'roam') {
      c.lane.visible = c.mist.visible = false;
      if (c.next <= 0 && this.ringsToCast === 0 && Math.hypot(s.x - c.x, s.z - c.z) < 70) {
        c.state = 'aim';
        c.t = 0;
      }
    } else if (c.state === 'aim') {
      c.lane.visible = true;
      this.warnMaterial.opacity = 0.3 + 0.35 * Math.abs(Math.sin(c.t * 9));
      place(c.lane);
      if (c.t > 1 / fast) {
        c.state = 'breath';
        c.t = 0;
        c.tick = 0;
        c.lane.visible = false;
      }
    } else {
      c.mist.visible = true;
      this.mistMat.opacity = 0.5 + 0.15 * Math.sin(c.t * 25);
      place(c.mist);
      c.tick -= dt;
      if (c.tick <= 0 && ship.alive && ship.invulnerable <= 0 && this.inLane(ship, c.x, c.z, c.yaw, BREATH_LEN + 3, BREATH_HALF_WIDTH)) {
        ship.damage(3);
        ship.slowTime = Math.max(ship.slowTime, 3);
        c.tick = 0.3;
      }
      if (c.t > 1.5) {
        c.state = 'roam';
        c.t = 0;
        c.mist.visible = false;
        c.next = (this.phase2 ? 4 : 5) / fast;
      }
    }
  }

  /**
   * A ring of icicles racing outward from (x, z), with RING_GAPS gaps spaced evenly around it.
   * You start roughly between two gaps, so you have to move a little to reach one.
   */
  private castRing(x: number, z: number, toShip: number): void {
    const first = toShip + Math.PI / RING_GAPS + (Math.random() - 0.5) * 0.5;
    const gaps = Array.from({ length: RING_GAPS }, (_, k) => first + (k / RING_GAPS) * Math.PI * 2);
    const group = new THREE.Group();
    const n = 64;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (gaps.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < RING_GAP / 2)) continue;
      const ice = new THREE.Mesh(this.icicleGeo, this.iceMat);
      ice.userData = { a, noOutline: true };
      group.add(ice);
    }
    this.root.add(group);
    this.rings.push({ x, z, r: 4, gaps, hit: false, group });
  }

  private updateRings({ ship, dt }: Ctx): void {
    const s = ship.root.position;
    const p = this.root.position;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      const before = ring.r;
      ring.r += RING_SPEED * dt;
      ring.group.position.set(ring.x - p.x, this.flyY - 2 - p.y, ring.z - p.z);
      for (const ice of ring.group.children) {
        const a = ice.userData.a as number;
        ice.position.set(Math.cos(a) * ring.r, Math.sin(this.time * 6 + a * 5) * 0.4, Math.sin(a) * ring.r);
      }
      // The ring sweeps past you: hurts (and chills) unless you're in the gap or rolling.
      const d = Math.hypot(s.x - ring.x, s.z - ring.z);
      if (!ring.hit && d >= before - RING_BAND - ship.radius && d <= ring.r + RING_BAND + ship.radius) {
        const a = Math.atan2(s.z - ring.z, s.x - ring.x);
        const inGap = ring.gaps.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < RING_GAP / 2 - 0.05);
        if (!inGap && ship.alive && ship.invulnerable <= 0) {
          ring.hit = true;
          ship.damage(14);
          ship.slowTime = Math.max(ship.slowTime, 1.5);
        }
      }
      if (ring.r > RING_MAX) {
        this.root.remove(ring.group);
        this.rings.splice(i, 1);
      }
    }
  }
}

export function createBoss(id: BossId, hpMul: number): Boss {
  if (id === 'tank') return new Juggernaut(hpMul);
  if (id === 'titan') return new JungleTitan(hpMul);
  if (id === 'worm') return new Sandworm(hpMul);
  if (id === 'wyrm') return new FrostWyrm(hpMul);
  return new Skyreaver(hpMul);
}
