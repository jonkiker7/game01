import * as THREE from 'three';
import { claimRootedAttack, type Ctx, Enemy, ENEMY_COLORS, ENEMY_GLOW } from './EnemyBase';
import { addOutlines, GLOW, glow } from './materials';
import { approachAngle } from './math';
import { HOVER_HEIGHT } from './Ship';
import type { World } from './World';

/*
 * Native creatures: each planet's own wildlife, taken over by the Swarm. Every one carries the
 * same signs of infection (lumpy growths in the planet's enemy colour, with glowing red nodes),
 * so you can tell at a glance it's hostile even the first time you meet it.
 *   Thornbloom      (jungle)  a rooted flower that opens up and sprays a fan of thorns, and
 *                             every other time also lobs a seed bomb (like a tower)
 *   Carrion Vulture (desert)  circles high, marks a lane, dives down it, then wheels round and
 *                             dives back the other way; it attacks more often when you're hurt
 *   Sporecap        (jungle)  a mushroom that puffs drifting spore clouds that hang in the air
 *                             and sting: places to fly around, not shots to dodge
 *   Snow Owl        (ice)     almost invisible against the snow (only its eyes show) and can't
 *                             be locked on to; it shows itself to throw fans of ice feathers
 */

const flyY = (world: World, x: number, z: number) => world.heightAt(x, z) + HOVER_HEIGHT;
const facing = (dx: number, dz: number) => Math.atan2(-dx, -dz);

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

/** A native's infection: lumpy growths at the given spots ([x, y, z, size]), each with a glowing node. */
function infest(onto: THREE.Object3D, spots: number[][], growth: THREE.Material, node: THREE.Material): void {
  for (const [x, y, z, s] of spots) {
    const lump = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), growth);
    lump.position.set(x, y, z);
    lump.rotation.set(x * 3, y * 5, z * 7);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(s * 0.45, 8, 6), node);
    dot.position.set(x, y + s * 0.7, z);
    dot.userData.noOutline = true;
    onto.add(lump, dot);
  }
}

/** A fan of `count` shots spread over `spread` radians, centred on the direction `aim`. */
function fan(ctx: Ctx, from: THREE.Vector3, aim: number, count: number, spread: number, speed: number, damage: number, travel: number): void {
  for (let i = 0; i < count; i++) {
    const a = aim + (count > 1 ? (i / (count - 1) - 0.5) * spread : 0);
    ctx.shots.fire(from, -Math.sin(a), -Math.cos(a), speed, ctx.ship.root.position.y, travel, damage, 3.5);
  }
}

// ---------------------------------------------------------------- Thornbloom (jungle)

/** As tall as a tower, so its bulb stands up above the jungle's canopy. */
const BLOOM_HEIGHT = 12;
const BLOOM_RANGE = 65;
/** Seconds closed between bombs (plus up to 1 more at random). */
const BLOOM_REST = 1.6;
/** Its seed bombs stay up at least this long, even point-blank (on a higher arc): time to dodge. */
const BLOOM_BOMB_MIN_FLIGHT = 1.2;

export class Thornbloom extends Enemy {
  readonly radius = 3.2;
  readonly kind = 'ground';
  readonly species = 'thornbloom';
  readonly rooted = true;
  readonly hitBottom = BLOOM_HEIGHT - 3;
  readonly hitTop = BLOOM_HEIGHT + 3;
  readonly aimHeight = BLOOM_HEIGHT;
  private state: 'closed' | 'opening' | 'open' = 'closed';
  private timer = 2.5 + Math.random() * 1.5; // a grace period after it sprouts
  private volleys = 0;
  private open = 0; // 0 closed .. 1 fully open
  private readonly head = new THREE.Group();
  private readonly petals: THREE.Object3D[] = [];
  private readonly core = glow(ENEMY_GLOW, {}, 1.4);
  private readonly node = glow(ENEMY_GLOW, {}, 1.3);
  private readonly tmp = new THREE.Vector3();

  constructor(hpMul = 1) {
    super(80 * hpMul);
    this.salvage = 6;
    this.weight = 1.5;
    this.dropChance = 0.35;
    const stem = this.mat('#2f7d3a', false);
    const leaf = this.mat('#3f9b45', false);
    const petal = this.mat(ENEMY_COLORS.armor);
    // A thick, slightly curved stalk with big leaves at its foot.
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.6, BLOOM_HEIGHT, 7), stem);
    stalk.position.y = BLOOM_HEIGHT / 2;
    stalk.rotation.z = 0.06;
    for (let i = 0; i < 4; i++) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), leaf);
      const a = (i / 4) * Math.PI * 2 + 0.4;
      l.scale.set(2.6, 0.25, 1.1);
      l.position.set(Math.cos(a) * 2.2, 0.6, Math.sin(a) * 2.2);
      l.rotation.set(0, -a, 0.35);
      this.root.add(l);
    }
    // The bulb: a glowing core inside five petals that open out.
    this.head.position.y = BLOOM_HEIGHT;
    this.head.scale.setScalar(1.6);
    const core = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 10), this.core);
    core.position.y = 0.6;
    core.userData.noOutline = true;
    this.head.add(core);
    for (let i = 0; i < 5; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.y = (i / 5) * Math.PI * 2;
      const tilt = new THREE.Group();
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), petal);
      m.scale.set(1.1, 2.2, 0.45);
      m.position.set(0, 1.9, 0.9);
      tilt.add(m);
      pivot.add(tilt);
      this.petals.push(tilt);
      this.head.add(pivot);
    }
    for (let i = 0; i < 7; i++) {
      const thorn = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.1, 4), this.mat('#d9e8a0', false));
      const a = i * 2.4;
      const y = 2 + i * 1.3;
      thorn.position.set(Math.cos(a) * 1.05, y, Math.sin(a) * 1.05);
      thorn.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2);
      this.root.add(thorn);
    }
    this.root.add(stalk, this.head);
    // The Swarm's growths, up the stalk and on the bulb.
    infest(this.root, [[1.1, 4, 0.4, 0.8], [-1.0, 7.5, -0.3, 0.65], [0.4, 2, -1.3, 0.7], [0.6, 10, 0.7, 0.55]], this.mat(ENEMY_COLORS.body, false), this.node);
    this.setOpen(0);
    addOutlines(this.root);
  }

  private setOpen(k: number): void {
    this.open = k;
    for (const t of this.petals) t.rotation.x = 0.25 + k * 1.05;
  }

  protected think(ctx: Ctx): void {
    const { ship, world, dt, mortars, onScreen } = ctx;
    const p = this.root.position;
    p.y = world.heightAt(p.x, p.z);
    const { dx, dz, dist } = this.distanceTo(ship);
    const awake = ship.alive && dist < BLOOM_RANGE;
    // It sways a little, and turns its bulb to follow you.
    this.head.rotation.z = Math.sin(this.time * 1.3) * 0.06;
    if (awake) this.head.rotation.y = approachAngle(this.head.rotation.y, facing(dx, dz), 1.5 * dt);
    this.timer -= dt;
    if (this.state === 'closed') {
      this.setOpen(Math.max(0, this.open - dt * 3));
      this.core.color.set(ENEMY_GLOW).multiplyScalar(GLOW * 0.6);
      // Only opens up while you can see it: no thorns from off-screen.
      if (this.timer <= 0 && awake && onScreen(this) && claimRootedAttack(1.6)) {
        this.state = 'opening';
        this.timer = 0.7;
      }
    } else if (this.state === 'opening') {
      // The tell: the petals peel open and the core flares.
      this.setOpen(Math.min(1, this.open + dt * 1.6));
      this.core.color.set(ENEMY_GLOW).multiplyScalar(GLOW * (1.3 + Math.sin(this.time * 30) * 0.5));
      if (this.timer <= 0) {
        this.state = 'open';
        this.timer = 0.9;
        this.volleys++;
        this.tmp.set(p.x, p.y + BLOOM_HEIGHT + 1, p.z);
        // A seed bomb lobbed at where you're heading (red landing ring), like the old towers.
        mortars.fire(this.tmp, ship, BLOOM_BOMB_MIN_FLIGHT);
      }
    } else {
      this.setOpen(1);
      this.core.color.set(ENEMY_GLOW).multiplyScalar(GLOW * 1.6);
      if (this.timer <= 0) {
        this.state = 'closed';
        // About one bomb every 3–4 s, the old towers' pace.
        this.timer = BLOOM_REST + Math.random() * 1;
      }
    }
    this.node.color.set(ENEMY_GLOW).multiplyScalar(GLOW * (0.8 + Math.sin(this.time * 4) * 0.3));
  }
}

