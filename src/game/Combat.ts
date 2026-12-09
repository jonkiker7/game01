import * as THREE from 'three';
import type { Effects } from './Effects';
import type { Enemy, EnemyManager } from './Enemies';
import type { Hittable } from './Projectiles';
import { arcRounds, arcWarheads, cryoRounds, cryoWarheads, plasmaRounds, plasmaWarheads } from './run/Elements';
import type { Stats } from './run/Upgrades';

export type HitSource = 'gun' | 'missile' | 'bomblet' | 'ram' | 'nova' | 'arc' | 'meltdown' | 'burst';

const ARC_COLOR = '#a9c8ff';

type ElLevel = ['arc' | 'cryo' | 'plasma', number];
const roundsOf = (s: Stats): ElLevel | null =>
  s.arcRounds ? ['arc', s.arcRounds] : s.cryoRounds ? ['cryo', s.cryoRounds] : s.plasmaRounds ? ['plasma', s.plasmaRounds] : null;
const warheadsOf = (s: Stats): ElLevel | null =>
  s.arcWarheads ? ['arc', s.arcWarheads] : s.cryoWarheads ? ['cryo', s.cryoWarheads] : s.plasmaWarheads ? ['plasma', s.plasmaWarheads] : null;

/**
 * Every hit on an enemy goes through here, so upgrades can react to it:
 * - Arc: lightning chains to nearby enemies.
 * - Cryo: chill (slow) and freeze; Frostbite makes chilled/frozen enemies take more damage.
 * - Plasma: set enemies burning; Meltdown makes burning enemies explode when destroyed.
 * Damage dealt also charges the special ability.
 */
export class Combat {
  /** Called with the damage actually dealt (charges the special). */
  onDamage?: (amount: number, source: HitSource) => void;
  private staticTimer = 2.5;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();

  constructor(
    private readonly enemies: EnemyManager,
    private readonly effects: Effects,
    private readonly stats: () => Stats,
  ) {}

  hit(target: Hittable, amount: number, source: HitSource): void {
    const e = target as Enemy;
    if (!e.alive) return;
    const s = this.stats();

    // Frostbite: chilled enemies take +20%, frozen ones +50%.
    let dmg = amount;
    if (s.frostbite > 0) dmg *= e.frozen > 0 ? 1.5 : e.chilled > 0 ? 1.2 : 1;

    // Elemental effects (applied before the damage so a killing blow still triggers visuals).
    const fromGun = source === 'gun';
    const fromBlast = source === 'missile' || source === 'bomblet';
    // Each status only takes hold if the element's level beats the enemy's resistance.
    // When it doesn't, a dull grey puff says so (at most once a second per enemy).
    const el = fromGun ? roundsOf(s) : fromBlast ? warheadsOf(s) : null;
    if (el && el[0] !== 'arc' && !e.takes(el[0], el[1])) {
      const now = performance.now();
      if (now - e.resistCueAt > 1000) {
        e.resistCueAt = now;
        this.effects.spark(this.posOf(e, this.a), '#8c96a3', 2.4);
      }
    }
    if (fromGun && s.cryoRounds > 0) {
      const c = cryoRounds(s.cryoRounds);
      if (e.chill(5 / c.hitsToFreeze, s.cryoRounds, c.freeze) && c.spread > 0) {
        // Level 3+: the freeze chills everything around it.
        const p = this.posOf(e, this.a);
        this.enemies.forEachNear(p.x, p.z, c.spread, (o) => o !== e && o.chill(2, s.cryoRounds, c.freeze));
      }
    }
    if (fromBlast && s.cryoWarheads > 0) e.freeze(cryoWarheads(s.cryoWarheads).freeze, s.cryoWarheads);
    if (source === 'arc' && s.superconductor > 0) e.chill(2, Math.max(s.cryoRounds, s.cryoWarheads, 1));
    const igniteGun = fromGun && s.plasmaRounds > 0;
    const igniteBlast = fromBlast && s.plasmaWarheads > 0;
    if (igniteGun || igniteBlast) {
      const level = igniteBlast ? s.plasmaWarheads : s.plasmaRounds;
      // Thermal Shock: igniting a chilled or frozen enemy bursts for extra damage.
      if (s.thermalShock > 0 && !e.burning && (e.chilled > 0 || e.frozen > 0) && e.takes('plasma', level)) {
        dmg += 30;
        this.effects.spark(this.posOf(e, this.a), '#ffffff', 2.2);
      }
      if (igniteBlast) {
        const p = plasmaWarheads(level);
        e.ignite(p.dps, p.time, level);
      } else {
        const p = plasmaRounds(level);
        e.ignite(p.dps, p.time, level);
        // Level 3+: the fire catches enemies nearby.
        if (p.spread > 0) {
          const at = this.posOf(e, this.a);
          this.enemies.forEachNear(at.x, at.z, p.spread, (o) => o !== e && o.ignite(p.dps, p.time, level));
        }
      }
    }

    // Gunfire can be blocked by shields; missiles and explosions get through.
    e.damage(dmg, source !== 'gun' && source !== 'arc');
    this.onDamage?.(dmg, source);

    // Arc: chain lightning onward.
    if (fromGun && s.arcRounds > 0) {
      const a = arcRounds(s.arcRounds);
      if (Math.random() < a.chance) this.chain(e, a.jumps, a.damage, a.range, s.arcRounds);
    }
    if (fromBlast && s.arcWarheads > 0) {
      const a = arcWarheads(s.arcWarheads);
      this.chain(e, a.jumps, a.damage, a.range, s.arcWarheads);
    }
  }

