import * as THREE from 'three';
import { claimRootedAttack, type Ctx, Enemy, ENEMY_COLORS, ENEMY_GLOW } from './EnemyBase';
import { TUNING } from './Tuning';
import { addOutlines, GLOW, glow } from './materials';
import { muzzleFlashMesh, RAIL_LOOK, showFixedFlash } from './GunFx';
import { approachAngle } from './math';
import { HOVER_HEIGHT } from './Ship';
import type { World } from './World';

/*
 * The newer enemy types (the drone and the tower live in Enemies.ts). Each one has a clear
 * tell before it attacks, and asks for a different way of dodging:
 *   Swarmer  packs of small bugs that line up and dive at you, exploding on contact
 *   Lancer   charges, then sweeps a red laser beam 30° across you
 *   Crawler  ground tank with a front energy shield (flank it, use missiles, or shoot the
 *            shield until it shatters) that lobs plasma bombs
 *   Sniper   hangs back, tracks you with a laser, freezes it, then fires a fast shot
 *   Mine Layer  loops around you dropping proximity mines (which you can shoot)
 *   Pulsar   ground pylon spraying rotating spirals of slow shots
 */

const flyY = (world: World, x: number, z: number) => world.heightAt(x, z) + HOVER_HEIGHT;

/** Ease a velocity toward a target velocity. */
function steer(v: THREE.Vector2, tx: number, tz: number, max: number, accel: number, dt: number): void {
  const len = Math.hypot(tx, tz);
  if (len > max) {
    tx = (tx / len) * max;
    tz = (tz / len) * max;
  }
  const k = 1 - Math.exp(-accel * dt);
  v.x += (tx - v.x) * k;
  v.y += (tz - v.y) * k;
}

/** Heading (rotation.y) that faces from one point to another. */
const facing = (dx: number, dz: number) => Math.atan2(-dx, -dz);

// ---------------------------------------------------------------- Swarmer

/** Swarmer tuning lives in Tuning.ts (and the ?dev panel). */
const SWARM = TUNING.swarmers;

export class Swarmer extends Enemy {
  /** Wanders and is pushed apart from other flyers while it flies freely (not mid-attack). */
  protected override get canDrift(): boolean {
    return this.state === 'chase';
  }

  readonly radius = 1.2;
  readonly kind = 'drone';
  readonly species = 'swarmer';
  readonly hitBottom = -1.6;
  readonly hitTop = 1.8;
  readonly aimHeight = 0;
  private state: 'chase' | 'aim' | 'dive' = 'chase';
  private timer = 1.5 + Math.random() * 3; // staggered, so the pack doesn't all dive at once
  private readonly vel = new THREE.Vector2();
  private readonly dir = new THREE.Vector2();
  private readonly offset = Math.random() * Math.PI * 2;
  private readonly wings: THREE.Mesh[] = [];
  private readonly glowMat = glow('#ffb03a');

  constructor(hpMul = 1) {
    super(9 * hpMul);
    this.salvage = 1;
    this.weight = 0.25;
    this.dropChance = 0.06;
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 0), this.mat(ENEMY_COLORS.armor));
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), this.glowMat);
    tail.position.z = 0.75;
    tail.scale.set(1, 0.8, 1.4);
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), glow('#ffd9a8', { transparent: true, opacity: 0.6, side: THREE.DoubleSide }, 1));
      wing.position.set(s * 0.85, 0.3, 0);
      wing.rotation.x = -Math.PI / 2;
      this.wings.push(wing);
      this.root.add(wing);
    }
    this.root.add(body, tail);
    addOutlines(this.root);
  }

  protected think({ ship, world, dt, effects }: Ctx): void {
    const p = this.root.position;
    const { dx, dz, dist } = this.distanceTo(ship);
    for (const [i, w] of this.wings.entries()) w.rotation.z = Math.sin(this.time * 40 + i * Math.PI) * 0.6;
    if (this.state === 'chase') {
      // Buzz around the ship in a loose cloud.
      const a = this.offset + this.time * 1.4;
      const tx = ship.root.position.x + Math.cos(a) * 14 - p.x;
      const tz = ship.root.position.z + Math.sin(a) * 14 - p.z;
      steer(this.vel, tx * 2, tz * 2, SWARM.chaseSpeed, 3, dt);
      this.timer -= dt;
      if (this.timer <= 0 && ship.alive && dist < SWARM.diveRange) {
        this.state = 'aim';
        this.timer = SWARM.windup;
      }
    } else if (this.state === 'aim') {
      // Tell: stop, glow hot, and point at the ship.
      steer(this.vel, 0, 0, SWARM.chaseSpeed, 8, dt);
      this.root.rotation.y = facing(dx, dz);
      this.timer -= dt;
      if (this.timer <= 0) {
        this.dir.set(dx / Math.max(dist, 0.01), dz / Math.max(dist, 0.01));
        this.vel.copy(this.dir).multiplyScalar(SWARM.diveSpeed);
        this.state = 'dive';
        this.timer = SWARM.diveTime;
      }
    } else {
      this.timer -= dt;
      if (ship.alive && ship.invulnerable <= 0 && dist < SWARM.hitRadius) {
        ship.damage(SWARM.damage);
        this.alive = false; // explodes on contact (no salvage)
        effects.explosion(p, 2.6, world.heightAt(p.x, p.z));
        return;
      }
      if (this.timer <= 0) {
        this.state = 'chase';
        this.timer = SWARM.restMin + Math.random() * SWARM.restExtra;
      }
    }
    p.x += this.vel.x * dt;
    p.z += this.vel.y * dt;
    p.y = flyY(world, p.x, p.z) + Math.sin(this.time * 6 + this.offset) * 0.5;
    if (this.state !== 'aim') this.root.rotation.y = approachAngle(this.root.rotation.y, facing(this.vel.x, this.vel.y), 8 * dt);
    const hot = this.state === 'aim' ? 2.4 : this.state === 'dive' ? 2 : 1;
    this.glowMat.color.set('#ffb03a').multiplyScalar(GLOW * hot);
  }
}

