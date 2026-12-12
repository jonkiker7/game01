import * as THREE from 'three';
import { TUNING } from './Tuning';
import type { Resist } from './run/Elements';
import type { Effects } from './Effects';
import { glow, rimToon } from './materials';
import type { Mortars } from './Mortars';
import type { EnemyShots, Hittable } from './Projectiles';
import type { Ship } from './Ship';
import type { World } from './World';

/**
 * Enemy colour schemes. `armor` is each enemy's main body colour (hulls, domes, cores), `body`
 * the darker detail parts (fins, barrels, treads), `stone` the towers' columns.
 * To change every enemy's colour, change DEFAULT_ENEMY_PALETTE (or add a new scheme here); a
 * level can also switch with setEnemyPalette() before its enemies are built (e.g. a desert level
 * going back to 'purple', where orange wouldn't stand out).
 */
export const ENEMY_PALETTES = {
  /** Bright orange: easy to spot against the jungle's greens, blues and purples. */
  orange: { armor: '#fe8200', body: '#fe002f', stone: '#fe8200' },
  /** The original dark purple (the desert planet). */
  purple: { armor: '#6a2f63', body: '#3b1d4a', stone: '#4a2f5e' },
  /** Crimson and near-black: stands out against the ice planet's whites and blues. */
  crimson: { armor: '#e0213f', body: '#2a0f22', stone: '#c41a36' },
};
export type EnemyPalette = keyof typeof ENEMY_PALETTES;
export const DEFAULT_ENEMY_PALETTE: EnemyPalette = 'orange';

/** The colours new enemies are built with (setEnemyPalette changes them). */
export const ENEMY_COLORS = { ...ENEMY_PALETTES[DEFAULT_ENEMY_PALETTE] };
export function setEnemyPalette(p: EnemyPalette): void {
  Object.assign(ENEMY_COLORS, ENEMY_PALETTES[p] ?? ENEMY_PALETTES[DEFAULT_ENEMY_PALETTE]);
}
export const ENEMY_GLOW = '#ff2e63';
/** Flying enemies are drawn this much bigger, so they're easier to see (their shots aren't). */
export const FLYER_SCALE = 1.5;
/** Enemies only attack inside this distance, which roughly matches what's visible on screen. */
export const ATTACK_RANGE = 36;
/** Towers lob mortars from much farther away (the landing ring warns you where they'll hit). */
export const TOWER_RANGE = 75;

/** The pilot's bonuses against enemies (set from Rook's upgrades when a sortie starts). */
export const PLAYER_BONUS = {
  /** First Strike: extra damage (fraction) to an enemy that hasn't been hurt yet. */
  firstStrike: 0,
};

/**
 * Only so many rooted enemies attack at once, so a garden of plants is a maze to fly through,
 * not a wall of thorns. A plant claims a slot for the length of its attack; if none is free it
 * waits and tries again. The manager advances `now` every frame.
 */
export const ROOTED_ATTACKS = { now: 0, max: 4, busy: [] as number[] };
export function claimRootedAttack(seconds: number): boolean {
  const r = ROOTED_ATTACKS;
  r.busy = r.busy.filter((t) => t > r.now);
  if (r.busy.length >= r.max) return false;
  r.busy.push(r.now + seconds);
  return true;
}

export interface Ctx {
  ship: Ship;
  shots: EnemyShots;
  mortars: Mortars;
  world: World;
  dt: number;
  /** True if this enemy's gun is on screen. Enemies only shoot when you can see them. */
  onScreen: (e: Enemy) => boolean;
  effects: Effects;
  /** For big moments (bosses announcing things). */
  hud?: { show: (text: string, seconds?: number) => void };
  /** Add a new enemy (e.g. a mine) at (x, z). */
  spawn: (e: Enemy, x: number, z: number) => void;
}

/** Every enemy species (see EnemyTypes.ts for the newer ones). */
export type Species = 'turret' | 'drone' | 'swarmer' | 'lancer' | 'crawler' | 'sniper' | 'minelayer' | 'pulsar' | 'thornbloom' | 'sporecap' | 'vulture' | 'owl' | 'drifter' | 'beetle' | 'mine' | 'boss' | 'bosspart' | 'saboteur' | 'pylon' | 'fortress';