// ---------------------------------------------------------------- Carrion Vulture (desert)

/** 2.5× its first value (40): it went down too easily for the desert's main enemy. */
const VULTURE_HP = 100;
/**
 * The dive lane's full width, the red lane shown being exactly where the dive hits: just inside
 * the wingtips (the wings span about 20 drawn, about 18 swept back in the dive).
 */
const VULTURE_LANE_WIDTH = 18;
const VULTURE_DAMAGE = 22; // was 14
const VULTURE_DIVE_SPEED = 95;

export class Vulture extends Enemy {
  /** Wanders and is pushed apart from other flyers while it flies freely (not mid-attack). */
  protected override get canDrift(): boolean {
    return this.state === 'circle';
  }

  readonly radius = 2;
  readonly kind = 'drone';
  readonly species = 'vulture';
  readonly hitBottom = -2;
  readonly hitTop = 2.2;
  readonly aimHeight = 0;
  private state: 'circle' | 'aim' | 'dive' | 'turn' = 'circle';
  private timer = 2.5 + Math.random() * 2;
  private pass = 0; // 1 = diving out, 2 = diving back
  private readonly vel = new THREE.Vector2();
  private readonly dir = new THREE.Vector2();
  private diveLeft = 0;
  private hitDone = false;
  private readonly orbitDir = Math.random() < 0.5 ? 1 : -1;
  private readonly wings: THREE.Object3D[] = [];
  private readonly body = new THREE.Group();
  private readonly lane: THREE.Mesh;
  private readonly laneMat = glow('#ff3d3d', { transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }, 1.4);
  private readonly eye = glow(ENEMY_GLOW, {}, 1.8);
  private readonly node = glow(ENEMY_GLOW, {}, 1.3);

  constructor(hpMul = 1) {
    super(VULTURE_HP * hpMul);
    this.salvage = 4;
    // Dark feathers (they stand out against the pale sand), a bare pinkish head and neck.
    const feathers = this.mat('#2c1d26');
    const skin = this.mat('#d8a99a');
    const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), feathers);
    torso.scale.set(1, 0.8, 1.7);
    const ruff = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.32, 6, 12), this.mat('#e8ddd0'));
    ruff.position.set(0, 0.2, -1.4);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 1.2, 6), skin);
    neck.rotation.x = Math.PI / 2 - 0.3;
    neck.position.set(0, 0.35, -2);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), skin);
    head.position.set(0, 0.55, -2.6);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.9, 5), this.mat('#f2d38a'));
    beak.rotation.x = -Math.PI / 2 - 0.4;
    beak.position.set(0, 0.4, -3.2);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), this.eye);
      e.position.set(s * 0.3, 0.7, -2.85);
      e.userData.noOutline = true;
      this.body.add(e);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.6, 4), feathers);
    tail.rotation.x = Math.PI / 2;
    tail.scale.set(1.4, 1, 0.25);
    tail.position.z = 2.1;
    this.body.add(torso, ruff, neck, head, beak, tail);
    // Long broad wings with fingered tips.
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.8, 0.3, -0.2);
      const wing = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), feathers);
      wing.scale.set(2.6, 0.16, 1.05);
      wing.position.set(s * 2.4, 0, 0.1);
      const covert = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 5), this.mat('#4a3340'));
      covert.scale.set(1.5, 0.2, 0.7);
      covert.position.set(s * 1.6, 0.06, -0.3);
      pivot.add(wing, covert);
      for (let f = 0; f < 3; f++) {
        const finger = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.3), feathers);
        finger.position.set(s * 5.2, 0, -0.45 + f * 0.45);
        finger.rotation.y = s * (0.15 - f * 0.15);
        pivot.add(finger);
      }
      // The Swarm has grown into its wings.
      infest(pivot, [[s * 1.8, 0.15, 0.2, 0.45], [s * 3.4, 0.15, -0.2, 0.38]], this.mat(ENEMY_COLORS.armor), this.node);
      pivot.userData.side = s;
      this.wings.push(pivot);
      this.body.add(pivot);
    }
    infest(this.body, [[0, 0.75, 0.3, 0.55]], this.mat(ENEMY_COLORS.armor), this.node);
    this.root.add(this.body);
    this.lane = new THREE.Mesh(new THREE.BoxGeometry(VULTURE_LANE_WIDTH, 0.1, 1), this.laneMat);
    this.lane.visible = false;
    this.lane.userData.noOutline = true;
    this.lane.userData.keepSize = true;
    this.root.add(this.lane);
    addOutlines(this.body);
  }

  /** Point the dive lane along `dir` for `len` units (it lies in world space, not turning with the bird). */
  private showLane(len: number): void {
    this.lane.scale.z = len;
    this.lane.rotation.y = facing(this.dir.x, this.dir.y) - this.root.rotation.y;
    const a = this.lane.rotation.y;
    this.lane.position.set(-Math.sin(a) * (len / 2), -1.2, -Math.cos(a) * (len / 2));
    this.lane.visible = true;
  }

  protected think({ ship, world, dt, onScreen }: Ctx): void {
    const p = this.root.position;
    const { dx, dz, dist } = this.distanceTo(ship);
    const nx = dist > 0.01 ? dx / dist : 0;
    const nz = dist > 0.01 ? dz / dist : 0;
    const flap = this.state === 'dive' ? 0 : this.state === 'circle' ? Math.sin(this.time * 3.2) * 0.35 : Math.sin(this.time * 9) * 0.5;
    for (const w of this.wings) w.rotation.z = w.userData.side * (flap + (this.state === 'dive' ? -0.5 : 0.05));
    this.timer -= dt;
    if (this.state === 'circle') {
      // Wheel around you in a wide circle, waiting for an opening (sooner when you're hurt).
      const radial = (dist - 32) * 0.9;
      steer(this.vel, nx * radial - nz * this.orbitDir * 24, nz * radial + nx * this.orbitDir * 24, 26, 1.6, dt);
      this.root.rotation.y = approachAngle(this.root.rotation.y, facing(this.vel.x, this.vel.y), 3 * dt);
      this.body.rotation.z = -this.orbitDir * 0.35; // banking into the turn
      if (this.timer <= 0 && ship.alive && dist < 60 && onScreen(this)) {
        this.state = 'aim';
        this.timer = 0.85;
        this.pass = 1;
        this.dir.set(nx, nz);
        this.diveLeft = dist + 24;
        this.root.rotation.y = facing(nx, nz);
        this.showLane(this.diveLeft);
      }
    } else if (this.state === 'aim' || this.state === 'turn') {
      // The tell: it hangs in the air, wings beating, over the lane it's about to dive down.
      steer(this.vel, 0, 0, 26, 9, dt);
      this.body.rotation.z *= 1 - Math.min(1, dt * 8);
      this.root.rotation.y = approachAngle(this.root.rotation.y, facing(this.dir.x, this.dir.y), 10 * dt);
      this.showLane(this.diveLeft);
      this.laneMat.opacity = 0.2 + 0.35 * (0.5 + 0.5 * Math.sin(this.time * 30));
      if (this.timer <= 0) {
        this.state = 'dive';
        this.lane.visible = false;
        this.hitDone = false;
        this.vel.copy(this.dir).multiplyScalar(VULTURE_DIVE_SPEED);
      }
    } else {
      this.diveLeft -= VULTURE_DIVE_SPEED * dt;
      if (!this.hitDone && ship.alive && ship.invulnerable <= 0 && dist < VULTURE_LANE_WIDTH / 2) {
        ship.damage(VULTURE_DAMAGE);
        this.hitDone = true;
      }
      if (this.diveLeft <= 0) {
        if (this.pass === 1) {
          // Wheel round, find you again and dive at where you are now (a fresh lane, shown
          // for the same short tell).
          this.pass = 2;
          this.state = 'turn';
          this.timer = 0.6;
          const tx = ship.root.position.x - p.x;
          const tz = ship.root.position.z - p.z;
          const to = Math.hypot(tx, tz);
          if (to > 0.01) this.dir.set(tx / to, tz / to);
          else this.dir.multiplyScalar(-1);
          this.diveLeft = to + 24;
          this.vel.multiplyScalar(0.2);
        } else {
          this.state = 'circle';
          const hurt = ship.armor < ship.stats.maxArmor * 0.4;
          this.timer = (3.4 + Math.random() * 1.6) * (hurt ? 0.5 : 1);
          this.vel.multiplyScalar(0.2);
        }
      }
    }
    p.x += this.vel.x * dt;
    p.z += this.vel.y * dt;
    p.y = flyY(world, p.x, p.z) + (this.state === 'dive' ? 0 : 1 + Math.sin(this.time * 1.6) * 0.5);
    this.node.color.set(ENEMY_GLOW).multiplyScalar(GLOW * (0.8 + Math.sin(this.time * 4) * 0.3));
    this.eye.color.set(ENEMY_GLOW).multiplyScalar(GLOW * (this.state === 'aim' || this.state === 'turn' ? 2.4 : 1.2));
  }
}