// ---------------------------------------------------------------- Lancer

/**
 * The Lancer's beam: a red laser that sweeps 30° across you. It locks on 10° to one side of you
 * (random side), then sweeps to 20° past you. Anything it touches is hurt at once, then every
 * half second while it stays in the beam; the beam stops at the ship it hits, so you can see
 * you're being hit.
 */
const BEAM_LENGTH = 50;
const BEAM_WIDTH = 2;
const BEAM_DAMAGE = 6; // per tick, before the planet's damage multiplier
const BEAM_TICK = 0.5;
const BEAM_CHARGE = 0.7; // the tell: nose glows, a thin guide line shows where it'll start
const BEAM_SWEEP_TIME = 1.2;
const BEAM_BEFORE = (10 * Math.PI) / 180; // starts this far to one side of you…
const BEAM_PAST = (20 * Math.PI) / 180; // …and sweeps this far past you
/** How close (beyond the beam's half width) the ship's middle has to be to count as touching. */
const SHIP_HALF = 1.2;
/** The muzzle flash's size, as a share of the player's Rail Lance flash. */
const LANCER_FLASH_SIZE = 0.8;

export class Lancer extends Enemy {
  /** Wanders and is pushed apart from other flyers while it flies freely (not mid-attack). */
  protected override get canDrift(): boolean {
    return this.state === 'hover';
  }

  readonly radius = 2;
  readonly kind = 'drone';
  readonly species = 'lancer';
  readonly hitBottom = -2.2;
  readonly hitTop = 2.4;
  readonly aimHeight = 0;
  private state: 'hover' | 'charge' | 'fire' = 'hover';
  private timer = 2 + Math.random() * 2;
  private readonly vel = new THREE.Vector2();
  private readonly orbitDir = Math.random() < 0.5 ? 1 : -1;
  private readonly body = new THREE.Group();
  /** Beam angles (facing() convention), locked when it starts firing. */
  private side = 1;
  private angle = 0;
  private fromAngle = 0;
  private toAngle = 0;
  private tick = 0;
  private readonly beam = new THREE.Group();
  private readonly beamCore: THREE.Mesh;
  private readonly beamGlow: THREE.Mesh;
  private readonly beamEnd: THREE.Mesh;
  private readonly guide: THREE.Mesh;
  private readonly coreMat = glow('#ffd0c8', { transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }, 2.6);
  private readonly glowMat = glow('#ff2a2a', { transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }, 2);
  private readonly guideMat = glow('#ff3d3d', { transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }, 1.4);
  private readonly noseMat = glow(ENEMY_GLOW, {}, 1.2);
  /** The charge glow at the nose: only shown while it charges. */
  private readonly lens: THREE.Mesh;
  /** The Rail Lance's muzzle flash (always its red plasma colours), flickering at the nose while the beam fires. */
  private readonly muzzle = muzzleFlashMesh();
  private flashTimer = 0;
  private readonly tmp = new THREE.Vector3();

