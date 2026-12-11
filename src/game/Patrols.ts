import type { Enemy, Species } from './EnemyBase';
import { approachAngle } from './math';
import { HOVER_HEIGHT, type Ship } from './Ship';
import type { World } from './World';

/**
 * Patrol groups (trial on the desert): instead of a steady trickle of waves, a mission's enemies
 * live in groups spread across the map in proportion to its size. Each group has a home (its
 * nest) and flies a slow loop around it until it notices you. Then it chases you, but only so far
 * from home (the leash) before giving up and flying back. Only a couple of groups attack at once;
 * others that notice you hold back until a slot frees up. A wiped-out nest stays empty for a while,
 * then refills only while you're far away.
 */

/** Notices you inside this distance of any member. */
export const PATROL_NOTICE = 45;
/** Gives up the chase once you're this far from its nest. */
export const PATROL_LEASH = 70;
/**
 * Groups attacking you at once; the rest hold back until a slot frees. No limit for now: every
 * group that notices you attacks, and the leash keeps the chase local (a limit of 2 left groups
 * sitting and watching you without ever attacking).
 */
export const PATROL_MAX_ENGAGED = Infinity;
/** The loop around the nest: 4 points about this far out, flown at this speed (a lap takes about 15 s). */
const LOOP_RADIUS = 45;
const LOOP_POINTS = 4;
const LOOP_SPEED = 14;
/** How far apart a group's members fly (a ring this wide), so they never stack on top of each other. */
const FORMATION_RADIUS = 7;
/** Flying home after giving up. */
const RETURN_SPEED = 24;
/** An empty nest refills after this long, once you're at least this far away (off screen). */
export const PATROL_REFILL = 15;
const REFILL_AWAY = 90;

type State = 'patrol' | 'alert' | 'engaged' | 'return' | 'empty';

interface Group {
  nest: { x: number; z: number };
  loop: { x: number; z: number }[];
  /** Where the group's formation is on its loop, and which loop point it's heading for. */
  anchor: { x: number; z: number };
  leg: number;
  members: Enemy[];
  /** Each member's place in the formation, relative to the anchor. */
  slots: Map<Enemy, { x: number; z: number }>;
  /** Health last frame, to tell when one is shot. */
  health: Map<Enemy, number>;
  state: State;
  emptyFor: number;
}

export class Patrols {
  private groups: Group[] = [];
  private stopped = false;

  constructor(
    private readonly world: World,
    /** Spawn one group's members at (x, z) (picks the kind itself). */
    private readonly spawnGroup: (x: number, z: number) => Enemy[],
  ) {}

  get count(): number {
    return this.groups.length;
  }

  /** For tests and tuning: how many groups are in each state. */
  states(): Record<State, number> {
    const out: Record<State, number> = { patrol: 0, alert: 0, engaged: 0, return: 0, empty: 0 };
    for (const g of this.groups) out[g.state]++;
    return out;
  }

  clear(): void {
    for (const g of this.groups) for (const e of g.members) e.held = false;
    this.groups = [];
    this.stopped = false;
  }

  /** No more refills (the mission is over). */
  stop(): void {
    this.stopped = true;
  }

  /** A new group at this nest, with a loop of points around it that stay inside the arena. */
  add(nest: { x: number; z: number }, rand: () => number, inside: (x: number, z: number) => boolean): void {
    const loop: { x: number; z: number }[] = [];
    const start = rand() * Math.PI * 2;
    for (let i = 0; i < LOOP_POINTS; i++) {
      const a = start + (i / LOOP_POINTS) * Math.PI * 2 + (rand() - 0.5) * 0.6;
      const r = LOOP_RADIUS * (0.7 + rand() * 0.3);
      // As far out as fits inside the arena (narrow maps get a smaller loop there).
      let pt = { ...nest };
      for (const k of [1, 0.75, 0.5, 0.3]) {
        const x = nest.x + Math.cos(a) * r * k;
        const z = nest.z + Math.sin(a) * r * k;
        if (inside(x, z)) {
          pt = { x, z };
          break;
        }
      }
      loop.push(pt);
    }
    const g: Group = { nest, loop, anchor: { ...loop[0] }, leg: 1, members: [], slots: new Map(), health: new Map(), state: 'patrol', emptyFor: 0 };
    this.fill(g, rand);
    this.groups.push(g);
  }