// ---------------------------------------------------------------- Snow Owl (ice)

/** How see-through the owl is while hidden (0 = invisible). */
const OWL_HIDDEN = 0.13;

export class SnowOwl extends Enemy {
  /** Wanders and is pushed apart from other flyers while it flies freely (not mid-attack). */
  protected override get canDrift(): boolean {
    return this.state === 'stalk';
  }

  readonly radius = 1.9;
  readonly kind = 'drone';
  readonly species = 'owl';
  readonly hitBottom = -2;
  readonly hitTop = 2.2;
  readonly aimHeight = 0;
  private state: 'stalk' | 'reveal' | 'volley' | 'fade' = 'stalk';
  private timer = 2.5 + Math.random() * 2;
  private shown = OWL_HIDDEN; // current opacity
  private shimmer = 0; // a hit makes it flicker into view for a moment
  private volleys = 0;
  private orbit = Math.random() * Math.PI * 2;
  private readonly orbitDir = Math.random() < 0.5 ? 1 : -1;
  private readonly vel = new THREE.Vector2();
  private readonly wings: THREE.Object3D[] = [];
  private readonly body = new THREE.Group();
  private readonly fading: THREE.MeshToonMaterial[] = [];
  private readonly outlines: THREE.Object3D[] = [];
  private readonly eye = glow(ENEMY_GLOW, {}, 2);
  private readonly node = glow(ENEMY_GLOW, { transparent: true }, 1.3);
  private readonly tmp = new THREE.Vector3();

  constructor(hpMul = 1) {
    super(38 * hpMul);
    this.salvage = 4;
    const white = this.fade('#f2f7ff');
    const grey = this.fade('#c9d6e8');
    const torso = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 10), white);
    torso.scale.set(1, 0.85, 1.3);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), white);
    face.position.set(0, 0.55, -1.05);
    for (const s of [-1, 1]) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.8, 4), grey);
      tuft.position.set(s * 0.55, 1.35, -1.0);
      tuft.rotation.z = -s * 0.35;
      // The eyes always show: two red points drifting over the snow.
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), this.eye);
      e.position.set(s * 0.38, 0.75, -1.85);
      e.userData.noOutline = true;
      this.body.add(tuft, e);
    }
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.4, 4), grey);
    beak.rotation.x = -Math.PI / 2 - 0.6;
    beak.position.set(0, 0.45, -1.95);
    this.body.add(torso, face, beak);
    // Broad rounded wings, flecked grey.
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.9, 0.3, 0);
      const wing = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), white);
      wing.scale.set(2.4, 0.18, 1.2);
      wing.position.x = s * 2.2;
      const fleck = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 4), grey);
      fleck.scale.set(1.1, 0.2, 0.6);
      fleck.position.set(s * 3.2, 0.05, 0.35);
      pivot.add(wing, fleck);
      infest(pivot, [[s * 1.6, 0.18, -0.2, 0.42]], this.fade(ENEMY_COLORS.armor), this.node);
      pivot.userData.side = s;
      this.wings.push(pivot);
      this.body.add(pivot);
    }
    infest(this.body, [[0, 1.0, 0.5, 0.5]], this.fade(ENEMY_COLORS.armor), this.node);
    this.root.add(this.body);
    addOutlines(this.body);
    this.body.traverse((o) => {
      if (o.userData.isOutline) this.outlines.push(o);
    });
    this.applyShown();
  }

  /** A body material that can fade out (the camouflage). */
  private fade(color: string): THREE.MeshToonMaterial {
    const m = this.mat(color);
    m.transparent = true;
    this.fading.push(m);
    return m;
  }

  private applyShown(): void {
    const k = Math.max(this.shown, this.shimmer > 0 ? 0.55 : 0);
    for (const m of this.fading) m.opacity = k;
    for (const o of this.outlines) o.visible = k > 0.6;
  }

  /** Hidden, it can't be picked by aim assist or missile lock-on. */
  get aimable(): boolean {
    return this.shown > 0.5;
  }

  damage(amount: number, blast = false): void {
    super.damage(amount, blast);
    this.shimmer = 0.5;
  }

  protected think(ctx: Ctx): void {
    const { ship, world, dt, onScreen } = ctx;
    const p = this.root.position;
    const { dx, dz, dist } = this.distanceTo(ship);
    this.timer -= dt;
    this.shimmer = Math.max(0, this.shimmer - dt);
    const spread = this.state === 'reveal' || this.state === 'volley';
    for (const w of this.wings) w.rotation.z = w.userData.side * (spread ? 0.25 + Math.sin(this.time * 14) * 0.15 : Math.sin(this.time * 4) * 0.2);
    if (this.state === 'stalk') {
      // Glide around you, almost invisible against the snow.
      this.orbit += this.orbitDir * dt * 0.5;
      const tx = ship.root.position.x + Math.cos(this.orbit) * 26 - p.x;
      const tz = ship.root.position.z + Math.sin(this.orbit) * 26 - p.z;
      steer(this.vel, tx * 1.5, tz * 1.5, 18, 2, dt);
      this.shown = Math.max(OWL_HIDDEN, this.shown - dt * 2);
      this.root.rotation.y = approachAngle(this.root.rotation.y, facing(this.vel.x, this.vel.y), 3 * dt);
      if (this.timer <= 0 && ship.alive && dist < 55 && onScreen(this)) {
        this.state = 'reveal';
        this.timer = 0.7;
      }
    } else if (this.state === 'reveal') {
      // The tell: it fades into view, wings spread, eyes flaring.
      steer(this.vel, 0, 0, 18, 6, dt);
      this.shown = Math.min(1, this.shown + dt * 2.5);
      this.root.rotation.y = approachAngle(this.root.rotation.y, facing(dx, dz), 8 * dt);
      if (this.timer <= 0) {
        this.state = 'volley';
        this.timer = 0.4;
        this.volleys = 0;
      }
    } else if (this.state === 'volley') {
      // Two fans of ice feathers, the second filling the gaps of the first.
      steer(this.vel, 0, 0, 18, 6, dt);
      this.shown = 1;
      this.root.rotation.y = approachAngle(this.root.rotation.y, facing(dx, dz), 6 * dt);
      if (this.timer <= 0) {
        this.tmp.set(p.x, p.y, p.z);
        const aim = facing(dx, dz) + (this.volleys === 1 ? 0.12 : 0);
        fan(ctx, this.tmp, aim, 5, 0.95, 24, 7, 1);
        this.volleys++;
        this.timer = 0.4;
        if (this.volleys >= 2) {
          this.state = 'fade';
          this.timer = 0.9;
          // Swoop off to the other side of you while it fades away.
          this.orbit += Math.PI * (0.6 + Math.random() * 0.5) * this.orbitDir;
        }
      }
    } else {
      const tx = ship.root.position.x + Math.cos(this.orbit) * 26 - p.x;
      const tz = ship.root.position.z + Math.sin(this.orbit) * 26 - p.z;
      steer(this.vel, tx * 3, tz * 3, 40, 3, dt);
      this.root.rotation.y = approachAngle(this.root.rotation.y, facing(this.vel.x, this.vel.y), 6 * dt);
      this.shown = Math.max(OWL_HIDDEN, this.shown - dt * 1.4);
      if (this.timer <= 0) {
        this.state = 'stalk';
        this.timer = 3 + Math.random() * 1.6;
      }
    }
    p.x += this.vel.x * dt;
    p.z += this.vel.y * dt;
    p.y = flyY(world, p.x, p.z) + Math.sin(this.time * 2) * 0.4;
    this.applyShown();
    this.eye.color.set(ENEMY_GLOW).multiplyScalar(GLOW * (this.state === 'reveal' ? 2.6 + Math.sin(this.time * 30) * 0.6 : 1.4));
    this.node.color.set(ENEMY_GLOW).multiplyScalar(GLOW * 1.1);
    this.node.opacity = Math.max(this.shown, this.shimmer > 0 ? 0.55 : 0); // the growths hide with it
  }
}