  constructor(hpMul = 1) {
    super(45 * hpMul);
    this.salvage = 4;
    // A spear: long nose cone, swept fins, glowing tail; a lens at the tip that the beam comes from.
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.8, 4.4, 6), this.mat(ENEMY_COLORS.armor));
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -1.2;
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.6, 1.8, 6), this.mat(ENEMY_COLORS.body));
    hull.rotation.x = Math.PI / 2;
    hull.position.z = 1.4;
    for (const s of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.2, 1.2), this.mat(ENEMY_COLORS.body));
      fin.position.set(s * 1.3, 0, 1.4);
      fin.rotation.y = s * -0.5;
      this.body.add(fin);
    }
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), glow(ENEMY_GLOW, {}, 2));
    tail.position.z = 2.4;
    const lens = (this.lens = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), this.noseMat));
    lens.position.z = -3.4;
    lens.userData.noOutline = true;
    lens.visible = false;
    this.muzzle.position.set(0, 0.3, -3.4);
    this.muzzle.userData.noOutline = true;
    this.body.add(nose, hull, tail, lens, this.muzzle);
    this.root.add(this.body);
    // The beam (and the charge's guide line) lie along local -Z from the nose, scaled to length.
    // They keep their real size however big the Lancer is drawn.
    const unit = new THREE.BoxGeometry(1, 1, 1);
    unit.translate(0, 0, -0.5); // starts at the origin, runs to -1
    this.beamGlow = new THREE.Mesh(unit, this.glowMat);
    this.beamGlow.scale.set(BEAM_WIDTH, BEAM_WIDTH * 0.6, 1);
    this.beamCore = new THREE.Mesh(unit, this.coreMat);
    this.beamCore.scale.set(BEAM_WIDTH * 0.35, BEAM_WIDTH * 0.3, 1);
    this.beamEnd = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), this.glowMat);
    this.beamEnd.scale.setScalar(BEAM_WIDTH * 0.8);
    this.beam.add(this.beamGlow, this.beamCore, this.beamEnd);
    this.guide = new THREE.Mesh(unit, this.guideMat);
    this.guide.scale.set(0.35, 0.1, BEAM_LENGTH);
    for (const m of [this.beam, this.guide]) {
      m.visible = false;
      m.userData.keepSize = true;
      m.traverse((o) => (o.userData.noOutline = o.userData.noHalo = true));
      this.root.add(m);
    }
    addOutlines(this.body);
  }

  /** The beam's start point: the Lancer's nose (in world space, at its height). */
  private nose(out: THREE.Vector3, a: number): THREE.Vector3 {
    const reach = 3.4 * this.modelScale;
    return out.set(this.root.position.x - Math.sin(a) * reach, this.root.position.y, this.root.position.z - Math.cos(a) * reach);
  }

  protected think({ ship, world, dt, onScreen, effects }: Ctx): void {
    const p = this.root.position;
    const s = ship.root.position;
    const { dx, dz, dist } = this.distanceTo(ship);
    const nx = dist > 0.01 ? dx / dist : 0;
    const nz = dist > 0.01 ? dz / dist : 0;
    const toShip = facing(dx, dz);
    if (this.state === 'hover') {
      const radial = (dist - 30) * 0.8;
      steer(this.vel, nx * radial - nz * this.orbitDir * 10, nz * radial + nx * this.orbitDir * 10, 22, 2, dt);
      this.root.rotation.y = approachAngle(this.root.rotation.y, toShip, 4 * dt);
      this.timer -= dt;
      if (this.timer <= 0 && ship.alive && dist < BEAM_LENGTH - 8 && onScreen(this)) {
        this.state = 'charge';
        this.timer = BEAM_CHARGE;
        this.side = Math.random() < 0.5 ? 1 : -1;
      }
    } else if (this.state === 'charge') {
      // The tell: it stops, its nose glows, and a thin guide line shows where the beam starts
      // (10° to one side of you, following you until it fires).
      steer(this.vel, 0, 0, 22, 10, dt);
      this.timer -= dt;
      this.angle = toShip + this.side * BEAM_BEFORE;
      this.root.rotation.y = approachAngle(this.root.rotation.y, this.angle, 14 * dt);
      this.guide.visible = true;
      this.guide.rotation.y = this.angle - this.root.rotation.y;
      this.guideMat.opacity = 0.18 + 0.3 * (0.5 + 0.5 * Math.sin(this.time * 34));
      this.body.position.x = (Math.random() - 0.5) * 0.2;
      if (this.timer <= 0) {
        // Lock the sweep: from 10° on one side of you to 20° past you.
        this.state = 'fire';
        this.timer = 0;
        this.fromAngle = toShip + this.side * BEAM_BEFORE;
        this.toAngle = toShip - this.side * BEAM_PAST;
        this.angle = this.fromAngle;
        this.tick = 0;
        this.guide.visible = false;
        this.body.position.x = 0;
      }
    } else {
      steer(this.vel, 0, 0, 22, 10, dt);
      this.timer += dt;
      const k = Math.min(1, this.timer / BEAM_SWEEP_TIME);
      this.angle = this.fromAngle + (this.toAngle - this.fromAngle) * k;
      this.root.rotation.y = this.angle;
      // Does it touch the ship? Then it stops there.
      const start = this.nose(this.tmp, this.angle);
      const bx = -Math.sin(this.angle);
      const bz = -Math.cos(this.angle);
      const rx = s.x - start.x;
      const rz = s.z - start.z;
      const along = rx * bx + rz * bz;
      const across = Math.abs(rx * bz - rz * bx);
      const touching = ship.alive && ship.invulnerable <= 0 && along > 0 && along < BEAM_LENGTH && across < BEAM_WIDTH / 2 + SHIP_HALF;
      const len = touching ? Math.max(1, along) : BEAM_LENGTH;
      if (touching) {
        this.tick -= dt;
        if (this.tick <= 0) {
          ship.damage(BEAM_DAMAGE);
          this.tick = BEAM_TICK;
        }
      } else this.tick = 0; // the next touch hurts straight away
      // Draw it: from the nose, `len` long, flickering, with sparks where it ends.
      this.beam.visible = true;
      this.beam.rotation.y = 0;
      this.beam.position.set(0, 0, -3.4 * this.modelScale);
      this.beamGlow.scale.z = this.beamCore.scale.z = len;
      this.beamEnd.position.z = -len;
      const flicker = 0.85 + Math.random() * 0.3;
      this.beamGlow.scale.x = BEAM_WIDTH * flicker;
      this.glowMat.opacity = 0.45 + Math.random() * 0.2;
      if (Math.random() < dt * (touching ? 40 : 18)) {
        this.tmp.set(start.x + bx * len, start.y, start.z + bz * len);
        effects.spark(this.tmp, touching ? '#fff2b0' : '#ff7a4a', touching ? 1.4 : 1);
      }
      if (k >= 1) {
        this.state = 'hover';
        this.timer = 3.2 + Math.random() * 1.6;
        this.beam.visible = false;
      }
    }
    // Nose: a glow that grows while it charges, then the Rail Lance's muzzle flash while it fires.
    this.lens.visible = this.state === 'charge';
    if (this.lens.visible) {
      const k = THREE.MathUtils.clamp(1 - this.timer / BEAM_CHARGE, 0, 1);
      this.lens.scale.setScalar(0.4 + k * 0.9);
      this.noseMat.color.set('#ff3d3d').multiplyScalar(GLOW * (1.2 + 2.4 * k));
    }
    if (this.state === 'fire') {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        showFixedFlash(this.muzzle, RAIL_LOOK, 'plasma'); // always red, whatever the player's element
        this.muzzle.scale.multiplyScalar(LANCER_FLASH_SIZE);
        this.flashTimer = 0.06;
      }
    } else this.muzzle.visible = false;
    p.x += this.vel.x * dt;
    p.z += this.vel.y * dt;
    p.y = flyY(world, p.x, p.z) + (this.state === 'hover' ? Math.sin(this.time * 2.2) * 0.4 : 0);
  }
}

