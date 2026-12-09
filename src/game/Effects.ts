import * as THREE from 'three';
import { GUN_LOOK, GunHits, PRIMARY_LOOKS, type WeaponLook } from './GunFx';
import { MissileBursts } from './MissileFx';
import type { MissileKind } from './MissileModel';
import { OrdnanceBursts } from './OrdnanceFx';
import { GLOW, glow, toon } from './materials';
import { mulberry32 } from './math';

interface Effect {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  from: number;
  to: number;
  alpha: number;
}

class EffectPool {
  private readonly items: Effect[] = [];
  private next = 0;

  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, size: number, flat = false) {
    for (let i = 0; i < size; i++) {
      const mat = glow('#ffffff', {
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: flat ? THREE.DoubleSide : THREE.FrontSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      if (flat) mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.items.push({ mesh, mat, life: 0, maxLife: 1, from: 1, to: 1, alpha: 1 });
    }
  }

  /** Reuses the oldest slot when the pool is full, so effects never fail to appear. */
  spawn(pos: THREE.Vector3, color: THREE.ColorRepresentation, life: number, from: number, to: number, alpha: number) {
    const e = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    e.life = e.maxLife = life;
    e.from = from;
    e.to = to;
    e.alpha = alpha;
    e.mat.color.set(color).multiplyScalar(GLOW);
    e.mesh.position.copy(pos);
    e.mesh.scale.setScalar(from);
    e.mesh.visible = true;
  }

  update(dt: number): void {
    for (const e of this.items) {
      if (e.life <= 0) continue;
      e.life -= dt;
      const k = 1 - Math.max(0, e.life) / e.maxLife; // 0 → 1
      const ease = 1 - (1 - k) * (1 - k); // fast start, slow finish
      e.mesh.scale.setScalar(e.from + (e.to - e.from) * ease);
      e.mat.opacity = (1 - k) * e.alpha;
      if (e.life <= 0) e.mesh.visible = false;
    }
  }
}

/**
 * Physics particles (embers, debris): fly out, fall with gravity, shrink away.
 * One InstancedMesh per kind, so hundreds cost a single draw call.
 */
class Particles {
  private readonly mesh: THREE.InstancedMesh;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly size: Float32Array;
  private readonly spin: Float32Array;
  private next = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    geo: THREE.BufferGeometry,
    material: THREE.Material,
    private readonly max: number,
    private readonly gravity: number,
  ) {
    this.mesh = new THREE.InstancedMesh(geo, material, max);
    this.mesh.frustumCulled = false;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.size = new Float32Array(max);
    this.spin = new Float32Array(max);
    // Start every instance hidden (zero scale).
    for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
    scene.add(this.mesh);
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.life[i] = this.maxLife[i] = life;
    this.size[i] = size;
    this.spin[i] = Math.random() * 10;
  }

  update(dt: number, groundY: (x: number, z: number) => number): void {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      this.vel[j + 1] -= this.gravity * dt;
      const drag = Math.exp(-1.2 * dt);
      this.vel[j] *= drag;
      this.vel[j + 2] *= drag;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      // Bounce off the ground, losing most of the energy.
      const gy = groundY(this.pos[j], this.pos[j + 2]) + 0.2;
      if (this.pos[j + 1] < gy) {
        this.pos[j + 1] = gy;
        this.vel[j + 1] *= -0.35;
        this.vel[j] *= 0.6;
        this.vel[j + 2] *= 0.6;
      }
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      const sc = this.size[i] * Math.min(1, k * 2.5);
      this.spin[i] += dt * 8;
      this.q.setFromEuler(this.e.set(this.spin[i], this.spin[i] * 0.7, 0));
      this.p.set(this.pos[j], this.pos[j + 1], this.pos[j + 2]);
      this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s.set(sc, sc, sc)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/**
 * Glowing spores drifting in the air around the camera: cheap atmosphere, very Hades.
 * The field wraps around the view so it's always full.
 */
class Motes {
  private readonly mesh: THREE.InstancedMesh;
  private readonly base: Float32Array;
  private readonly phase: Float32Array;
  private readonly m = new THREE.Matrix4();
  private time = 0;
  private static readonly W = 110;
  private static readonly D = 80;

  constructor(
    scene: THREE.Scene,
    private readonly count = 80,
  ) {
    const mat = glow('#e9ffa0', { transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 6, 4), mat, count);
    this.mesh.frustumCulled = false;
    const rand = mulberry32(5);
    this.base = new Float32Array(count * 3);
    this.phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      // Height relative to the camera focus (the ship): from near the ground up past the ship.
      this.base.set([rand() * Motes.W, -28 + rand() * 36, rand() * Motes.D], i * 3);
      this.phase[i] = rand() * Math.PI * 2;
    }
    scene.add(this.mesh);
  }

  update(dt: number, focus: THREE.Vector3): void {
    this.time += dt;
    const t = this.time;
    const W = Motes.W;
    const D = Motes.D;
    for (let i = 0; i < this.count; i++) {
      const j = i * 3;
      const ph = this.phase[i];
      // Slow drift, wrapped into a box centred on the camera focus.
      const wx = this.base[j] + t * 1.2 + Math.sin(t * 0.7 + ph) * 2;
      const wz = this.base[j + 2] - t * 0.8 + Math.cos(t * 0.5 + ph) * 2;
      const x = focus.x + ((((wx - focus.x) % W) + W) % W) - W / 2;
      const z = focus.z + ((((wz - focus.z) % D) + D) % D) - D / 2;
      const y = focus.y + this.base[j + 1] + Math.sin(t + ph) * 0.6;
      const s = 0.7 + Math.sin(t * 3 + ph) * 0.3;
      this.mesh.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(x, y, z));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/**
 * All the short-lived visual effects: explosions, shockwave rings, hit sparks.
 * Pooled so that big fights don't create garbage and stutter on phones.
 */
export class Effects {
  private readonly blasts: EffectPool;
  private readonly rings: EffectPool;
  private readonly sparks: EffectPool;
  private readonly trails: EffectPool;
  private readonly embers: Particles;
  private readonly debris: Particles;
  private readonly motes: Motes;
  /** Each gun's hit effects (from its own sheet). */
  private readonly gunHits = new Map<WeaponLook, GunHits>();
  private readonly missileBursts: MissileBursts;
  private readonly ordnance: OrdnanceBursts;
  private readonly tmp = new THREE.Vector3();
  private readonly bolts: THREE.Mesh[] = [];
  private nextBolt = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly groundY: (x: number, z: number) => number,
  ) {
    // Made up front so a gun's first hit doesn't stall while its shader compiles.
    for (const look of Object.values(PRIMARY_LOOKS)) this.gunHits.set(look, new GunHits(scene, look));
    const sphere = new THREE.SphereGeometry(1, 12, 8);
    this.blasts = new EffectPool(scene, sphere, 32);
    this.rings = new EffectPool(scene, new THREE.RingGeometry(0.8, 1, 32), 16, true);
    this.sparks = new EffectPool(scene, new THREE.SphereGeometry(1, 6, 4), 60);
    this.trails = new EffectPool(scene, new THREE.SphereGeometry(1, 6, 4), 140);
    this.embers = new Particles(
      scene,
      new THREE.OctahedronGeometry(1, 0),
      glow('#ffb347', { blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
      260,
      22,
    );
    this.debris = new Particles(scene, new THREE.DodecahedronGeometry(1, 0), toon('#2c1533'), 90, 38);
    this.motes = new Motes(scene);
    this.missileBursts = new MissileBursts(scene);
    this.ordnance = new OrdnanceBursts(scene);
    // Lightning bolts: ribbons of 8 segments, reused.
    for (let i = 0; i < 16; i++) {
      const segs = 8;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((segs + 1) * 2 * 3), 3));
      const index: number[] = [];
      for (let k = 0; k < segs; k++) {
        const a = k * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      geo.setIndex(index);
      const bolt = new THREE.Mesh(
        geo,
        glow('#a9c8ff', { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
      );
      bolt.visible = false;
      bolt.frustumCulled = false;
      scene.add(bolt);
      this.bolts.push(bolt);
    }
  }

  /** Glowing streak behind the engines while boosting. */
  trail(pos: THREE.Vector3): void {
    this.trails.spawn(pos, '#6ff7ff', 0.5, 0.7, 0.12, 0.9);
  }

  /** A jagged lightning bolt between two points that flickers out quickly. */
  lightning(from: THREE.Vector3, to: THREE.Vector3, color = '#a9c8ff'): void {
    const bolt = this.bolts[this.nextBolt];
    this.nextBolt = (this.nextBolt + 1) % this.bolts.length;
    const pos = bolt.geometry.getAttribute('position') as THREE.BufferAttribute;
    const segs = pos.count / 2 - 1;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dz) || 1;
    // Sideways direction (on the ground plane) for the ribbon's width and the zig-zag.
    const sx = -dz / len;
    const sz = dx / len;
    for (let i = 0; i <= segs; i++) {
      const k = i / segs;
      const jag = i === 0 || i === segs ? 0 : (Math.random() - 0.5) * 2.4;
      const x = from.x + dx * k + sx * jag;
      const y = from.y + (to.y - from.y) * k;
      const z = from.z + dz * k + sz * jag;
      pos.setXYZ(i * 2, x - sx * 0.25, y, z - sz * 0.25);
      pos.setXYZ(i * 2 + 1, x + sx * 0.25, y, z + sz * 0.25);
    }
    pos.needsUpdate = true;
    bolt.geometry.computeBoundingSphere();
    (bolt.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(GLOW * 1.4);
    bolt.userData.life = 0.16;
    bolt.visible = true;
    this.sparks.spawn(to, color, 0.15, 0.4, 1.6, 1);
  }

  /** Nova shockwave: a wide violet ring, a flash, and sparks. */
  /** A boost charge going off: a coloured ring out to `radius`. */
  burst(pos: THREE.Vector3, radius: number, color: string): void {
    this.rings.spawn(pos, color, 0.45, 2, radius * 1.05, 0.9);
    this.rings.spawn(pos, '#ffffff', 0.25, 1, radius * 0.6, 0.6);
    this.embersBurst(pos, 14, 16, 0.12);
  }

  nova(pos: THREE.Vector3, radius: number): void {
    this.rings.spawn(pos, '#c9a8ff', 0.55, 2, radius * 1.05, 1);
    this.rings.spawn(pos, '#ffffff', 0.3, 1, radius * 0.7, 0.8);
    this.blasts.spawn(pos, '#d9c2ff', 0.35, 2, radius * 0.45, 0.7);
    this.embersBurst(pos, 24, 22, 0.16);
  }

  /** Green flash and ring when a healing orb is collected. */
  pickupBurst(pos: THREE.Vector3): void {
    this.rings.spawn(pos, '#5dff8a', 0.45, 1, 7, 0.9);
    this.blasts.spawn(pos, '#b8ffc6', 0.25, 1, 3.5, 0.8);
    this.sparks.spawn(pos, '#8dff9e', 0.3, 0.5, 2.5, 1);
  }

  /** Cyan shockwave ring and a flash when the ship kicks into a boost. */
  boostBurst(pos: THREE.Vector3): void {
    this.rings.spawn(pos, '#6ff7ff', 0.4, 1.5, 9, 0.9);
    this.blasts.spawn(pos, '#bffcff', 0.18, 1.2, 3.2, 0.6);
    this.embersBurst(pos, 10, 10, 0.14);
  }

  /** A burst of glowing embers flung outward and upward. */
  embersBurst(pos: THREE.Vector3, count: number, speed: number, size = 0.18): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.embers.emit(
        pos.x,
        pos.y,
        pos.z,
        Math.cos(a) * s,
        speed * (0.4 + Math.random() * 0.9),
        Math.sin(a) * s,
        0.5 + Math.random() * 0.6,
        size * (0.6 + Math.random() * 0.8),
      );
    }
  }

  /** Toon machine gun hit: a spark star on an enemy, or a flash and ring on the ground. */
  gunHit(pos: THREE.Vector3, ground: boolean, look: WeaponLook = GUN_LOOK): void {
    let hits = this.gunHits.get(look);
    if (!hits) this.gunHits.set(look, (hits = new GunHits(this.scene, look)));
    hits.hit(pos, ground);
  }

  /** A hit flash where a bullet connects. */
  spark(pos: THREE.Vector3, color: THREE.ColorRepresentation = '#fff2b0', size = 1): void {
    this.sparks.spawn(pos, color, 0.12, 0.3 * size, 1.1 * size, 1);
    this.embersBurst(pos, 2, 9 * size, 0.12);
  }

  /** Fireball + bright core + flat shockwave ring on the ground. */
  /** The kick of a missile leaving the launcher. */
  missileLaunch(pos: THREE.Vector3, scale = 1): void {
    // A volley (Swarm Rockets) fires several at once: a burst for the first two is plenty.
    if (this.launchLoad >= 2) return;
    this.launchLoad += 1;
    this.missileBursts.launch(pos, scale);
  }

  /**
   * How busy the missile effects are: each explosion (or launch) adds 1 and it drains a few per
   * second. When several go off together (Cluster Bomb bomblets, a Swarm volley) the extras
   * draw less, so five explosions cost little more than two.
   */
  private boomLoad = 0;
  private launchLoad = 0;

  /** A Cluster bomblet thrown from `from`, spinning through the air to land at `to` in `t` s. */
  bombletToss(from: THREE.Vector3, to: THREE.Vector3, t: number): void {
    this.ordnance.bomblet(from, to, t);
  }

  /**
   * A missile exploding, in the comic style. Each kind has its own look:
   *  - missile / cluster canister: a white flash, a pink/orange BOOM that cools into black smoke
   *    chunks, smoke puffs, and solid debris thrown out.
   *  - swarm: a small 4-point sparkle pop (a volley is many of them, so it stays light).
   *  - bomblet: a quick POP with rays and a ring.
   *  - bomb (Siege Bomb): the BOOM plus a jagged ground slam and a broken shockwave ring.
   */
  missileExplosion(pos: THREE.Vector3, size: number, kind: MissileKind | 'bomblet' = 'missile'): void {
    const crowd = this.boomLoad;
    if (kind === 'swarm' || kind === 'bomblet') {
      this.boomLoad += 0.5;
      if (kind === 'swarm') this.ordnance.swarmPop(pos, size);
      else this.ordnance.clusterPop(pos, size);
      const share = 1 / (1 + crowd);
      this.embersBurst(pos, Math.round((2 + size) * share), 6 + size * 2);
      return;
    }
    this.boomLoad += 1;
    if (kind === 'bomb') this.ordnance.siegeSlam(pos, size);
    if (crowd < 1) {
      this.missileBursts.boom(pos, size);
    } else {
      // Others are already going off: the BOOM itself, no smoke puffs (the big see-through
      // sprites are what slows phones), and a share of the embers and debris.
      this.missileBursts.boom(pos, size, crowd < 2 ? 1 : 0);
    }
    const share = 1 / (1 + crowd);
    this.embersBurst(pos, Math.round((4 + size) * share), 8 + size * 2.5);
    const chunks = Math.round((3 + size) * share);
    for (let i = 0; i < chunks; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 6 + Math.random() * size * 2;
      this.debris.emit(pos.x, pos.y, pos.z, Math.cos(a) * s, 10 + Math.random() * 10, Math.sin(a) * s, 1.4, 0.25 + Math.random() * 0.35);
    }
  }

  explosion(pos: THREE.Vector3, size: number, groundY: number): void {
    // Several deaths at once (a Cluster Bomb or Swarm volley clearing a group): the extras skip
    // the widest, faintest glow and the ground ring, and share out the embers and debris, so
    // the screen isn't filled with overlapping see-through layers.
    const crowd = this.boomLoad;
    this.boomLoad += 0.5;
    const share = 1 / (1 + crowd);
    this.blasts.spawn(pos, '#ffb347', 0.5, size * 0.2, size, 1);
    this.blasts.spawn(pos, '#fff3c4', 0.22, size * 0.15, size * 0.55, 1);
    if (crowd < 1) this.blasts.spawn(pos, '#ff5a3c', 0.75, size * 0.5, size * 1.4, 0.35);
    if (crowd < 1 && pos.y - groundY < 6) {
      this.tmp.set(pos.x, groundY + 0.3, pos.z);
      this.rings.spawn(this.tmp, '#ffd27a', 0.5, size * 0.3, size * 2.2, 0.8);
    }
    this.embersBurst(pos, Math.round((8 + size * 3) * share), 8 + size * 2.5);
    // Chunks of rock and metal thrown out of the blast.
    const chunks = Math.round((3 + size) * share);
    for (let i = 0; i < chunks; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 6 + Math.random() * size * 2;
      this.debris.emit(pos.x, pos.y, pos.z, Math.cos(a) * s, 10 + Math.random() * 10, Math.sin(a) * s, 1.4, 0.25 + Math.random() * 0.35);
    }
  }

  update(dt: number, focus: THREE.Vector3): void {
    this.boomLoad = Math.max(0, this.boomLoad - dt * 4);
    this.launchLoad = Math.max(0, this.launchLoad - dt * 8);
    for (const b of this.bolts) {
      if (!b.visible) continue;
      b.userData.life -= dt;
      (b.material as THREE.MeshBasicMaterial).opacity = Math.max(0, b.userData.life / 0.16) * (0.7 + Math.random() * 0.3);
      if (b.userData.life <= 0) b.visible = false;
    }
    this.embers.update(dt, this.groundY);
    this.debris.update(dt, this.groundY);
    this.motes.update(dt, focus);
    this.trails.update(dt);
    this.blasts.update(dt);
    this.rings.update(dt);
    this.sparks.update(dt);
    for (const hits of this.gunHits.values()) hits.update(dt);
    this.missileBursts.update(dt);
    this.ordnance.update(dt);
  }
}