export abstract class Enemy implements Hittable {
  readonly root = new THREE.Group();
  abstract readonly radius: number;
  abstract readonly hitBottom: number;
  abstract readonly hitTop: number;
  abstract readonly aimHeight: number;
  /** 'turret' = objective towers, 'drone' = anything flying, 'ground' = ground units. */
  abstract readonly kind: 'turret' | 'drone' | 'ground';
  /** Which kind of enemy this is (for spawning, names and tuning). */
  abstract readonly species: Species;
  /** Planted in one spot for good (plants, pylons): far-off ones don't use up the wave budget. */
  rooted: boolean = false;
  /** Placed when the arena was built (the jungle's garden of plants), not sent in a wave. */
  planted = false;
  /** Moved by its patrol group (see Patrols.ts) instead of acting for itself. */
  held = false;
  /** Salvage for destroying it. */
  salvage = 3;
  /** How much of a wave's enemy budget this takes (a swarm bug is a fraction, mines are free). */
  weight = 1;
  /** Whether aim assist and missile lock-on may pick this enemy (a shielded boss core says no). */
  /** Override: true while it flies freely (chasing, circling), so it may wander and be pushed apart. */
  protected get canDrift(): boolean {
    return false;
  }

  /** Whether it wanders and is pushed apart from other flyers right now. */
  get drifts(): boolean {
    return this.alive && !this.held && this.frozen <= 0 && this.canDrift;
  }

  /** Random phases for its wander, so no two enemies meander alike. */
  private readonly wanderSeed = [Math.random() * Math.PI * 2, Math.random() * 10, Math.random() * 10, 0.8 + Math.random() * 0.5];

  get aimable(): boolean {
    return true;
  }
  /** Chance a wreck drops a healing orb. */
  dropChance = 0.25;
  alive = true;
  /** A contract target (the "alpha"): bigger, tougher, marked on the radar. */
  elite = false;
  protected hp: number;
  protected flash = 0;
  protected readonly mats: THREE.MeshToonMaterial[] = [];
  /** Every toon material, for status tints (chilled blue, burning orange). */
  private readonly allMats: THREE.MeshToonMaterial[] = [];
  protected time = Math.random() * 10;

  // ---- Status effects (from Cryo and Plasma upgrades) ----
  /** Seconds left chilled (slowed), and chill stacks building toward a freeze. */
  chilled = 0;
  private chillStacks = 0;
  /** Seconds left frozen solid (can't move or shoot). */
  frozen = 0;
  /** Burning: damage per second and seconds left. */
  burnDps = 0;
  burnTime = 0;
  /**
   * Element level needed for each status to take hold (see run/Elements.ts): set from the
   * planet and the species when the enemy is placed.
   */
  resist: Resist = { arc: 1, cryo: 1, plasma: 1 };
  /** When the "resisted" cue last showed (performance.now ms), so it isn't spammed. */
  resistCueAt = 0;
  private ice: THREE.Mesh | null = null;

  constructor(public maxHp: number) {
    this.hp = maxHp;
  }

  /** Set by the manager so a kill can trigger effects/score. */
  onKilled?: (e: Enemy) => void;

  /** `blast` is true for missiles and explosions (they get past shields). */
  damage(amount: number, _blast = false): void {
    if (!this.alive) return;
    if (this.hp >= this.maxHp) amount *= 1 + PLAYER_BONUS.firstStrike;
    this.hp -= amount;
    this.flash = 0.08;
    if (this.hp <= 0) {
      this.alive = false;
      this.onKilled?.(this);
    }
  }

  get burning(): boolean {
    return this.burnTime > 0;
  }

  /** Whether an element at this level gets past the enemy's resistance. */
  takes(element: keyof Resist, level: number): boolean {
    return level >= this.resist[element];
  }

  /**
   * Add chill stacks (an element `level`, for resistance); 5 stacks freezes the enemy for
   * `freezeTime`. Returns true if this chill froze it.
   */
  chill(stacks: number, level: number, freezeTime = 1.6): boolean {
    if (!this.alive || !this.takes('cryo', level)) return false;
    this.chilled = Math.max(this.chilled, 2.5);
    this.chillStacks += stacks;
    if (this.chillStacks >= 4.999) {
      this.chillStacks = 0;
      this.freeze(freezeTime, level);
      return true;
    }
    return false;
  }

  freeze(seconds: number, level: number): void {
    if (!this.alive || !this.takes('cryo', level)) return;
    this.frozen = Math.max(this.frozen, seconds);
    this.chilled = Math.max(this.chilled, seconds + 1);
  }

  ignite(dps: number, seconds: number, level: number): void {
    if (!this.alive || !this.takes('plasma', level)) return;
    this.burnDps = Math.max(this.burnDps, dps);
    this.burnTime = Math.max(this.burnTime, seconds);
  }