// ---------------------------------------------------------------- Shield Crawler

/** How far the Shield Crawler lobs its bombs. */
const CRAWLER_BOMB_RANGE = 65;
const CRAWLER_SHIELD_ARC = (65 * Math.PI) / 180; // shots from within this angle of its nose are blocked

export class Crawler extends Enemy {
  readonly radius = 3.4;
  readonly kind = 'ground';
  readonly species = 'crawler';
  readonly hitBottom = 0;
  readonly hitTop = 5.5;
  readonly aimHeight = 2.8;
  private cooldown = 2 + Math.random() * 1.5;
  /**
   * Tethered (a tower that walks, see tether()): it only walks within `tether` of `home`, and
   * shares the towers' limit on attacks at once.
   */
  private home: { x: number; z: number } | null = null;
  private tetherRadius = 0;
  private readonly shipPos = new THREE.Vector3();
  private readonly shield: THREE.Mesh;
  private readonly shieldMat = glow('#6ff7ff', { transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }, 1.2);
  private shieldFlash = 0;
  /** The shield's own health: gunfire it blocks wears it down until it shatters. */
  private shieldHp: number;
  private readonly shieldMax: number;
  private shieldBroke = false;
  private readonly legs: THREE.Object3D[] = [];
  private readonly muzzle = new THREE.Object3D();
  private readonly tmp = new THREE.Vector3();
  private readonly path = new THREE.Vector2();