  private fill(g: Group, rand: () => number = Math.random): void {
    g.members = this.spawnGroup(g.anchor.x, g.anchor.z);
    g.slots.clear();
    g.health.clear();
    g.members.forEach((e, i) => {
      const a = (i / Math.max(1, g.members.length)) * Math.PI * 2 + rand() * 0.4;
      const r = g.members.length > 1 ? FORMATION_RADIUS : 0;
      g.slots.set(e, { x: Math.cos(a) * r, z: Math.sin(a) * r });
      g.health.set(e, e.healthLeft);
      e.held = true;
      e.root.position.y = this.world.heightAt(e.root.position.x, e.root.position.z) + HOVER_HEIGHT;
    });
    g.state = 'patrol';
    g.anchor = { ...g.loop[0] };
    g.leg = 1;
  }

  update(dt: number, ship: Ship): void {
    const s = ship.root.position;
    let engaged = 0;
    for (const g of this.groups) {
      g.members = g.members.filter((e) => e.alive);
      if (g.members.length === 0 && g.state !== 'empty') {
        g.state = 'empty';
        g.emptyFor = 0;
      }
      if (g.state === 'engaged') engaged++;
    }
    for (const g of this.groups) {
      if (g.state === 'empty') {
        g.emptyFor += dt;
        if (!this.stopped && g.emptyFor > PATROL_REFILL && Math.hypot(s.x - g.nest.x, s.z - g.nest.z) > REFILL_AWAY) this.fill(g);
        continue;
      }
      // Shot? It fights back, whatever the limit.
      let shot = false;
      for (const e of g.members) {
        const h = e.healthLeft;
        if (h < (g.health.get(e) ?? 1) - 1e-6) shot = true;
        g.health.set(e, h);
      }
      const near = ship.alive && g.members.some((e) => Math.hypot(e.root.position.x - s.x, e.root.position.z - s.z) < PATROL_NOTICE);
      const fromNest = Math.hypot(s.x - g.nest.x, s.z - g.nest.z);
      if (g.state === 'engaged') {
        if (!ship.alive || fromNest > PATROL_LEASH) {
          // Leash: give up and fly home.
          g.state = 'return';
          engaged--;
        }
      } else if (shot && ship.alive && fromNest <= PATROL_LEASH) {
        g.state = 'engaged';
        engaged++;
      } else if (g.state === 'patrol' || g.state === 'alert') {
        if (near && engaged < PATROL_MAX_ENGAGED) {
          g.state = 'engaged';
          engaged++;
        } else if (near) g.state = 'alert';
        else g.state = 'patrol';
      }
      for (const e of g.members) e.held = g.state !== 'engaged';
      if (g.state === 'engaged') continue;
      if (g.state === 'patrol') {
        // Slowly round the loop.
        const t = g.loop[g.leg];
        const dx = t.x - g.anchor.x;
        const dz = t.z - g.anchor.z;
        const d = Math.hypot(dx, dz);
        const step = LOOP_SPEED * dt;
        if (d <= step) {
          g.anchor = { ...t };
          g.leg = (g.leg + 1) % g.loop.length;
        } else {
          g.anchor.x += (dx / d) * step;
          g.anchor.z += (dz / d) * step;
        }
      }
      let home = true;
      for (const e of g.members) {
        if (e.frozen > 0) continue;
        const slot = g.slots.get(e) ?? { x: 0, z: 0 };
        const speed = g.state === 'return' ? RETURN_SPEED : LOOP_SPEED * 1.6;
        const d = this.move(e, g.anchor.x + slot.x, g.anchor.z + slot.z, speed, dt);
        if (d > 6) home = false;
        // Waiting its turn: watch you.
        if (g.state === 'alert') e.root.rotation.y = approachAngle(e.root.rotation.y, Math.atan2(-(s.x - e.root.position.x), -(s.z - e.root.position.z)), 3 * dt);
      }
      if (g.state === 'return' && home) g.state = 'patrol';
    }
  }

  /** Fly toward (x, z) at up to `speed`, facing the way it's going. Returns the distance left. */
  private move(e: Enemy, x: number, z: number, speed: number, dt: number): number {
    const p = e.root.position;
    const dx = x - p.x;
    const dz = z - p.z;
    const d = Math.hypot(dx, dz);
    const step = Math.min(d, speed * dt);
    if (d > 0.01) {
      p.x += (dx / d) * step;
      p.z += (dz / d) * step;
      if (d > 0.5) e.root.rotation.y = approachAngle(e.root.rotation.y, Math.atan2(-dx, -dz), 3 * dt);
    }
    const ground = this.world.heightAt(p.x, p.z) + HOVER_HEIGHT;
    p.y += (ground + Math.sin(performance.now() / 600 + p.x) * 0.4 - p.y) * Math.min(1, dt * 3);
    return d - step;
  }
}

/** Flying kinds only: walkers stay out of patrol groups. */
export function patrolKinds(types: Species[], flying: Species[]): Species[] {
  return types.filter((t) => flying.includes(t));
}