  /**
   * After a missile or bomblet blast of `radius`: Cryo and Plasma Warheads also reach past the
   * blast (their `reach`), freezing or igniting without damage.
   */
  blastReach(pos: THREE.Vector3, radius: number): void {
    const s = this.stats();
    if (s.cryoWarheads > 0) {
      const c = cryoWarheads(s.cryoWarheads);
      if (c.reach > 1) this.enemies.damageAt(pos, radius * c.reach, 0, (e) => e.freeze(c.freeze, s.cryoWarheads));
    }
    if (s.plasmaWarheads > 0) {
      const p = plasmaWarheads(s.plasmaWarheads);
      if (p.reach > 1) this.enemies.damageAt(pos, radius * p.reach, 0, (e) => e.ignite(p.dps, p.time, s.plasmaWarheads));
    }
  }

  /**
   * Lightning jumps from `from` to up to `count` nearby enemies within `range`, skipping any
   * that resist Arc at this `level`.
   */
  chain(from: Enemy, count: number, damage: number, range: number, level: number): void {
    const start = this.posOf(from, this.a).clone();
    const skip = new Set<Enemy>([from]);
    let targets = this.enemies.nearest(start.x, start.z, range, count, skip);
    if (targets.some((t) => !t.takes('arc', level))) {
      // Look again past the resistant ones.
      for (const t of targets) if (!t.takes('arc', level)) skip.add(t);
      targets = this.enemies.nearest(start.x, start.z, range, count, skip);
      targets = targets.filter((t) => t.takes('arc', level));
    }
    let prev = start;
    for (const t of targets) {
      const p = this.posOf(t, this.b).clone();
      this.effects.lightning(prev, p, ARC_COLOR);
      this.hit(t, damage, 'arc');
      prev = p;
    }
  }

  /** Static Field: every few seconds, zap the enemy nearest the ship. */
  update(dt: number, ship: THREE.Vector3): void {
    const s = this.stats();
    if (s.staticField <= 0) return;
    this.staticTimer -= dt;
    if (this.staticTimer > 0) return;
    this.staticTimer = 2.5 / (1 + 0.5 * (s.staticField - 1));
    const [t] = this.enemies.nearest(ship.x, ship.z, 40, 1);
    if (!t) return;
    this.effects.lightning(this.a.copy(ship), this.posOf(t, this.b), ARC_COLOR);
    this.hit(t, 18 + 8 * s.staticField, 'arc');
  }

  /** Meltdown: a burning enemy explodes when destroyed. */
  onKill(e: Enemy, pos: THREE.Vector3, groundY: number): void {
    if (this.stats().meltdown <= 0 || !e.burning) return;
    this.effects.explosion(pos, 5, groundY);
    this.enemies.damageAt(pos, 8, 30, (t, amt) => this.hit(t, amt, 'meltdown'));
  }

  /** Where an enemy appears on screen, at flying height (for drawing lightning). */
  private posOf(e: Enemy, out: THREE.Vector3): THREE.Vector3 {
    return this.enemies.visualPosition(e, out);
  }
}
