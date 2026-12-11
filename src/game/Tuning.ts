/**
 * Gameplay numbers that the dev panel (`?dev`) can change while you play. Edit the defaults
 * here to make a change permanent.
 */
export const TUNING = {
  /**
   * Every enemy (not bosses or mission objectives), trialled 2026-12-09: half as many, twice the
   * health, so each fight is a duel with time to rest in between. Set both to 1 to go back.
   */
  enemies: {
    count: 0.5, // × wave sizes and rates, hives, plants, waiting enemies, packs, squads
    health: 2, // × each enemy's health
    flyerHealth: 2, // flyers (drones, swarmers, Lancers, Snipers, Mine Layers, Vultures, Owls, Frost Drifters): × this on top
    towerHealth: 0.75, // hives and rooted plants (Thornbloom, Sporecap, Pulsar): × this on top
    healDrops: 0.5, // × each enemy's chance to drop a healing orb (upgrades' bonus unchanged)
  },
  ship: {
    maxSpeed: 52, // units per second at full stick
    boostSpeed: 160,
    rollSpeed: 115, // kick of a sideways or backward dash (barrel roll / backflip)
  },
  /**
   * Score. Balanced so finishing fast beats farming: the time bonus per second left on the clock
   * is worth more than the damage you could deal to the waves in that second (waves give roughly
   * 10–25 damage a second), but damage still adds up to about as much as the bonuses.
   */
  score: {
    perDamage: 1, // points per point of damage dealt
    clear: 1000, // finishing a mission
    bossClear: 2500, // beating the boss
    perSecond: 30, // time bonus per second left on the mission clock
    protect: 1000, // bonus at full health on what you protect (generator, convoy)
  },
  /**
   * Pulsar spirals. A pulsar's shots are weakest when other pulsars stand close by (so a cluster
   * doesn't stack into instant death) and grow to full damage as they spread apart.
   */
  pulsar: {
    arms: 2, // spiral arms (was 3)
    volleyGap: 0.26, // seconds between volleys (was 0.16): fewer orbs on each arm
    minDamage: 1.5, // per shot, with another pulsar right next to it
    maxDamage: 4, // per shot, once the nearest other pulsar is `fullDamageSpacing` away (or none)
    fullDamageSpacing: 50,
    wakeDelay: 2.5, // seconds after arriving before its first spiral
  },
  nova: {
    cooldown: 10, // seconds after firing before Nova is ready again
    damagePerSecond: 150, // damage you deal (not counting Nova itself) that takes 1 second off
  },
  towerBombs: {
    speed: 34, // units per second across the ground
    radius: 20, // blast radius (matches the red warning ring)
    damage: 14,
  },
  swarmers: {
    chaseSpeed: 26,
    diveRange: 26, // starts a dive when this close
    windup: 0.85, // seconds of glowing tell before diving
    diveSpeed: 44,
    diveTime: 1, // seconds a dive lasts
    hitRadius: 2.4, // contact distance
    damage: 4, // per bug that hits
    restMin: 2.4, // seconds between dives: restMin to restMin + restExtra
    restExtra: 2,
  },
};

/** `n` enemies scaled by TUNING.enemies.count (never fewer than 1 when there were some). */
export function fewer(n: number): number {
  return n <= 0 ? 0 : Math.max(1, Math.round(n * TUNING.enemies.count));
}