  constructor(hpMul = 1) {
    super(110 * hpMul);
    this.shieldMax = this.shieldHp = 50 * hpMul;
    this.salvage = 6;
    this.weight = 1.5;
    this.dropChance = 0.35;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2, 5.6), this.mat(ENEMY_COLORS.armor));
    hull.position.y = 2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 3.6), this.mat(ENEMY_COLORS.body));
    deck.position.y = 3.4;
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 2.6, 8), this.mat(ENEMY_COLORS.body));
    gun.rotation.x = Math.PI / 2.4;
    gun.position.set(0, 4, -1.6);
    this.muzzle.position.set(0, 4.6, -2.8);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), glow(ENEMY_GLOW, {}, 1.8));
    eye.position.set(0, 2.4, -2.85);
    this.root.add(hull, deck, gun, eye, this.muzzle);
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.4, 0.5), this.mat(ENEMY_COLORS.body));
      leg.position.set(side * 3, 1, -1.8 + (i % 3) * 1.8);
      leg.rotation.z = side * -0.5;
      this.legs.push(leg);
      this.root.add(leg);
    }
    // The front energy shield: a curved wall of light in front of its nose.
    this.shield = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 6, 24, 1, true, Math.PI - 1.15, 2.3), this.shieldMat);
    this.shield.position.y = 3;
    this.shield.userData.noOutline = true;
    this.root.add(this.shield);
    addOutlines(this.root);
  }

  /** Blocks gunfire from the front; missiles and explosions get through. */
  damage(amount: number, blast = false): void {
    if (!blast && this.alive) {
      const dx = this.shipPos.x - this.root.position.x;
      const dz = this.shipPos.z - this.root.position.z;
      const fx = -Math.sin(this.root.rotation.y);
      const fz = -Math.cos(this.root.rotation.y);
      const cos = (dx * fx + dz * fz) / Math.max(0.01, Math.hypot(dx, dz));
      if (this.shieldHp > 0 && cos > Math.cos(CRAWLER_SHIELD_ARC)) {
        // The shield soaks the shot, and wears down: enough hits and it shatters.
        this.shieldFlash = 0.12;
        this.shieldHp -= amount;
        if (this.shieldHp <= 0) this.shieldBroke = true;
        return;
      }
    }
    super.damage(amount, blast);
  }

  /** Make it a tower that walks: it stays within `radius` of where it stands now (0 = never moves). */
  tether(radius: number): void {
    this.home = { x: this.root.position.x, z: this.root.position.z };
    this.tetherRadius = radius;
    this.rooted = true;
  }

  protected think({ ship, mortars, world, dt, effects }: Ctx): void {
    const p = this.root.position;
    this.shipPos.copy(ship.root.position);
    if (this.shieldBroke) {
      // Shattered: gone for good, and the whole crawler takes full damage.
      this.shieldBroke = false;
      this.shield.visible = false;
      effects.burst(this.tmp.set(p.x, p.y + 3, p.z), 6, '#6ff7ff');
    }
    const { dx, dz, dist } = this.distanceTo(ship);
    // Crawl to medium range: along the path to you (over bridges, round canyons) when far,
    // straight back when too close. Turn slowly to keep the shield toward you.
    const want = dist > 26 ? 1 : dist < 16 ? -0.6 : 0;
    let mx = dx / Math.max(dist, 0.01);
    let mz = dz / Math.max(dist, 0.01);
    if (want > 0) {
      const path = world.nav.direction(p.x, p.z, this.path);
      if (path) {
        mx = path.x;
        mz = path.y;
      }
    }
    const walking = want > 0 ? facing(mx, mz) : facing(dx, dz);
    this.root.rotation.y = approachAngle(this.root.rotation.y, dist < 34 ? facing(dx, dz) : walking, (dist < 34 ? 0.9 : 2.5) * dt);
    const nx = p.x + mx * 7 * want * dt;
    const nz = p.z + mz * 7 * want * dt;
    const inTether = !this.home || Math.hypot(nx - this.home.x, nz - this.home.z) <= this.tetherRadius;
    if (want !== 0 && dist > 0.01 && inTether && world.nav.walkable(nx, nz, 1.5)) {
      p.x = nx;
      p.z = nz;
      for (const [i, leg] of this.legs.entries()) leg.rotation.x = Math.sin(this.time * 8 + i * 1.3) * 0.35;
    }
    p.y = world.heightAt(p.x, p.z);
    this.shieldFlash = Math.max(0, this.shieldFlash - dt);
    // Fainter and flickering as it weakens.
    const health = Math.max(0, this.shieldHp / this.shieldMax);
    const flicker = health < 0.35 && Math.sin(this.time * 30) > 0.3 ? 0.4 : 1;
    this.shieldMat.opacity = (0.12 + 0.2 * health + (this.shieldFlash > 0 ? 0.5 : 0.08 * Math.sin(this.time * 5))) * flicker;

    // Lobs a plasma bomb at where you're heading (the red landing ring is the warning), the
    // way the towers used to: they're Swarm hives now and release swarmers instead.
    this.cooldown -= dt;
    if (this.cooldown <= 0) {
      this.cooldown = 3.2 + Math.random();
      if (!ship.alive || dist > CRAWLER_BOMB_RANGE) return;
      // A tethered one takes a turn with the towers (only so many attack at once).
      if (this.home && !claimRootedAttack(1.2)) {
        this.cooldown = 0.5;
        return;
      }
      this.muzzle.getWorldPosition(this.tmp);
      mortars.fire(this.tmp, ship);
    }
  }
}

// ---------------------------------------------------------------- Sniper