// ---------------------------------------------------------------- Frost Drifter (ice)

/** About 4× a drone: a big, slow target worth fighting on its own. */
const DRIFTER_HP = 120;
/** The frost spray: a cone this long (from the drifter's middle)… */
const SPRAY_RANGE = 45;
/** …and this wide each side (35°, so 70° in all). */
const SPRAY_HALF = (35 * Math.PI) / 180;
/** The red warning before it sprays, then how long the spray lasts. */
const SPRAY_WARN = 1;
const SPRAY_TIME = 1.2;
/** Seconds between sprays (it drifts toward you meanwhile). */
const SPRAY_REST = 4;
const SPRAY_REST_EXTRA = 1;
/** Damage per tick (every 0.3 s) inside the spray, and how long each tick slows you. */
const SPRAY_DAMAGE = 2;
const SPRAY_CHILL = 2;
/** Slow: it drifts at this top speed, and holds off at about this distance. */
const DRIFTER_SPEED = 9;
const DRIFTER_STANDOFF = 30;
/** How fast its warning cone turns after you (radians a second); it doesn't turn once spraying. */
const DRIFTER_AIM_TURN = 1.2;
/** Drawn this much bigger than its parts are built (on top of the flyers' 1.5×): it should loom. */
const DRIFTER_SIZE = 1.15;

/**
 * A huge, slow gas-bag creature of the ice planet. It drifts toward you; a red cone on the ground
 * marks where it's about to spray, then a blast of freezing mist fills it: light damage, and it
 * chills you to 45% speed for 2 s (the Frost Wyrm's slow), so the Snow Owls can catch you.
 */
export class FrostDrifter extends Enemy {
  /** Wanders and is pushed apart from other flyers while it flies freely (not mid-attack). */
  protected override get canDrift(): boolean {
    return this.state === 'drift';
  }

  readonly radius = 2.6 * DRIFTER_SIZE;
  readonly kind = 'drone';
  readonly species = 'drifter';
  readonly hitBottom = -1.8 * DRIFTER_SIZE;
  readonly hitTop = 2 * DRIFTER_SIZE;
  readonly aimHeight = 0;
  private state: 'drift' | 'warn' | 'spray' = 'drift';
  private timer = 2 + Math.random() * 2;
  private tick = 0;
  /** The spray's direction (radians, atan2(dz, dx)). */
  private aim = 0;
  private readonly vel = new THREE.Vector2();
  private readonly side = Math.random() < 0.5 ? 1 : -1;
  private readonly body = new THREE.Group();
  private readonly tendrils: THREE.Object3D[] = [];
  private readonly cone = new THREE.Group();
  private readonly coneMesh: THREE.Mesh;
  private readonly streaks: THREE.Mesh[] = [];
  private readonly warnMat = glow('#ff3d3d', { transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }, 1.4);
  private readonly mistMat = glow('#6fd0ff', { transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }, 1.2);
  private readonly frostMat = glow('#dffaff', { transparent: true, opacity: 0.8, depthWrite: false }, 1.4);
  private readonly mouth = glow('#9fe8ff', {}, 1.6);
  private readonly node = glow(ENEMY_GLOW, {}, 1.3);
  private readonly tmp = new THREE.Vector3();

