/**
 * Gameplay numbers that the dev panel (`?dev`) can change while you play. Edit the defaults
 * here to make a change permanent.
 */
/**
 * Patrol groups (see Patrols.ts): on a planet where they're on, its travel missions (Rescue, Escort,
 * Sabotage, Hold, Cargo, Destroy the Hive) have groups that patrol their own patch of the map
 * instead of waves. Every planet starts from these and overrides what differs (in TUNING below).
 * Distances are in map units (the screen is about 150 across); the counts are final (the
 * enemy-count trial doesn't halve them again).
 */
const PATROL_BASE = {
  enabled: false, // patrol groups instead of waves on this planet's travel missions
  hybrid: true, // groups are the mission's special kinds only; drones and swarmers still come in waves
  waveScale: 1, // hybrid: × how many wave drones and swarmers at once
  zoneArea: 6000, // square units of flyable map per group
  corridorZoneArea: 0, // the same on the corridor maps (Cargo, Escort); 0 = as zoneArea
  minGroups: 3, // never fewer than this many groups
  perMission: 0.075, // more groups per mission number (0.075 = +7.5% each)
  kindsPerGroup: 1, // different enemy kinds in each group (where the mission has that many); was 2
  perKind: 1, // enemies of each kind in a group
  swarmersPerKind: 2, // a swarmer pick brings this many
  nestSpacing: 40, // group homes stay at least this far apart
  arriveClear: 85, // and at least this far from where you arrive
  loopRadius: 45, // the patrol loop reaches about this far from home
  loopPoints: 4, // corners of the loop
  loopSpeed: 14, // patrol flying speed (units per second)
  formation: 7, // how far apart a group's members fly
  attackRange: 45, // a group attacks when you come this close (or shoot one)
  leash: 70, // it gives up once you're this far from its home
  corridorLeash: 70, // the same on the narrow corridor maps (Cargo, Escort)
  maxAttackingGroups: 0, // groups attacking at once (0 = no limit)
  returnSpeed: 24, // flying home after giving up
  refill: 15, // seconds before a wiped-out group comes back
  refillAway: 90, // ...only while you're at least this far from its home
  crawlerTether: 30, // a Crawler only walks within this radius of its home (0 = never moves)
};
export type PatrolSettings = typeof PATROL_BASE;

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
    strength: 1.1, // × every enemy's health, bosses included (not mission objectives or mines)
    damage: 1.1, // × all damage enemies deal to you
  },
  /**
   * Enemy movement while they chase you (free flight, not mid-attack): a gentle random wander on
   * top of their usual moves, and flyers pushing apart so they don't stack in one spot.
   */
  drift: {
    wander: 8, // speed of the random wander (units per second; 0 = off)
    turn: 1, // how often the wander changes direction (× ; higher = twitchier)
    spacing: 5, // flyers keep at least this far apart, edge to edge (0 = off)
    push: 18, // how fast they push apart when closer than that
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
  /** Patrol groups for each planet (PATROL_BASE above, with each planet's own changes). */
  // The jungle has no special flyers, so its groups are drones and swarmers (not hybrid); its
  // plants stay in the garden.
  patrolsJungle: { ...PATROL_BASE, enabled: true, hybrid: false, zoneArea: 5000, minGroups: 4 },
  patrolsDesert: { ...PATROL_BASE, enabled: true, zoneArea: 5000, corridorZoneArea: 5500, minGroups: 3 },
  patrolsIce: { ...PATROL_BASE, enabled: true, zoneArea: 3500, minGroups: 5 },
};

/** A planet's patrol settings. */
export function patrolSettings(planet: 'jungle' | 'desert' | 'ice'): PatrolSettings {
  return planet === 'desert' ? TUNING.patrolsDesert : planet === 'ice' ? TUNING.patrolsIce : TUNING.patrolsJungle;
}

/** `n` enemies scaled by TUNING.enemies.count (never fewer than 1 when there were some). */
export function fewer(n: number): number {
  return n <= 0 ? 0 : Math.max(1, Math.round(n * TUNING.enemies.count));
}