/** The Sniper's shot: very fast (1.5x what it was), so its frozen aim is the warning. */
const SNIPER_SHOT_SPEED = 135;

export class Sniper extends Enemy {
  /** Wanders and is pushed apart from other flyers while it flies freely (not mid-attack). */
  protected override get canDrift(): boolean {
    return this.state === 'idle';
  }

  readonly radius = 1.7;
  readonly kind = 'drone';
  readonly species = 'sniper';
  readonly hitBottom = -2;
  readonly hitTop = 2.2;
  readonly aimHeight = 0;
  private state: 'idle' | 'track' | 'lock' = 'idle';
  private timer = 2 + Math.random() * 2;
  private readonly vel = new THREE.Vector2();
  private readonly orbitDir = Math.random() < 0.5 ? 1 : -1;
  private aim = 0;
  private readonly beam: THREE.Mesh;
  private readonly beamMat = glow('#ff3d3d', { transparent: true, opacity: 0.5, depthWrite: false }, 1.6);
  private readonly lens = glow('#ff3d3d', {}, 1.5);
  private readonly tmp = new THREE.Vector3();

  constructor(hpMul = 1) {
    super(32 * hpMul);
    this.salvage = 4;
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(1.2, 0), this.mat(ENEMY_COLORS.armor));
    body.scale.set(0.8, 0.8, 1.4);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 3.6, 6), this.mat(ENEMY_COLORS.body));
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -2;
    const scope = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), this.lens);
    scope.position.set(0, 0.7, -0.4);
    this.root.add(body, barrel, scope);
    addOutlines(this.root);
    // Targeting laser (thin, along local -Z).
    this.beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 1), this.beamMat);
    this.beam.visible = false;
    this.beam.userData.noOutline = true;
    this.beam.userData.keepSize = true; // the targeting laser stays its real size
    this.root.add(this.beam);
  }

  protected think({ ship, shots, world, dt, onScreen }: Ctx): void {
    const p = this.root.position;
    const { dx, dz, dist } = this.distanceTo(ship);
    const nx = dist > 0.01 ? dx / dist : 0;
    const nz = dist > 0.01 ? dz / dist : 0;
    // Hang back at long range, drifting sideways.
    const radial = (dist - 40) * 0.7; // far, but still on screen
    const move = this.state === 'idle' ? 1 : 0.25;
    steer(this.vel, (nx * radial - nz * this.orbitDir * 8) * move, (nz * radial + nx * this.orbitDir * 8) * move, 20, 2, dt);
    p.x += this.vel.x * dt;
    p.z += this.vel.y * dt;
    p.y = flyY(world, p.x, p.z) + Math.sin(this.time * 1.8) * 0.3;

    if (this.state === 'idle') {
      this.root.rotation.y = approachAngle(this.root.rotation.y, facing(dx, dz), 3 * dt);
      this.timer -= dt;
      if (this.timer <= 0 && ship.alive && dist < 80 && onScreen(this)) {
        this.state = 'track';
        this.timer = 1.1;
        this.beam.visible = true;
      }
    } else if (this.state === 'track') {
      // The laser follows you...
      this.aim = facing(dx, dz);
      this.root.rotation.y = this.aim;
      this.timer -= dt;
      this.beamMat.opacity = 0.35;
      if (this.timer <= 0) {
        this.state = 'lock';
        this.timer = 0.45;
      }
    } else {
      // ...then freezes and flickers: move now!
      this.root.rotation.y = this.aim;
      this.timer -= dt;
      this.beamMat.opacity = Math.sin(this.time * 60) > 0 ? 0.9 : 0.4;
      if (this.timer <= 0) {
        this.state = 'idle';
        this.timer = 3.2 + Math.random() * 1.5;
        this.beam.visible = false;
        this.tmp.set(p.x - Math.sin(this.aim) * 3.5, p.y, p.z - Math.cos(this.aim) * 3.5);
        shots.fire(this.tmp, -Math.sin(this.aim), -Math.cos(this.aim), SNIPER_SHOT_SPEED, p.y, 1, 16, 1.5);
      }
    }
    const len = Math.max(4, dist + 30);
    this.beam.scale.z = len;
    this.beam.position.set(0, 0, -len / 2);
    this.lens.color.set('#ff3d3d').multiplyScalar(GLOW * (this.state === 'idle' ? 0.7 : 1.6));
  }
}

// ---------------------------------------------------------------- Mine Layer and mines

export class Mine extends Enemy {
  readonly radius = 1.4;
  readonly kind = 'drone';
  readonly species = 'mine';
  readonly hitBottom = -1.6;
  readonly hitTop = 1.6;
  readonly aimHeight = 0;
  private age = 0;
  private readonly light = glow(ENEMY_GLOW, {}, 1);
  private readonly offset = Math.random() * 10;
  private readonly halo: THREE.Mesh;