  constructor(hpMul = 1) {
    super(DRIFTER_HP * hpMul);
    this.salvage = 6;
    this.weight = 1.5;
    this.dropChance = 0.35;
    // A pale, ribbed gas bag, nose forward (-z), with a frosted underbelly.
    const hide = this.mat('#dfe9f5');
    const rib = this.mat('#9fb6cf');
    const bag = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12), hide);
    bag.scale.set(1.25, 1, 2.1);
    this.body.add(bag);
    for (const z of [-1.6, -0.4, 0.8, 2]) {
      const r = 1.6 * Math.sqrt(Math.max(0.05, 1 - (z / (1.6 * 2.1)) ** 2));
      const band = new THREE.Mesh(new THREE.TorusGeometry(r * 1.02, 0.09, 5, 20), rib);
      band.scale.set(1.25, 1, 1);
      band.position.z = z;
      this.body.add(band);
    }
    // Tail fins.
    for (const [rx, rz] of [[0, 0], [0, Math.PI / 2], [0, -Math.PI / 2]]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.2, 1.3), rib);
      const pivot = new THREE.Group();
      pivot.rotation.set(rx, 0, rz);
      fin.position.set(0, 1.2, 3.1);
      pivot.add(fin);
      this.body.add(pivot);
    }
    // The nozzle at the front, glowing icy blue (the spray comes from here).
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.16, 6, 14), rib);
    lip.position.set(0, -0.2, -3.25);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.45, 14), this.mouth);
    mouth.rotation.y = Math.PI;
    mouth.position.set(0, -0.2, -3.3);
    mouth.userData.noOutline = true;
    this.body.add(lip, mouth);
    // Icy tendrils hanging underneath.
    for (let i = 0; i < 6; i++) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.7 + (i % 3) * 0.25, 5), this.mat('#bfe6ff'));
      t.rotation.x = Math.PI;
      t.position.set((i % 2 ? 1 : -1) * (0.4 + (i % 3) * 0.25), -1.45, -1.2 + Math.floor(i / 2) * 1.1);
      this.tendrils.push(t);
      this.body.add(t);
    }
    // The Swarm has taken hold along its back.
    infest(this.body, [[0, 1.55, -0.6, 0.6], [0.7, 1.3, 1.1, 0.45], [-0.6, 1.4, 0.3, 0.4]], this.mat(ENEMY_COLORS.armor), this.node);
    this.body.scale.setScalar(DRIFTER_SIZE);
    this.root.add(this.body);
    addOutlines(this.body);
    // The spray cone, lying flat at flying height, pointing along +x before it's turned to the aim.
    this.coneMesh = new THREE.Mesh(new THREE.CircleGeometry(SPRAY_RANGE, 24, -SPRAY_HALF, SPRAY_HALF * 2), this.warnMat);
    this.coneMesh.rotation.x = -Math.PI / 2;
    this.coneMesh.userData.noOutline = true;
    this.cone.add(this.coneMesh);
    const puff = new THREE.SphereGeometry(1, 8, 6);
    for (let i = 0; i < 16; i++) {
      const st = new THREE.Mesh(puff, this.frostMat);
      st.userData.noOutline = true;
      this.streaks.push(st);
      this.cone.add(st);
    }
    this.cone.visible = false;
    this.cone.userData.keepSize = true; // the danger zone is its real size
    this.cone.userData.noOutline = true;
    this.root.add(this.cone);
  }

  /** Puff up before spraying (0–1), on top of its drawn size. */
  private swell(k: number): void {
    this.body.scale.setScalar(DRIFTER_SIZE * this.modelScale * (1 + Math.min(1, Math.max(0, k)) * 0.08));
  }

  /** Is the point (dx, dz) from the drifter inside the spray cone? Exactly the drawn shape. */
  private inCone(dx: number, dz: number): boolean {
    const u = dx * Math.cos(this.aim) + dz * Math.sin(this.aim);
    const v = -dx * Math.sin(this.aim) + dz * Math.cos(this.aim);
    return u > 0 && u * u + v * v < SPRAY_RANGE * SPRAY_RANGE && Math.abs(Math.atan2(v, u)) < SPRAY_HALF;
  }

  private showCone(spraying: boolean): void {
    this.cone.visible = true;
    this.cone.rotation.y = -this.aim - this.root.rotation.y;
    this.cone.position.y = -2; // just under flying height, where the ship is
    this.coneMesh.material = spraying ? this.mistMat : this.warnMat;
    this.streaks.forEach((st, i) => {
      st.visible = spraying;
      if (!spraying) return;
      // Puffs of freezing mist fanning out across the cone.
      const cycle = this.time * 1.6 + i / this.streaks.length;
      const f = cycle % 1;
      const across = Math.sin(i * 2.39 + Math.floor(cycle) * 1.7) * Math.tan(SPRAY_HALF) * 0.85;
      st.position.set(f * SPRAY_RANGE, 0.6 + Math.sin(i * 7.3) * 0.8, across * f * SPRAY_RANGE);
      st.scale.setScalar(0.8 + f * 3.2);
    });
  }

  protected think({ ship, world, dt, onScreen, effects }: Ctx): void {
    const p = this.root.position;
    const { dx, dz, dist } = this.distanceTo(ship);
    const toShip = Math.atan2(dz, dx);
    this.timer -= dt;
    for (const [i, t] of this.tendrils.entries()) t.rotation.z = Math.sin(this.time * 1.8 + i) * 0.25;
    if (this.state === 'drift') {
      // Lumber toward you, holding off a little and sliding sideways.
      const nx = dist > 0.01 ? dx / dist : 0;
      const nz = dist > 0.01 ? dz / dist : 0;
      const radial = (dist - DRIFTER_STANDOFF) * 0.5;
      steer(this.vel, nx * radial - nz * this.side * 3, nz * radial + nx * this.side * 3, DRIFTER_SPEED, 0.8, dt);
      this.root.rotation.y = approachAngle(this.root.rotation.y, facing(dx, dz), 1 * dt);
      if (this.timer <= 0 && ship.alive && dist < SPRAY_RANGE + 5 && onScreen(this)) {
        this.state = 'warn';
        this.timer = SPRAY_WARN;
        this.aim = toShip;
      }
    } else if (this.state === 'warn') {
      // The tell: it stops and swells, and a red cone marks where the spray will go (turning slowly after you).
      steer(this.vel, 0, 0, DRIFTER_SPEED, 4, dt);
      let d = toShip - this.aim;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.aim += Math.sign(d) * Math.min(Math.abs(d), DRIFTER_AIM_TURN * dt);
      this.root.rotation.y = approachAngle(this.root.rotation.y, facing(Math.cos(this.aim), Math.sin(this.aim)), 4 * dt);
      this.swell(1 - this.timer / SPRAY_WARN);
      this.showCone(false);
      this.warnMat.opacity = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(this.time * 24));
      if (this.timer <= 0) {
        this.state = 'spray';
        this.timer = SPRAY_TIME;
        this.tick = 0;
      }
    } else {
      // The spray: locked in place, so getting out of the cone works.
      steer(this.vel, 0, 0, DRIFTER_SPEED, 4, dt);
      this.swell(this.timer / SPRAY_TIME);
      this.showCone(true);
      this.mistMat.opacity = 0.32 + 0.1 * Math.sin(this.time * 25);
      this.tick -= dt;
      if (this.tick <= 0 && ship.alive && ship.invulnerable <= 0 && this.inCone(dx, dz)) {
        ship.damage(SPRAY_DAMAGE);
        ship.slowTime = Math.max(ship.slowTime, SPRAY_CHILL);
        const s = ship.root.position;
        for (let i = 0; i < 3; i++) effects.spark(this.tmp.set(s.x + (Math.random() - 0.5) * 3, s.y, s.z + (Math.random() - 0.5) * 3), '#bff4ff', 1.2);
        this.tick = 0.3;
      }
      if (this.timer <= 0) {
        this.state = 'drift';
        this.timer = SPRAY_REST + Math.random() * SPRAY_REST_EXTRA;
        this.cone.visible = false;
        this.swell(0);
      }
    }
    p.x += this.vel.x * dt;
    p.z += this.vel.y * dt;
    p.y = flyY(world, p.x, p.z) + 1.5 + Math.sin(this.time * 0.9) * 0.6;
    this.mouth.color.set('#9fe8ff').multiplyScalar(GLOW * (this.state === 'warn' ? 2.2 + Math.sin(this.time * 30) * 0.6 : this.state === 'spray' ? 2.6 : 1.1));
    this.node.color.set(ENEMY_GLOW).multiplyScalar(GLOW * (0.8 + Math.sin(this.time * 3) * 0.3));
  }
}

// ---------------------------------------------------------------- Stink Beetle (desert)

/** About 4× a drone, like the Frost Drifter: a big, slow target. */
const BEETLE_HP = 120;
/** Slow: it lumbers at this top speed, holding off at about this distance. */
const BEETLE_SPEED = 8;
const BEETLE_STANDOFF = 30;
/** Drawn this much bigger than its parts are built (on top of the flyers' 1.5×). */
const BEETLE_SIZE = 1.1;
/** Nose-up tilt, so you see some of its belly from the camera. */
const BEETLE_TILT = 0.6;
/** It lobs a stink glob at where you're heading, at most this far away… */
const GLOB_RANGE = 40;
/** …that flies this long (a marker shows where it'll land), then bursts into a cloud. */
const GLOB_FLIGHT = 1.1;
const GLOB_ARC = 7;
/** The tell before it throws (it swells and its tail pulses), then seconds between throws. */
const BEETLE_TELL = 0.6;
const BEETLE_REST = 4;
const BEETLE_REST_EXTRA = 1;
/** Each stink cloud: how wide and how long it hangs there; at most this many per beetle. */
const STINK_RADIUS = 20; // was 10
/** The bigger clouds are flattened a little so they don't tower up over the ship. */
const STINK_HEIGHT = 0.6;
const STINK_LIFE = 6;
const STINK_MAX = 3;
/**
 * Poison: inside a cloud you're poisoned, and it keeps hurting this long after you get out (a
 * tick of this much damage every half second, before the planet's damage multiplier).
 */
const POISON_TIME = 2.5;
const POISON_DAMAGE = 2;

/** The wings' see-through, veined look: drawn once and shared by every beetle. */
let wingParts: { geo: THREE.BufferGeometry; mat: THREE.MeshBasicMaterial; ghost: THREE.MeshBasicMaterial } | null = null;
function beetleWings(): NonNullable<typeof wingParts> {
  if (wingParts) return wingParts;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 48;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.ellipse(64, 24, 60, 20, 0, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255, 242, 232, 0.6)';
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(58, 31, 51, 0.95)';
  g.stroke();
  g.lineWidth = 1.5;
  g.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  for (const [y0, y1] of [[24, 14], [24, 26], [24, 36]]) {
    g.beginPath();
    g.moveTo(6, y0);
    g.quadraticCurveTo(60, y1, 116, y1);
    g.stroke();
  }
  g.beginPath();
  g.ellipse(100, 24, 9, 7, 0, 0, Math.PI * 2);
  g.fillStyle = '#e8336b';
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // The wing grows out from x = 0 (its root, at the beetle's back).
  const geo = new THREE.PlaneGeometry(2.8, 1).translate(1.4, 0, 0);
  geo.userData.shared = true;
  const opts = { map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide } as const;
  const mat = new THREE.MeshBasicMaterial({ ...opts });
  const ghost = new THREE.MeshBasicMaterial({ ...opts, opacity: 0.35 });
  mat.userData.shared = ghost.userData.shared = true;
  wingParts = { geo, mat, ghost };
  return wingParts;
}