  update(ctx: Ctx): void {
    const dt = ctx.dt;
    this.time += dt;
    this.flash = Math.max(0, this.flash - dt);

    // Burning: damage over time (in small ticks, without the white hit flash).
    if (this.burnTime > 0) {
      this.burnTime -= dt;
      this.hp -= this.burnDps * dt;
      if (this.hp <= 0 && this.alive) {
        this.alive = false;
        this.onKilled?.(this);
        return;
      }
      if (this.burnTime <= 0) this.burnDps = 0;
    }
    this.frozen = Math.max(0, this.frozen - dt);
    this.chilled = Math.max(0, this.chilled - dt);
    if (this.chilled <= 0) this.chillStacks = 0;

    // Status tint: frozen pale blue, chilled blue, burning flickering orange; hits flash white.
    let r = 0;
    let g = 0;
    let b = 0;
    if (this.frozen > 0) [r, g, b] = [0.35, 0.7, 0.95];
    else if (this.chilled > 0) [r, g, b] = [0.08, 0.28, 0.55];
    if (this.burnTime > 0) {
      const k = 0.55 + Math.sin(this.time * 22) * 0.25;
      r = Math.max(r, 0.95 * k);
      g = Math.max(g, 0.35 * k);
      b = Math.max(b, 0.05 * k);
    }
    for (const m of this.allMats) m.emissive.setRGB(r, g, b);
    if (this.flash > 0) for (const m of this.mats) m.emissive.setRGB(1, 1, 1);

    // Ice shell while frozen.
    if (this.frozen > 0 && !this.ice) {
      this.ice = new THREE.Mesh(
        new THREE.IcosahedronGeometry(this.radius * 1.25, 1),
        glow('#c8f6ff', { transparent: true, opacity: 0.4, depthWrite: false }, 1.2),
      );
      this.ice.position.y = this.aimHeight + (this.kind === 'turret' ? 0.8 : 0);
      this.root.add(this.ice);
    }
    if (this.ice) this.ice.visible = this.frozen > 0;

    // Frozen enemies don't act; chilled ones act at a slower pace.
    if (this.frozen > 0 || this.held) return;
    this.think(this.chilled > 0 ? { ...ctx, dt: dt * 0.55 } : ctx);
    // A gentle random wander on top of its own moves (a smooth, never-repeating heading).
    const D = TUNING.drift;
    if (D.wander > 0 && this.drifts) {
      const [base, s1, s2, f] = this.wanderSeed;
      const t = this.time * D.turn * f;
      const a = base + Math.sin(t * 0.7 + s1) * 2.4 + Math.sin(t * 1.3 + s2) * 1.6;
      const w = D.wander * (this.chilled > 0 ? 0.55 : 1) * dt;
      this.root.position.x += Math.cos(a) * w;
      this.root.position.z += Math.sin(a) * w;
    }
  }

  protected abstract think(ctx: Ctx): void;

  /**
   * Draw this enemy `f` times bigger: every part of its model (and its hit size, so shots that
   * look like hits are hits), but not attack warnings (parts marked `userData.keepSize`).
   */
  /** Multiply this enemy's health (and its maximum) by `k`. */
  toughen(k: number): void {
    this.maxHp *= k;
    this.hp *= k;
  }

  /** Health left, 0–1 (for health bars). */
  get healthLeft(): number {
    return Math.max(0, this.hp / this.maxHp);
  }

  /** How much bigger than built this enemy is drawn (see growModel). */
  modelScale = 1;

  growModel(f: number): void {
    this.modelScale *= f;
    for (const c of this.root.children) {
      if (c.userData.keepSize) continue;
      c.scale.multiplyScalar(f);
      c.position.multiplyScalar(f);
    }
    const size = this as unknown as { radius: number; hitTop: number; hitBottom: number };
    size.radius *= f;
    size.hitTop *= f;
    size.hitBottom *= f;
  }

  /** @param flashes whether this part flashes white when hit (towers only flash their gun). */
  protected mat(color: string, flashes = true): THREE.MeshToonMaterial {
    const m = rimToon(color, ENEMY_GLOW, 0.75);
    this.allMats.push(m);
    if (flashes) this.mats.push(m);
    return m;
  }

  protected distanceTo(ship: Ship): { dx: number; dz: number; dist: number } {
    const dx = ship.root.position.x - this.root.position.x;
    const dz = ship.root.position.z - this.root.position.z;
    return { dx, dz, dist: Math.hypot(dx, dz) };
  }
}