  constructor() {
    super(6);
    this.salvage = 0;
    this.weight = 0;
    this.dropChance = 0;
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0), this.mat(ENEMY_COLORS.armor));
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), this.light);
    // A faint red danger halo showing roughly where it goes off.
    this.halo = new THREE.Mesh(
      new THREE.RingGeometry(3.9, 4.6, 32),
      glow(ENEMY_GLOW, { transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }, 1.2),
    );
    this.halo.rotation.x = -Math.PI / 2;
    this.halo.userData.noOutline = true;
    this.root.add(core, dot, this.halo);
    for (let i = 0; i < 6; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.8, 5), this.mat(ENEMY_COLORS.armor));
      const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][i];
      spike.position.set(dirs[0] * 1.15, dirs[1] * 1.15, dirs[2] * 1.15);
      spike.lookAt(dirs[0] * 2, dirs[1] * 2, dirs[2] * 2);
      spike.rotateX(Math.PI / 2);
      this.root.add(spike);
    }
    addOutlines(this.root);
  }

  protected think({ ship, world, dt, effects }: Ctx): void {
    const p = this.root.position;
    this.age += dt;
    const armed = this.age > 0.9;
    // Blinks slowly while arming, fast once armed.
    const blink = Math.sin(this.time * (armed ? 14 : 4)) > 0;
    this.light.color.set(armed ? ENEMY_GLOW : '#ffb03a').multiplyScalar(GLOW * (blink ? 2 : 0.6));
    this.halo.visible = armed;
    this.root.rotation.y += dt * 1.2;
    p.y = flyY(world, p.x, p.z) + Math.sin(this.time * 2 + this.offset) * 0.3;
    if (armed && ship.alive && ship.invulnerable <= 0 && this.distanceTo(ship).dist < 4.8) {
      ship.damage(12);
      this.alive = false;
      effects.explosion(p, 4, world.heightAt(p.x, p.z));
      return;
    }
    if (this.age > 16) {
      this.alive = false; // fizzles out
      effects.spark(p, '#ff6b8f', 1.2);
    }
  }
}

export class MineLayer extends Enemy {
  /** Wanders and is pushed apart from other flyers while it flies freely (not mid-attack). */
  protected override get canDrift(): boolean {
    return true;
  }

  readonly radius = 2.3;
  readonly kind = 'drone';
  readonly species = 'minelayer';
  readonly hitBottom = -2;
  readonly hitTop = 2;
  readonly aimHeight = 0;
  private angle = Math.random() * Math.PI * 2;
  private readonly dirSign = Math.random() < 0.5 ? 1 : -1;
  private dropTimer = 1.5;
  private readonly mines: Mine[] = [];
  private readonly ring: THREE.Mesh;

  constructor(hpMul = 1) {
    super(45 * hpMul);
    this.salvage = 4;
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 1.4, 0.9, 12), this.mat(ENEMY_COLORS.armor));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.mat(ENEMY_COLORS.body));
    dome.position.y = 0.4;
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.15, 6, 20), glow('#ffb03a', {}, 1.6));
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.y = -0.5;
    this.root.add(saucer, dome, this.ring);
    addOutlines(this.root);
  }

  protected think({ ship, world, dt, spawn }: Ctx): void {
    const p = this.root.position;
    const s = ship.root.position;
    // Fly a wide loop around the ship, seeding mines across your path.
    this.angle += this.dirSign * dt * 0.75;
    const tx = s.x + Math.cos(this.angle) * 34;
    const tz = s.z + Math.sin(this.angle) * 34;
    const k = 1 - Math.exp(-1.6 * dt);
    p.x += (tx - p.x) * k;
    p.z += (tz - p.z) * k;
    p.y = flyY(world, p.x, p.z) + Math.sin(this.time * 2) * 0.4;
    this.root.rotation.y += dt * 2;
    this.ring.scale.setScalar((1 + Math.max(0, 0.3 - this.dropTimer) * 2) * this.modelScale);

    for (let i = this.mines.length - 1; i >= 0; i--) if (!this.mines[i].alive) this.mines.splice(i, 1);
    this.dropTimer -= dt;
    if (this.dropTimer <= 0) {
      this.dropTimer = 1.1;
      if (ship.alive && this.distanceTo(ship).dist < 70 && this.mines.length < 9) {
        const mine = new Mine();
        this.mines.push(mine);
        spawn(mine, p.x, p.z);
      }
    }
  }
}

// ---------------------------------------------------------------- Pulsar

const PULSAR_HEIGHT = 9;