interface Stink {
  group: THREE.Group;
  x: number;
  z: number;
  age: number;
}

/**
 * A big, chubby beetle of the desert, flying nose-up on small, fast-buzzing wings. It lobs stink
 * globs at where you're heading (a red ring marks where each will land); each bursts into a cloud
 * that hangs there for a few seconds. Inside one you're poisoned, and the poison keeps hurting for
 * a couple of seconds after you get out.
 */
export class StinkBeetle extends Enemy {
  /** Wanders and is pushed apart from other flyers while it flies freely (not mid-attack). */
  protected override get canDrift(): boolean {
    return this.state === 'drift';
  }

  readonly radius = 2.4 * BEETLE_SIZE;
  readonly kind = 'drone';
  readonly species = 'beetle';
  readonly hitBottom = -1.8 * BEETLE_SIZE;
  readonly hitTop = 2 * BEETLE_SIZE;
  readonly aimHeight = 0;
  private state: 'drift' | 'tell' = 'drift';
  private timer = 1.5 + Math.random() * 2;
  private readonly vel = new THREE.Vector2();
  private readonly side = Math.random() < 0.5 ? 1 : -1;
  private readonly body = new THREE.Group();
  private readonly tail: THREE.Object3D;
  private readonly wings: { pivot: THREE.Object3D; ghost: THREE.Object3D; phase: number; mirror: number }[] = [];
  /** Clouds and the glob in flight live here, held still in the world while the beetle moves. */
  private readonly fx = new THREE.Group();
  private readonly stinks: Stink[] = [];
  private glob: { mesh: THREE.Mesh; marker: THREE.Mesh; fromX: number; fromZ: number; fromY: number; x: number; z: number; t: number } | null = null;
  private readonly puffGeo = new THREE.SphereGeometry(1, 8, 6);
  private readonly stinkMat = glow('#b9cf3e', { transparent: true, opacity: 0.38, depthWrite: false }, 1);
  private readonly stinkCore = glow('#e2f06a', { transparent: true, opacity: 0.45, depthWrite: false }, 1.2);
  private readonly globMat = glow('#d6ee4a', {}, 1.6);
  private readonly warnMat = glow('#ff3d3d', { transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }, 1.3);
  private readonly node = glow(ENEMY_GLOW, {}, 1.3);
  private readonly tmp = new THREE.Vector3();

  constructor(hpMul = 1) {
    super(BEETLE_HP * hpMul);
    this.salvage = 6;
    this.weight = 1.5;
    this.dropChance = 0.35;
    // Desert colours: a purple shell with lighter bands over a dark plum underside, a pink head
    // (the spikes' colour), rust-brown legs, crimson-pink spikes.
    const shellMat = this.mat('#6a3570');
    const bandMat = this.mat('#9b62a3');
    const plum = this.mat('#3a1f33');
    const rust = this.mat('#b8603c');
    const crimson = this.mat('#d22d5c');
    // Built nose forward (-z); the whole body is then tilted nose-up.
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 10), shellMat);
    shell.scale.set(1.18, 1, 1.35);
    shell.position.y = 0.25;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 8), plum);
    belly.scale.set(1.05, 0.72, 1.2);
    belly.position.set(0, -0.45, 0.05);
    this.body.add(shell, belly);
    // Shell segments: bands arching over the back.
    for (const z of [-1.1, -0.35, 0.4, 1.15]) {
      const r = 1.5 * Math.sqrt(Math.max(0.1, 1 - (z / (1.5 * 1.35)) ** 2));
      const band = new THREE.Mesh(new THREE.TorusGeometry(r * 1.03, 0.08, 5, 14, Math.PI), bandMat);
      band.scale.set(1.18, 1, 1);
      band.position.set(0, 0.25, z);
      this.body.add(band);
    }
    // Crimson spikes along the back.
    for (const [x, z, h] of [[0, -0.8, 0.8], [0, 0.1, 0.95], [0, 0.95, 0.75], [0.65, -0.3, 0.55], [-0.65, -0.3, 0.55]]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.24, h, 6), crimson);
      spike.position.set(x, 1.55 + h * 0.3 - Math.abs(x) * 0.35, z);
      spike.rotation.set(z * 0.25, 0, -x * 0.5);
      this.body.add(spike);
    }
    // Head: pink, tucked under the front of the shell, with pale eyes and little mandibles.
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), crimson);
    head.position.set(0, -0.25, -1.75);
    this.body.add(head);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), this.mat('#efe4d6'));
      eye.position.set(s * 0.32, -0.05, -2.35);
      const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 5), this.mat('#efe4d6'));
      jaw.position.set(s * 0.15, -0.6, -2.3);
      jaw.rotation.set(-2.4, 0, s * 0.3);
      this.body.add(eye, jaw);
    }
    // Stubby legs tucked under the belly.
    for (let i = 0; i < 4; i++) {
      const leg = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.8, 6), rust);
      leg.position.set((i % 2 ? 1 : -1) * 0.75, -1.05, -0.6 + Math.floor(i / 2) * 0.9);
      leg.rotation.set(Math.PI, 0, (i % 2 ? -1 : 1) * 0.3);
      this.body.add(leg);
    }
    // The tail, where the stink comes from: a crimson stinger curling down at the back.
    const tail = new THREE.Group();
    const sting = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.4, 7), crimson);
    sting.rotation.x = Math.PI / 2 + 0.7;
    sting.position.set(0, -0.35, 0.55);
    tail.add(sting);
    tail.position.set(0, -0.3, 1.6);
    this.tail = tail;
    this.body.add(tail);
    // The Swarm has taken hold between the spikes.
    infest(this.body, [[0.5, 1.35, 0.5, 0.35], [-0.5, 1.4, 0.65, 0.3]], this.mat(ENEMY_COLORS.armor), this.node);
    this.body.rotation.x = BEETLE_TILT;
    addOutlines(this.body);
    // Small wings on its back that buzz too fast to see (a faint copy at the other end of each
    // beat blurs them). One shared texture and geometry for every beetle.
    const w = beetleWings();
    for (const [z, len, y] of [[-0.45, 1, 1.78], [0.4, 0.8, 1.72]]) {
      for (const mirror of [1, -1]) {
        const make = (mat: THREE.Material) => {
          const pivot = new THREE.Group();
          const m = new THREE.Mesh(w.geo, mat);
          m.scale.set(len, len, 1);
          m.rotation.x = -Math.PI / 2; // lying flat, out to the side
          m.userData.noHalo = true;
          pivot.add(m);
          pivot.position.set(mirror * 0.3, y, z);
          pivot.scale.x = mirror;
          this.body.add(pivot);
          return pivot;
        };
        this.wings.push({ pivot: make(w.mat), ghost: make(w.ghost), phase: Math.random() * 6, mirror });
      }
    }
    this.body.scale.setScalar(BEETLE_SIZE);
    this.root.add(this.body);
    this.fx.userData.keepSize = true; // the clouds are their real size
    this.fx.userData.noOutline = true;
    this.root.add(this.fx);
  }

  private wingBeat(): void {
    for (const w of this.wings) {
      // About 20 beats a second; the ghost shows the other end of the beat.
      const a = Math.sin(this.time * 125 + w.phase);
      w.pivot.rotation.z = 0.35 + a * 0.45;
      w.ghost.rotation.z = 0.35 - a * 0.45;
    }
  }

  private addStink(x: number, z: number): void {
    if (this.stinks.length >= STINK_MAX) {
      const old = this.stinks.shift()!;
      this.fx.remove(old.group);
    }
    const group = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.Mesh(this.puffGeo, this.stinkMat);
      const a = (i / 6) * Math.PI * 2;
      puff.position.set(Math.cos(a) * STINK_RADIUS * 0.5, Math.sin(i * 1.7) * 0.8, Math.sin(a) * STINK_RADIUS * 0.5);
      const r = STINK_RADIUS * (0.42 + (i % 2) * 0.1);
      puff.scale.set(r, r * STINK_HEIGHT, r);
      group.add(puff);
    }
    const core = new THREE.Mesh(this.puffGeo, this.stinkCore);
    core.scale.set(STINK_RADIUS * 0.4, STINK_RADIUS * 0.4 * STINK_HEIGHT, STINK_RADIUS * 0.4);
    group.add(core);
    group.traverse((o) => (o.userData.noOutline = o.userData.noHalo = true));
    this.fx.add(group);
    this.stinks.push({ group, x, z, age: 0 });
  }

  /**
   * The clouds and the glob in flight. Run every frame, also while the beetle itself doesn't act
   * (patrolling, flying home, frozen), or the clouds would be dragged along with it.
   */
  override update(ctx: Ctx): void {
    super.update(ctx);
    if (this.alive) this.updateFx(ctx);
  }

  private updateFx({ ship, world, dt, effects }: Ctx): void {
    const p = this.root.position;
    const s = ship.root.position;
    // The clouds and glob stay put in the world: undo the beetle's own turn and position.
    this.fx.rotation.y = -this.root.rotation.y;
    const cloudY = s.y - p.y; // at the ship's flying height
    const g = this.glob;
    if (g) {
      g.t += dt / GLOB_FLIGHT;
      const t = Math.min(1, g.t);
      const x = g.fromX + (g.x - g.fromX) * t;
      const z = g.fromZ + (g.z - g.fromZ) * t;
      const y = g.fromY + (s.y - g.fromY) * t + Math.sin(t * Math.PI) * GLOB_ARC;
      g.mesh.position.set(x - p.x, y - p.y, z - p.z);
      g.marker.position.set(g.x - p.x, cloudY - 1.2, g.z - p.z);
      this.warnMat.opacity = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(this.time * 20));
      if (t >= 1) {
        this.fx.remove(g.mesh, g.marker);
        g.marker.geometry.dispose();
        this.glob = null;
        this.addStink(g.x, g.z);
        effects.explosion(this.tmp.set(g.x, s.y, g.z), 2, world.heightAt(g.x, g.z));
      }
    }
    let inside = false;
    for (let i = this.stinks.length - 1; i >= 0; i--) {
      const c = this.stinks[i];
      c.age += dt;
      // Swell in, hang there churning, then thin out.
      const grow = Math.min(1, c.age / 0.4);
      const fade = Math.min(1, (STINK_LIFE - c.age) / 1);
      c.group.position.set(c.x - p.x, cloudY, c.z - p.z);
      c.group.rotation.y = c.age * 0.4;
      c.group.scale.setScalar(0.4 + grow * 0.6);
      c.group.visible = fade > 0;
      if (grow >= 1 && fade > 0 && Math.hypot(s.x - c.x, s.z - c.z) < STINK_RADIUS * 0.9) inside = true;
      if (c.age >= STINK_LIFE) {
        this.fx.remove(c.group);
        this.stinks.splice(i, 1);
      }
    }
    if (this.stinks.length) {
      const fadeAll = this.stinks.reduce((m, c) => Math.max(m, Math.min(1, (STINK_LIFE - c.age) / 1)), 0);
      this.stinkMat.opacity = 0.38 * Math.max(0.3, fadeAll);
    }
    if (inside && ship.alive) ship.poison(POISON_TIME, POISON_DAMAGE);
    // Green bubbles rising off a poisoned ship.
    if (ship.alive && ship.poisonTime > 0 && Math.random() < dt * 6) {
      effects.spark(this.tmp.set(s.x + (Math.random() - 0.5) * 2.5, s.y + 0.5, s.z + (Math.random() - 0.5) * 2.5), '#c6e84a', 1);
    }
  }

  protected think({ ship, world, dt, onScreen }: Ctx): void {
    const p = this.root.position;
    const s = ship.root.position;
    const { dx, dz, dist } = this.distanceTo(ship);
    this.timer -= dt;
    this.wingBeat();
    if (this.state === 'drift') {
      // Lumber toward you, holding off a little and sliding sideways.
      const nx = dist > 0.01 ? dx / dist : 0;
      const nz = dist > 0.01 ? dz / dist : 0;
      const radial = (dist - BEETLE_STANDOFF) * 0.5;
      steer(this.vel, nx * radial - nz * this.side * 3, nz * radial + nx * this.side * 3, BEETLE_SPEED, 0.8, dt);
      this.root.rotation.y = approachAngle(this.root.rotation.y, facing(dx, dz), 1.2 * dt);
      this.body.scale.setScalar(BEETLE_SIZE * this.modelScale);
      if (this.timer <= 0 && !this.glob && ship.alive && dist < GLOB_RANGE + 15 && onScreen(this)) {
        this.state = 'tell';
        this.timer = BEETLE_TELL;
      }
    } else {
      // The tell: it hangs back, swells and pulses its tail, then throws.
      steer(this.vel, 0, 0, BEETLE_SPEED, 4, dt);
      this.root.rotation.y = approachAngle(this.root.rotation.y, facing(dx, dz), 3 * dt);
      const k = 1 - this.timer / BEETLE_TELL;
      this.body.scale.setScalar(BEETLE_SIZE * this.modelScale * (1 + k * 0.08));
      this.tail.rotation.x = Math.sin(this.time * 30) * 0.25 * k;
      if (this.timer <= 0) {
        // Aim where you'll be in a moment, no farther than its range.
        let tx = s.x + ship.velocity.x * 0.6;
        let tz = s.z + ship.velocity.y * 0.6;
        const ax = tx - p.x;
        const az = tz - p.z;
        const reach = Math.hypot(ax, az);
        if (reach > GLOB_RANGE) {
          tx = p.x + (ax / reach) * GLOB_RANGE;
          tz = p.z + (az / reach) * GLOB_RANGE;
        }
        const mesh = new THREE.Mesh(this.puffGeo, this.globMat);
        mesh.scale.setScalar(0.9);
        const marker = new THREE.Mesh(new THREE.RingGeometry(STINK_RADIUS - 1.8, STINK_RADIUS, 40), this.warnMat);
        marker.rotation.x = -Math.PI / 2;
        mesh.userData.noOutline = marker.userData.noOutline = marker.userData.noHalo = true;
        this.fx.add(mesh, marker);
        this.glob = { mesh, marker, fromX: p.x, fromZ: p.z, fromY: p.y, x: tx, z: tz, t: 0 };
        this.state = 'drift';
        this.timer = BEETLE_REST + Math.random() * BEETLE_REST_EXTRA;
        this.tail.rotation.x = 0;
      }
    }
    p.x += this.vel.x * dt;
    p.z += this.vel.y * dt;
    p.y = flyY(world, p.x, p.z) + 1.2 + Math.sin(this.time * 2.2) * 0.35;

    this.node.color.set(ENEMY_GLOW).multiplyScalar(GLOW * (0.8 + Math.sin(this.time * 3) * 0.3));
  }
}

// ---------------------------------------------------------------- Sporecap (jungle)

const SPORE_RANGE = 60;
/** Tall enough that the cap stands above the jungle's canopy. */
const SPORE_STEM = 11;
/** Each spore cloud: how wide, how long it hangs in the air, how fast it drifts, and its sting. */
const SPORE_RADIUS = 9.5;
const SPORE_LIFE = 5;
/**
 * Each puff throws 3 clouds in a spread toward you, drifting different distances (about 17, 35
 * and 55 units: a cloud drifts 2.5× its starting speed before it stops).
 */