export class Pulsar extends Enemy {
  readonly radius = 2.4;
  readonly kind = 'ground';
  readonly species = 'pulsar';
  readonly rooted = true;
  readonly hitBottom = PULSAR_HEIGHT - 4;
  readonly hitTop = PULSAR_HEIGHT + 3;
  readonly aimHeight = PULSAR_HEIGHT;
  private phase: 'rest' | 'fire' = 'rest';
  private timer = TUNING.pulsar.wakeDelay + Math.random(); // a grace period after it arrives
  private volley = 0;
  /** Every pulsar on the field, to see how close the others are. */
  private static readonly all = new Set<Pulsar>();
  private spin = Math.random() * Math.PI * 2;
  private readonly orb = glow('#ff5fd2', {}, 1.4);
  private readonly rings: THREE.Mesh[] = [];
  private readonly tmp = new THREE.Vector3();

  constructor(hpMul = 1) {
    super(85 * hpMul);
    Pulsar.all.add(this);
    this.salvage = 6;
    this.weight = 1.5;
    this.dropChance = 0.35;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.2, 1.6, 8), this.mat(ENEMY_COLORS.armor, false));
    base.position.y = 0.8;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.2, PULSAR_HEIGHT - 1.6, 8), this.mat(ENEMY_COLORS.body, false));
    mast.position.y = 1.6 + (PULSAR_HEIGHT - 1.6) / 2;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 12), this.orb);
    orb.position.y = PULSAR_HEIGHT + 0.6;
    const cradle = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.3, 6, 16), this.mat(ENEMY_COLORS.armor));
    cradle.rotation.x = Math.PI / 2;
    cradle.position.y = PULSAR_HEIGHT;
    this.root.add(base, mast, orb, cradle);
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4 + i * 0.6, 0.08, 6, 24), glow('#ff5fd2', {}, 1.3));
      ring.position.y = PULSAR_HEIGHT + 0.6;
      this.rings.push(ring);
      this.root.add(ring);
    }
    addOutlines(this.root);
  }

  /** Weaker with other pulsars close by; full damage once they're spread out (or it's alone). */
  private shotDamage(): number {
    const T = TUNING.pulsar;
    const p = this.root.position;
    let nearest = Infinity;
    for (const o of Pulsar.all) {
      if (!o.alive) {
        Pulsar.all.delete(o);
        continue;
      }
      if (o !== this) nearest = Math.min(nearest, Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z));
    }
    const k = Math.min(1, nearest / T.fullDamageSpacing);
    return T.minDamage + (T.maxDamage - T.minDamage) * k;
  }

  protected think({ ship, shots, world, dt, onScreen }: Ctx): void {
    const p = this.root.position;
    p.y = world.heightAt(p.x, p.z);
    const dist = this.distanceTo(ship).dist;
    const awake = ship.alive && dist < 65;
    this.timer -= dt;
    this.rings[0].rotation.x += dt * (this.phase === 'fire' ? 6 : 1);
    this.rings[1].rotation.y += dt * (this.phase === 'fire' ? 7 : 1.2);
    // The orb swells just before a spiral starts.
    const charging = this.phase === 'rest' && this.timer < 0.6 && awake;
    this.orb.color.set('#ff5fd2').multiplyScalar(GLOW * (this.phase === 'fire' ? 1.8 : charging ? 1.4 + Math.sin(this.time * 30) * 0.4 : 0.8));
    if (this.phase === 'rest') {
      // A spiral only starts while it's on screen (it can finish one you've flown away from).
      if (this.timer <= 0 && awake && onScreen(this) && claimRootedAttack(3.8)) {
        this.phase = 'fire';
        this.timer = 3.2;
        this.volley = 0;
      }
      return;
    }
    // Firing: the arms of a rotating spiral, a volley every `volleyGap` seconds.
    const T = TUNING.pulsar;
    this.volley -= dt;
    if (this.volley <= 0) {
      this.volley = T.volleyGap;
      this.spin += 0.33 * (T.volleyGap / 0.16); // the spiral turns at the same speed whatever the gap
      this.tmp.set(p.x, p.y + PULSAR_HEIGHT + 0.6, p.z);
      const damage = this.shotDamage();
      for (let i = 0; i < T.arms; i++) {
        const a = this.spin + (i / T.arms) * Math.PI * 2;
        shots.fire(this.tmp, Math.cos(a), Math.sin(a), 16, ship.root.position.y, 9, damage, 5);
      }
    }
    if (this.timer <= 0) {
      this.phase = 'rest';
      this.timer = 2.2;
    }
  }
}

/** Display names (plural) for the HUD. */
export const SPECIES_NAMES: Record<string, string> = {
  drone: 'DRONES',
  swarmer: 'SWARMERS',
  lancer: 'LANCERS',
  crawler: 'CRAWLERS',
  sniper: 'SNIPERS',
  minelayer: 'MINE LAYERS',
  pulsar: 'PULSARS',
  thornbloom: 'THORNBLOOMS',
  vulture: 'VULTURES',
  owl: 'SNOW OWLS',
  drifter: 'FROST DRIFTERS',
  beetle: 'STINK BEETLES',
  sporecap: 'SPORECAPS',
};