const SPORE_DRIFTS = [7, 14, 22];
const SPORE_SPREAD = 0.45; // radians between the clouds
const SPORE_MAX = 6; // clouds hanging in the air at once
const SPORE_DAMAGE = 3; // per tick, every 0.5 s you're inside one

interface Spore {
  mesh: THREE.Group;
  x: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
}

/**
 * A squat mushroom that puffs clouds of spores. The clouds drift toward where you are and hang
 * in the air for a few seconds, stinging while you're inside them: it doesn't shoot at you, it
 * fills the sky with places you have to fly around. Destroying it clears its clouds.
 */
export class Sporecap extends Enemy {
  readonly radius = 3;
  readonly kind = 'ground';
  readonly species = 'sporecap';
  readonly rooted = true;
  readonly hitBottom = SPORE_STEM - 2;
  readonly hitTop = SPORE_STEM + 4;
  readonly aimHeight = SPORE_STEM + 1;
  private timer = 2 + Math.random() * 2;
  private puffing = 0; // seconds left of the warning swell
  private tick = 0;
  private readonly cap = new THREE.Group();
  private readonly spores: Spore[] = [];
  private readonly sporeMat = glow('#ff9a4a', { transparent: true, opacity: 0.32, depthWrite: false }, 1.1);
  private readonly sporeCore = glow('#ffcf6a', { transparent: true, opacity: 0.5, depthWrite: false }, 1.3);
  private readonly gills = glow(ENEMY_GLOW, {}, 1.2);
  private readonly node = glow(ENEMY_GLOW, {}, 1.3);
  private readonly puffGeo = new THREE.SphereGeometry(1, 10, 8);

  constructor(hpMul = 1) {
    super(60 * hpMul);
    this.salvage = 5;
    this.weight = 1.2;
    this.dropChance = 0.3;
    const stemMat = this.mat('#efe3c4', false);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2, SPORE_STEM, 8), stemMat);
    stem.position.y = SPORE_STEM / 2;
    // A broad spotted cap in the planet's enemy colour (the infection has taken it over).
    this.cap.position.y = SPORE_STEM + 0.2;
    const top = new THREE.Mesh(new THREE.SphereGeometry(3.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.mat(ENEMY_COLORS.armor));
    top.scale.y = 0.7;
    const under = new THREE.Mesh(new THREE.CircleGeometry(3.5, 14), this.gills);
    under.rotation.x = Math.PI / 2;
    under.position.y = 0.02;
    under.userData.noOutline = true;
    this.cap.add(top, under);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const r = i % 2 ? 2.2 : 1.2;
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), this.mat('#fff1d6', false));
      spot.position.set(Math.cos(a) * r, Math.sqrt(Math.max(0, 1 - (r / 3.6) ** 2)) * 3.6 * 0.7 - 0.05, Math.sin(a) * r);
      spot.scale.y = 0.4;
      this.cap.add(spot);
    }
    // Smaller caps around its foot.
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 1;
      const baby = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), this.mat(ENEMY_COLORS.armor, false));
      baby.position.set(Math.cos(a) * 3, 1.2, Math.sin(a) * 3);
      baby.scale.set(1, 0.7, 1);
      const bstem = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 1.2, 6), stemMat);
      bstem.position.set(Math.cos(a) * 3, 0.6, Math.sin(a) * 3);
      this.root.add(baby, bstem);
    }
    this.root.add(stem, this.cap);
    infest(this.root, [[1.4, 4, 0.6, 0.7], [-1.2, 7.5, -0.8, 0.6], [0.9, 2, -1.2, 0.6]], this.mat(ENEMY_COLORS.body, false), this.node);
    addOutlines(this.root);
  }

  protected think({ ship, world, dt, onScreen }: Ctx): void {
    const p = this.root.position;
    p.y = world.heightAt(p.x, p.z);
    const s = ship.root.position;
    const { dist } = this.distanceTo(ship);
    const awake = ship.alive && dist < SPORE_RANGE;
    // The warning: the cap swells and its gills glow, then it puffs.
    if (this.puffing > 0) {
      this.puffing -= dt;
      const k = 1 - this.puffing / 0.7;
      this.cap.scale.set(1 + k * 0.25, 1 - k * 0.2, 1 + k * 0.25);
      this.gills.color.set(ENEMY_GLOW).multiplyScalar(GLOW * (1.2 + Math.sin(this.time * 30) * 0.6));
      if (this.puffing <= 0) {
        this.cap.scale.set(0.85, 1.25, 0.85);
        // Three clouds fanned toward where you are (and where you're going), landing near, middle
        // and far in a random order, so the whole lane fills up.
        const aim = Math.atan2(s.z + ship.velocity.y * 0.8 - p.z, s.x + ship.velocity.x * 0.8 - p.x);
        const drifts = [...SPORE_DRIFTS].sort(() => Math.random() - 0.5);
        for (let i = 0; i < 3; i++) {
          const a = aim + (i - 1) * SPORE_SPREAD;
          this.addSpore(p.x, p.z, Math.cos(a) * drifts[i], Math.sin(a) * drifts[i]);
        }
      }
    } else {
      this.cap.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 4));
      this.gills.color.set(ENEMY_GLOW).multiplyScalar(GLOW * 0.6);
      this.timer -= dt;
      if (this.timer <= 0 && awake && this.spores.length <= SPORE_MAX - 3 && onScreen(this) && claimRootedAttack(1.2)) {
        this.timer = 3.6 + Math.random() * 1.2;
        this.puffing = 0.7;
      }
    }
    // The clouds: drift (slowing down), swell, then fade. They sting while you're inside.
    this.tick -= dt;
    let inside = false;
    for (let i = this.spores.length - 1; i >= 0; i--) {
      const c = this.spores[i];
      c.age += dt;
      const slow = Math.exp(-c.age * 0.4); // drifts 2.5× its starting speed, slowing down
      c.x += c.vx * slow * dt;
      c.z += c.vz * slow * dt;
      const grow = Math.min(1, c.age / 0.6);
      const fade = c.age > SPORE_LIFE - 1 ? SPORE_LIFE - c.age : 1;
      c.mesh.position.set(c.x - p.x, s.y - 1 - p.y, c.z - p.z);
      c.mesh.scale.setScalar(SPORE_RADIUS * (0.4 + grow * 0.6) * (0.6 + 0.4 * Math.max(0, fade)));
      c.mesh.rotation.y += dt * 0.4;
      c.mesh.visible = fade > 0;
      if (grow >= 1 && Math.hypot(s.x - c.x, s.z - c.z) < SPORE_RADIUS * 0.9) inside = true;
      if (c.age >= SPORE_LIFE) {
        this.root.remove(c.mesh);
        this.spores.splice(i, 1);
      }
    }
    if (inside && this.tick <= 0 && ship.alive && ship.invulnerable <= 0) {
      ship.damage(SPORE_DAMAGE);
      this.tick = 0.5;
    }
    this.node.color.set(ENEMY_GLOW).multiplyScalar(GLOW * (0.8 + Math.sin(this.time * 4) * 0.3));
  }

  private addSpore(x: number, z: number, vx: number, vz: number): void {
    const mesh = new THREE.Group();
    // A lumpy cloud: a few overlapping puffs around a brighter middle.
    for (let i = 0; i < 5; i++) {
      const puff = new THREE.Mesh(this.puffGeo, this.sporeMat);
      const a = (i / 5) * Math.PI * 2;
      puff.position.set(Math.cos(a) * 0.45, Math.sin(i * 2.1) * 0.15, Math.sin(a) * 0.45);
      puff.scale.setScalar(0.55 + (i % 2) * 0.15);
      puff.userData.noOutline = true;
      mesh.add(puff);
    }
    const core = new THREE.Mesh(this.puffGeo, this.sporeCore);
    core.scale.setScalar(0.35);
    core.userData.noOutline = true;
    mesh.add(core);
    mesh.userData.keepSize = true; // the danger zone is its real size
    this.root.add(mesh);
    this.spores.push({ mesh, x, z, vx, vz, age: 0 });
  }
}
