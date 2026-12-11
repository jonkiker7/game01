import * as THREE from 'three';
import type { Contract } from '../../base/Save';
import { type ArenaBounds, createEnemy, type Enemy, type EnemyManager, NATIVE_ROOTED, NATIVE_SPECIES, type Species, ZONE_SPECIES } from '../Enemies';
import { type Boss, BOSS_NAMES, type BossId, Sandworm } from '../Bosses';
import { type EnemyPalette, PLAYER_BONUS, setEnemyPalette } from '../EnemyBase';
import type { Hud } from '../Hud';
import type { Blip } from '../Radar';
import type { Ship } from '../Ship';
import type { World } from '../World';
import { type ArenaShape, blobArena, corridorArena } from '../ArenaShape';
import type { ContractTracker } from './Contracts';
import { CORRIDOR_MISSIONS, createMission, DroneSquad, type Mission, type MissionDeps, MISSION_RADIUS, MISSION_TITLES, type MissionKind } from './Missions';
import { type ArenaVisual, type Gate, REWARD_STYLE, type Reward } from './Arena';
import type { RunUI } from './RunUI';
import { audio } from '../../audio/Audio';
import { patrolSettings, TUNING } from '../Tuning';
import { defaultStats, PRIMARY_NAMES, rollUpgrades, rollWeapons, SECONDARY_NAMES, type Stats, type Upgrade, UPGRADES } from './Upgrades';

/**
 * A sortie visits the planets in PLANETS in order. On each: (warm-ups on the first,) regular
 * missions getting tougher each time, the planet's boss, then a bonus round. Change PLANETS to
 * rebalance the sortie's length and difficulty.
 */
export type Planet = 'jungle' | 'desert' | 'ice';
interface PlanetSpec {
  id: Planet;
  name: string;
  /** Easy missions to start with (only on the first planet). */
  warmups: number;
  /** Regular missions before this planet's boss. */
  missions: number;
  /** Enemies' health (bosses included), × the jungle's. */
  armor: number;
  /** How hard enemies hit, × the jungle's. */
  power: number;
  /** Extra weight for some species in this planet's waves (the rest count 1). */
  waveWeights?: Partial<Record<Species, number>>;
  /**
   * How many of the planet's own enemy types (from `pool`) each mission adds to the constants:
   * drones, swarmers and the planet's native creature are in every mission's waves.
   */
  types: number;
  /** This planet's own wildlife, taken over by the Swarm: in every mission's waves here. */
  native: Species;
  /** More native creatures in every mission's waves, alongside `native`. */
  moreNatives?: Species[];
  /** The planet's own enemies, on top of the constants (each planet plays differently). */
  pool: Species[];
  /**
   * Ground units: each mission picks one of these and places a few at the start, like towers
   * (never replaced, never in waves or patrol groups). The jungle has none: its plants are its garden.
   */
  ground?: Species[];
  /** How many more enemies the waves bring, × the jungle's (more at once, arriving faster). */
  spawn: number;
  /** Enemy colours, picked to stand out against the planet. */
  palette: EnemyPalette;
  /** The boss waiting at the end of this planet. */
  boss: BossId;
}
/** The planets of a sortie, in order: each ends with its own boss and a bonus round. */
/**
 * The Swarm is everywhere: drones and swarmers are in every mission's waves on every planet
 * (and every planet has at least one mission with hives). Each planet adds its native creature
 * and a few enemies of its own.
 */
export const CONSTANT_SPECIES: Species[] = ['drone', 'swarmer'];
/** The jungle teaches you to fly: its own plants to weave between (Thornblooms and Sporecaps; no Pulsars). */
const JUNGLE_POOL: Species[] = ['sporecap'];
/** How often each type comes in the jungle's waves: mostly flyers, each plant just 1 spawn in 10. */
const JUNGLE_WAVES: Partial<Record<Species, number>> = { drone: 5, swarmer: 3, thornbloom: 1, sporecap: 1 };
/** The ice planet's Snow Owls turn up 4× as often as each other type. */
const ICE_WAVES: Partial<Record<Species, number>> = { owl: 4, drifter: 1 };
/**
 * Planets other than the jungle: each mission adds one flyer from these to its natives...
 */
const FLYER_POOL: Species[] = ['lancer', 'sniper', 'minelayer'];
/** ...and one ground unit from these, placed at the start like towers (see PlanetSpec.ground). */
const GROUND_POOL: Species[] = ['pulsar', 'crawler'];

export const PLANETS: PlanetSpec[] = [
  { id: 'jungle', name: 'JUNGLE PLANET', warmups: 3, missions: 4, armor: 1, power: 1, waveWeights: JUNGLE_WAVES, types: 1, spawn: 1.5, palette: 'orange', boss: 'titan', native: 'thornbloom', pool: JUNGLE_POOL },
  { id: 'desert', name: 'DESERT PLANET', warmups: 0, missions: 5, armor: 1.5, power: 1.5, types: 1, spawn: 2.5, palette: 'purple', boss: 'worm', native: 'vulture', moreNatives: ['beetle'], pool: FLYER_POOL, ground: GROUND_POOL },
  { id: 'ice', name: 'ICE PLANET', warmups: 0, missions: 5, armor: 3, power: 3, waveWeights: ICE_WAVES, types: 1, spawn: 3, palette: 'crimson', boss: 'wyrm', native: 'owl', moreNatives: ['drifter'], pool: FLYER_POOL, ground: GROUND_POOL },
];
type StageKind = 'warmup' | 'mission' | 'boss' | 'bonus';
interface Stage {
  planet: number;
  kind: StageKind;
  /** 1 = the planet's first regular mission (difficulty ramps up from there). */
  level: number;
  /** The planet's first stage (its name shows with the mission title). */
  first: boolean;
}
/** Every stage of a sortie, in order. */
export const SCHEDULE: Stage[] = PLANETS.flatMap((p, planet): Stage[] => [
  ...Array.from({ length: p.warmups }, (_, i): Stage => ({ planet, kind: 'warmup', level: 1, first: i === 0 })),
  ...Array.from({ length: p.missions }, (_, i): Stage => ({ planet, kind: 'mission', level: i + 1, first: p.warmups === 0 && i === 0 })),
  { planet, kind: 'boss', level: p.missions + 1, first: false },
  { planet, kind: 'bonus', level: p.missions + 1, first: false },
]);
export const SECTORS = SCHEDULE.length;
/** Enemy health in the warm-ups (regular missions start at 1 and rise 15% each). */
const WARMUP_HP = 0.8;
/**
 * Hard mode (offered once you've beaten the last planet): every enemy on every planet is this
 * much tougher and hits this much harder, and damage scores this many more points.
 */
export const HARD_MODE = 1.75;

/** How a sortie ended. */
export interface RunResult {
  won: boolean;
  /** Points scored this sortie. */
  score: number;
  /** Where the points came from. */
  tally: { damage: number; clear: number; time: number; protect: number };
  /** Lost by failing a mission (the generator or convoy was destroyed) rather than being shot down. */
  failed?: boolean;
  /** Left early from the pause menu (salvage so far is kept). */
  returned?: boolean;
  sectorsCleared: number;
  totalSectors: number;
  kills: number;
  salvage: number;
  upgrades: string[];
  /** The contract you took, and whether you finished it. */
  contract: { title: string; reward: number; done: boolean } | null;
}
/** Arena size per encounter: tower hunts are big (fly around and find them), swarms are tight. */
/** The Sandworm's arena: its middle circle's radius (the screen is ~135 across), and the arena's. */
const WORM_HOME = 55;
const WORM_ARENA = 112;
/** The battle arena's size (dev panel). */
const ARENA_SIZE = 115;
const ARENA_RADIUS: Record<EncounterKind, number> = { outpost: 180, survive: 110, stronghold: 110, boss: 130, relays: 110, bonus: 110, ...MISSION_RADIUS };
/** Escort runs left to right through a snaking corridor about one screen tall. */
const CORRIDOR = { length: 330, halfWidth: 44 };
const SURVIVE_TIME = 40;
/** Flight training's practice arena. */
const TRAINING_RADIUS = 90;

type EncounterKind = 'outpost' | 'survive' | 'stronghold' | 'boss' | 'relays' | 'bonus' | MissionKind;
/** The bonus round after the boss: how long it lasts, and extra salvage per kill. */
const BONUS_TIME = 45;
const BONUS_SALVAGE_PER_KILL = 5;
/** The bonus round's waves: at most this many alive, a new one every this many seconds. */
const BONUS_MAX = 10;
const BONUS_INTERVAL = 0.64;
/** Healing orbs drop this many times as often in the bonus round. */
export const BONUS_HEAL_DROPS = 2;
/** After a planet's bonus round, the next planet starts with at least this much armor. */
const NEXT_PLANET_ARMOR = 0.75;
/** The jungle garden: one plant per this many square units of arena, at most GARDEN_MAX. */
const GARDEN_AREA = 5000;
/** The +ARMOR gate's reward: maximum armor up this much, then a heal of this much of the new maximum. */
const ARMOR_REWARD = { max: 0.1, heal: 0.3 };
const GARDEN_MAX = 30;
/** Warm-ups get just a few plants (this many, picked at random), however big the arena. */
const GARDEN_WARMUP = [1, 3];
/** Pulsars on every planet but the jungle, placed at the start and never replaced: this many on corridor maps, and elsewhere. */
const START_GROUND = { corridor: 3, open: 5 };
/** Enemies already waiting on desert maps: one per this many square units (a swarmer pick is a pack). */
const DESERT_SLEEPER_AREA = 6000;
/** Missions where you travel the map: patrol groups instead of waves on planets with them on (TUNING.patrols…). Survive and Defend keep waves (they're about enemies coming at you). */
const PATROL_KINDS: EncounterKind[] = ['outpost', 'rescue', 'escort', 'sabotage', 'hold', 'cargo'];
/** The ice planet starts busier than the desert: waiting enemies (picked like the waves, so mostly Snow
 *  Owls), one per this many square units, and at least this many (both before the enemy-count trial). */
const ICE_SLEEPER_AREA = 2000;
const ICE_SLEEPERS_MIN = 18;
/** The warm-ups (picked from these, no repeats). */
const WARMUP_KINDS: EncounterKind[] = ['threats', 'relays', 'sweep', 'rescueLite', 'hive'];
/** Warm-ups with a few drones about (3 at a time; the next 3 once they're shot down). */
const SQUAD_WARMUPS: EncounterKind[] = ['relays', 'sweep', 'rescueLite'];
/** Encounters the rounds before the boss can be. */
/** Missions with Swarm hives in them (every planet gets at least one). */
const HIVE_KINDS: EncounterKind[] = ['relays', 'hive', 'outpost', 'survive'];
const ROUND_KINDS: EncounterKind[] = ['outpost', 'survive', 'rescue', 'defend', 'escort', 'sabotage', 'hold', 'cargo'];
type Phase = 'intro' | 'fight' | 'failed' | 'reward' | 'choosing' | 'gates' | 'transition' | 'victory' | 'travel' | 'over';

/** After the win: from the moment a mission or boss is beaten until the next one starts. */
const SAFE_PHASES = new Set<Phase>(['victory', 'reward', 'choosing', 'gates', 'transition', 'travel']);

/**
 * Mission clocks. `fail`: running out of time fails the mission (it ends the sortie). Without
 * it, the clock is just a par time for the time bonus. Survive and Defend already run on their
 * own timers, so they have none.
 */
const CLOCK: Partial<Record<EncounterKind, { limit: number; fail: boolean }>> = {
  outpost: { limit: 150, fail: true },
  rescue: { limit: 120, fail: true },
  sabotage: { limit: 120, fail: true },
  hold: { limit: 130, fail: true },
  cargo: { limit: 150, fail: true },
  escort: { limit: 80, fail: false },
  boss: { limit: 180, fail: false },
};

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** How long the mission title stays up at the start of a round (enemies arrive 1 s before it goes). */
const INTRO_TIME = 4.1;
/** How long a boss's name stays up (frozen) after the BOSS title, before the fight starts. */
const BOSS_NAME_TIME = 2.4;

const TITLES: Record<EncounterKind, string> = {
  outpost: 'DESTROY THE HIVES',
  survive: 'SURVIVE THE SWARM',
  stronghold: 'FINAL ASSAULT',
  boss: 'BOSS',
  relays: 'KNOCK OUT THE HIVES',
  bonus: 'BONUS ROUND',
  ...MISSION_TITLES,
};

interface Deps {
  /** Whether the player has switched hard mode on (read at the start of each sortie). */
  hardMode?: () => boolean;
  scene: THREE.Scene;
  effects: MissionDeps['effects'];
  ship: Ship;
  enemies: EnemyManager;
  world: World;
  arena: ArenaVisual;
  ui: RunUI;
  hud: Hud;
  /** Clear bullets, enemy shots, missiles and pickups (between arenas). */
  clearField: () => void;
  /** Snap the camera to the ship after a teleport. */
  snapCamera: () => void;
  /** Pause / unpause the game world (upgrade screen). */
  setPaused: (paused: boolean) => void;
  /** Let go of all held buttons (whenever a full-screen menu opens or closes). */
  releaseInput: () => void;
  /** Reset per-run state kept outside the run (special charge, etc.). */
  resetRunState: () => void;
  /** Starting stats for a sortie (defaults plus permanent upgrades from home base). */
  baseStats: () => Stats;
  /** The contract taken from the board (tracked during the sortie). */
  contracts: ContractTracker;
  activeContract: () => Contract | null;
  /** The run is over (won or shot down): bank salvage and show the summary. */
  onFinish: (summary: RunResult) => void;
}

/** Everything needed to fly a mission again exactly as it began (dev panel "Restart mission"). */
export interface MissionSnapshot {
  sector: number;
  kind: EncounterKind;
  seed: number;
  hardMode: boolean;
  stats: Stats;
  levels: [string, number][];
  takenNames: string[];
  armor: number;
  secondWinds: number;
  rerollsLeft: number;
  kills: number;
  salvage: number;
  score: number;
  tally: { damage: number; clear: number; time: number; protect: number };
  usedKinds: EncounterKind[];
  lastRoundKind: EncounterKind | null;
  reward: Reward;
  pair: Species[];
  ground: Species | null;
}

/**
 * One sortie: a chain of arena encounters ending in a boss fight. Clear an encounter, collect
 * its reward (an upgrade choice, repairs or salvage), then fly through one of the gates, each
 * showing the reward waiting at the end of the next encounter.
 */
export class Run {
  stats: Stats = defaultStats();
  sector = 1;
  phase: Phase = 'fight';
  kills = 0;
  /** Requisition: power-up offers you can still reroll this sortie. */
  private rerollsLeft = 0;
  salvage = 0;
  /** How many times each upgrade has been taken this run. */
  readonly levels = new Map<string, number>();
  /** Goes up whenever the power-ups or stats change (the HUD's loadout column redraws then). */
  loadoutVersion = 0;
  private readonly takenNames: string[] = [];

  private kind: EncounterKind = 'outpost';
  /** In a bonus round's fight. */
  get inBonusRound(): boolean {
    return this.kind === 'bonus' && this.phase === 'fight';
  }
  /** Last round's type (so the next one is different). */
  private lastRoundKind: EncounterKind | null = null;
  /** This zone's enemy types (more on later planets). */
  pair: Species[] = [];
  /** This mission's ground unit (Pulsars or Crawlers), placed at the start; null on the jungle. */
  ground: Species | null = null;
  /** The boss, during the final round. */
  boss: Boss | null = null;
  /** Warm-up drones (see SQUAD_WARMUPS). */
  private squad: DroneSquad | null = null;
  /** The current round's mission (rescue, defend, …), if it's one of those. */
  mission: Mission | null = null;
  private radius = ARENA_RADIUS.outpost;
  private center = new THREE.Vector2();
  /** This round's arena shape (a fresh level every round). */
  shape: ArenaShape = blobArena(150, 1);
  /** The sortie's level seed (`?seed=` to replay one); each round adds its sector number. */
  seed = 1;
  private timer = 0;
  private overTimer = 0;
  private failTimer = 0;
  private missionFailed = false;
  private won = false;
  private reward: Reward = 'upgrade';
  private gates: Gate[] = [];
  private readonly tmp = new THREE.Vector3();

  constructor(private readonly d: Deps) {
    // Once a mission or boss is beaten, shots still in the air can't hurt you.
    d.ship.safe = () => SAFE_PHASES.has(this.phase) || (this.arenaMode && this.arenaGod);
  }

  /** The current stage of the sortie, and its planet. */
  get stage(): Stage {
    return SCHEDULE[Math.max(0, Math.min(this.sector, SECTORS) - 1)];
  }
  get planet(): PlanetSpec {
    if (this.arenaMode) return PLANETS.find((p) => p.id === this.arenaPlanet) ?? PLANETS[0];
    return PLANETS[this.stage.planet];
  }
  /** Bosses already fought this sortie (each planet has a different one). */

  get arenaCenter(): THREE.Vector2 {
    return this.center;
  }

  get arenaRadius(): number {
    return this.radius;
  }

  /**
   * Flight training: a small practice arena with one drone that keeps coming back. No clock, no
   * score or salvage to bank, and being shot down just puts you back in the air.
   */
  training = false;
  private respawnTimer = 0;
  private targetTimer = 0;

  startTraining(): void {
    const { ship, enemies, world } = this.d;
    this.training = true;
    this.arenaMode = false;
    this.hardMode = false;
    this.stats = this.d.baseStats();
    this.levels.clear();
    this.loadoutVersion++;
    this.takenNames.length = 0;
    this.sector = 1;
    this.kills = 0;
    this.salvage = 0;
    this.score = 0;
    this.tally = { damage: 0, clear: 0, time: 0, protect: 0 };
    this.missionFailed = false;
    this.won = false;
    this.boss = null;
    this.pair = [];
    this.seed = 1 + Math.floor(Math.random() * 99999);
    this.d.resetRunState();
    this.d.clearField();
    enemies.reset();
    this.d.contracts.begin(null);
    this.endMission();
    this.d.arena.hideGates();
    this.d.arena.hideReward();
    world.setBiome('jungle');
    setEnemyPalette('orange');
    ship.incomingMul = 1;
    ship.secondWinds = 0;
    this.shape = blobArena(TRAINING_RADIUS, this.seed * 10 + 1);
    world.ringCanyon = null;
    world.generate(this.shape, this.seed * 10 + 1);
    this.center.set(this.shape.center.x, this.shape.center.z);
    this.radius = this.shape.radius;
    const shape = this.shape;
    enemies.configure({ x: this.center.x, z: this.center.y, r: this.radius, inside: (x, z, m) => shape.depth(x, z) > m }, 1, null);
    ship.reset(world, this.shape.entry.x, this.shape.entry.z, this.stats);
    this.d.snapCamera();
    this.targetTimer = 1.5;
    this.phase = 'intro';
    this.introTimer = 2.5;
    audio.song('sortie');
    audio.play('sectorStart');
    this.d.hud.show('FLIGHT TRAINING', 2.5, true);
  }

  /** Dev: the battle arena, a practice ground where any enemy can be spawned (see ArenaPanel). */
  arenaMode = false;
  arenaPlanet: Planet = 'jungle';
  /** Health multiplier for arena enemies: the planet's, at its first regular mission. */
  private arenaHp = 1;
  /** Arena: the ship takes no damage. */
  arenaGod = false;
  private arenaBounds: ArenaBounds = { x: 0, z: 0, r: 100 };

  /**
   * Fly the battle arena on `planet` (a training-style sandbox: no waves, no mission, shot down
   * means back in the air). `worm` builds the Sandworm's ring-canyon arena instead. Power-ups
   * are kept when switching planets inside the arena.
   */
  startArena(planet: Planet = this.arenaPlanet, worm = false): void {
    const { ship, enemies, world } = this.d;
    const keep = this.arenaMode && this.training;
    this.training = true;
    this.arenaMode = true;
    this.arenaPlanet = planet;
    this.hardMode = false;
    if (!keep) {
      this.stats = this.d.baseStats();
      this.levels.clear();
      this.takenNames.length = 0;
    }
    this.loadoutVersion++;
    this.sector = 1;
    this.kills = 0;
    this.salvage = 0;
    this.score = 0;
    this.tally = { damage: 0, clear: 0, time: 0, protect: 0 };
    this.missionFailed = false;
    this.won = false;
    this.boss = null;
    this.pair = [];
    this.ground = null;
    this.d.resetRunState();
    this.d.clearField();
    enemies.reset();
    this.d.contracts.begin(null);
    this.endMission();
    this.d.arena.hideGates();
    this.d.arena.hideReward();
    const spec = PLANETS.find((p) => p.id === planet) ?? PLANETS[0];
    world.setBiome(planet);
    setEnemyPalette(spec.palette);
    ship.incomingMul = spec.power;
    ship.secondWinds = 0;
    this.arenaHp = spec.armor;
    this.seed = worm ? 4242 : 1 + Math.floor(Math.random() * 99999);
    world.ringCanyon = worm ? { inner: WORM_HOME, outer: WORM_HOME + 28 } : null;
    this.shape = blobArena(worm ? WORM_ARENA : ARENA_SIZE, this.seed);
    world.generate(this.shape, this.seed);
    this.center.set(this.shape.center.x, this.shape.center.z);
    this.radius = this.shape.radius;
    const shape = this.shape;
    this.arenaBounds = { x: this.center.x, z: this.center.y, r: this.radius, inside: (x: number, z: number, m: number) => shape.depth(x, z) > m };
    enemies.configure(this.arenaBounds, this.arenaHp, null);
    ship.reset(world, this.shape.entry.x, this.shape.entry.z, this.stats);
    this.d.snapCamera();
    this.phase = 'intro';
    this.introTimer = 1.2;
    audio.song('sortie');
    this.d.hud.show(`BATTLE ARENA\n${spec.name}`, 1.2, true);
  }

  /**
   * Arena: spawn `count` of an enemy (a Species, 'hive', or 'boss:<id>'). Enemies appear about
   * 35 units up the screen from the ship; bosses in the arena's middle, as in their real fight.
   */
  arenaSpawn(what: string, count = 1): void {
    if (!this.arenaMode || !this.training) return;
    const { enemies, ship } = this.d;
    if (what.startsWith('boss:')) {
      const id = what.slice(5) as BossId;
      const worm = id === 'worm';
      // The Sandworm needs its own arena (and nothing else does).
      if (worm !== !!this.d.world.ringCanyon) this.startArena(this.arenaPlanet, worm);
      const planet = PLANETS.findIndex((p) => p.id === this.arenaPlanet);
      const spec = PLANETS[Math.max(0, planet)];
      // As tough as the real fight: the boss stage's level on this planet.
      enemies.configure(this.arenaBounds, (1 + 0.15 * spec.missions) * spec.armor, null);
      this.boss = enemies.spawnBoss(id, this.center.x, this.center.y);
      if (this.boss instanceof Sandworm) this.boss.home = { x: this.center.x, z: this.center.y, r: WORM_HOME - 6 };
      enemies.configure(this.arenaBounds, this.arenaHp, null);
      this.d.hud.show(BOSS_NAMES[id], 1.2);
      return;
    }
    const p = ship.root.position;
    for (let i = 0; i < count; i++) {
      // Spread a few out side by side.
      let x = p.x + (i - (count - 1) / 2) * 7;
      let z = p.z - 35;
      if (this.shape.depth(x, z) < 10) {
        x = this.center.x + (i - (count - 1) / 2) * 7;
        z = this.center.y;
      }
      if (what === 'hive') {
        enemies.spawnTurrets(x, z, 1, 0, 2);
        continue;
      }
      const species = what as Species;
      if (NATIVE_ROOTED.includes(species) || species === 'crawler') ({ x, z } = enemies.openGround(x, z, 3, 30));
      enemies.add(createEnemy(species, this.arenaHp), x, z);
    }
  }

  /** Arena: remove every enemy (and the shots in the air). */
  arenaClear(): void {
    if (!this.arenaMode) return;
    this.d.enemies.reset();
    this.d.clearField();
    this.boss = null;
  }

  /** Leave training (back to the station): clear the arena; nothing is banked. */
  exitTraining(): void {
    this.arenaMode = false;
    this.d.enemies.reset();
    this.d.clearField();
    this.d.releaseInput();
    this.training = false;
    this.phase = 'over';
    this.overTimer = -10;
  }

  private updateTraining(dt: number): void {
    const { ship, enemies, world, hud } = this.d;
    if (this.phase === 'intro') {
      this.introTimer -= dt;
      if (this.introTimer <= 0) this.phase = 'fight';
      return;
    }
    if (this.phase === 'over') {
      // Shot down: back in the air in a moment, at full armor.
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        ship.reset(world, this.center.x, this.center.y + 20, this.stats);
        this.phase = 'fight';
        hud.show('BACK IN THE AIR', 1.4);
      }
      return;
    }
    this.confineShip();
    if (this.arenaMode) {
      // No practice drone: the arena panel spawns what you ask for.
      if (this.boss && this.boss.alive) hud.setBoss(this.boss.name, this.boss.healthFraction);
      else hud.setBoss(null);
      return;
    }
    // The practice drone: a new one shortly after the last goes down.
    if (!enemies.enemies.some((e) => e.alive)) {
      this.targetTimer -= dt;
      if (this.targetTimer <= 0) {
        const p = ship.root.position;
        const a = Math.random() * Math.PI * 2;
        const r = 30;
        let x = p.x + Math.cos(a) * r;
        let z = p.z - Math.abs(Math.sin(a)) * r; // ahead (up the screen) of the ship
        if (this.shape.depth(x, z) < 15) {
          x = this.center.x;
          z = this.center.y;
        }
        enemies.spawnDrone(x, z);
        this.targetTimer = 2;
      }
    }
  }

  /** Start a brand new sortie from the landing zone. */
  start(): void {
    const { ship, enemies, world } = this.d;
    this.training = false;
    this.arenaMode = false;
    this.hardMode = this.d.hardMode?.() ?? false;
    this.stats = this.d.baseStats();
    this.levels.clear();
    this.loadoutVersion++;
    this.takenNames.length = 0;
    this.sector = 1;
    this.lastRoundKind = null;
    this.usedKinds.clear();
    this.kills = 0;
    this.salvage = 0;
    this.score = 0;
    this.tally = { damage: 0, clear: 0, time: 0, protect: 0 };
    this.missionFailed = false;
    this.won = false;
    this.reward = 'upgrade';
    const fixed = Number(new URLSearchParams(location.search).get('seed'));
    this.seed = Number.isFinite(fixed) && fixed > 0 ? Math.floor(fixed) : 1 + Math.floor(Math.random() * 99999);
    this.d.resetRunState();
    this.d.clearField();
    enemies.reset();
    this.d.contracts.begin(this.d.activeContract());
    this.endMission();
    this.d.arena.hideGates();
    this.d.arena.hideReward();
    // `?boss=flyer|tank|titan` (or `?boss`) skips straight to a boss fight, for testing.
    // `?planet=desert|ice` starts on that planet; `?boss` skips to its boss fight (for testing).
    const params = new URLSearchParams(location.search);
    const planet = PLANETS.findIndex((p) => p.id === params.get('planet'));
    if (planet > 0) this.sector = SCHEDULE.findIndex((st) => st.planet === planet) + 1;
    if (params.has('boss')) this.sector = SCHEDULE.findIndex((st) => st.kind === 'boss' && st.planet === Math.max(0, planet)) + 1;
    this.kind = this.pickKind();
    this.buildArena();
    ship.reset(world, this.shape.entry.x, this.shape.entry.z, this.stats);
    ship.secondWinds = this.stats.secondWinds;
    this.rerollsLeft = this.stats.rerolls;
    PLAYER_BONUS.firstStrike = this.stats.firstStrike;
    this.d.snapCamera();
    this.enter();
  }

  /** Generate this round's level: an organic arena shaped for the mission, fresh terrain. */
  private buildArena(): void {
    // `?city` (testing): the cyberpunk city prototype in place of every planet.
    this.d.world.setBiome(new URLSearchParams(location.search).has('city') ? 'city' : this.planet.id);
    // The Sandworm's arena is always the same: a round middle of solid ground for it to tunnel
    // in (a bit narrower than the screen), a ring canyon around that, then a band of ground
    // before the mountains.
    const worm = this.kind === 'boss' && this.bossId() === 'worm';
    const seed = worm ? 4242 : this.seed * 10 + this.sector;
    this.d.world.ringCanyon = worm ? { inner: WORM_HOME, outer: WORM_HOME + 28 } : null;
    this.shape =
      CORRIDOR_MISSIONS.includes(this.kind as MissionKind)
        ? corridorArena(CORRIDOR.length, CORRIDOR.halfWidth, seed)
        : blobArena(worm ? WORM_ARENA : ARENA_RADIUS[this.kind] * 0.92, seed);
    this.d.world.generate(this.shape, seed);
    this.center.set(this.shape.center.x, this.shape.center.z);
    this.radius = this.shape.radius;
  }

  /**
   * Where the camera should look. In the corridor it leans toward the corridor's middle, so
   * both edges (and the fade beyond them) stay in view.
   */
  cameraTarget(ship: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    out.copy(ship);
    const cz = this.shape.centreZ?.(ship.x);
    if (cz !== undefined) out.z = ship.z * 0.75 + cz * 0.25;
    return out;
  }

  /** Keep the ship inside the arena's (organic) edge: a soft wall. */
  private confineShip(): void {
    const { ship } = this.d;
    const p = ship.root.position;
    const margin = 3;
    const d = this.shape.depth(p.x, p.z);
    if (d >= margin) return;
    const e = 1;
    let gx = this.shape.depth(p.x + e, p.z) - this.shape.depth(p.x - e, p.z);
    let gz = this.shape.depth(p.x, p.z + e) - this.shape.depth(p.x, p.z - e);
    const g = Math.hypot(gx, gz) || 1;
    gx /= g;
    gz /= g;
    p.x += gx * (margin - d);
    p.z += gz * (margin - d);
    const into = ship.velocity.x * gx + ship.velocity.y * gz; // < 0 = heading out
    if (into < 0) {
      ship.velocity.x -= gx * into;
      ship.velocity.y -= gz * into;
    }
  }

  /**
   * Begin this round in the freshly built arena: the mission's title shows big for a few
   * seconds, and the enemies (and the mission itself) only arrive a second before it fades,
   * so nothing attacks while the text is up.
   */
  private enter(): void {
    const boss = this.kind === 'boss';
    // Everything for the round is set up now, while the big title covers the screen (so any
    // loading hitch is hidden), and the game stays frozen until the title goes away.
    this.beginFight();
    this.takeSnapshot();
    this.phase = 'intro';
    // A boss also gets its name shown before the fight starts (the game holds still for it).
    this.introTimer = INTRO_TIME + (boss ? BOSS_NAME_TIME : 0);
    this.bossNameShown = !boss;
    audio.song(boss ? 'boss' : 'sortie');
    audio.play(boss ? 'bossAppear' : 'sectorStart');
    // Just the mission (which sector doesn't matter); arriving on a new planet, its name too.
    const title = this.stage.first && this.stage.planet > 0 ? `${this.planet.name}\n${TITLES[this.kind]}` : TITLES[this.kind];
    this.d.hud.show(title, INTRO_TIME, true);
  }

  /** True while the mission title is up: the game holds still. */
  get frozen(): boolean {
    return this.phase === 'intro';
  }

  private introTimer = 0;
  private bossNameShown = true;
  /** Points this sortie, and seconds spent on the current mission. */
  score = 0;
  private elapsed = 0;
  /** Hard mode for this sortie (see HARD_MODE). */
  hardMode = false;
  private get hard(): number {
    return this.hardMode ? HARD_MODE : 1;
  }

  /** Damage dealt to enemies scores points (only while a mission is on). */
  addDamage(amount: number): void {
    if (this.phase !== 'fight') return;
    const pts = amount * TUNING.score.perDamage * this.hard;
    this.score += pts;
    this.missionDamage += pts;
    this.tally.damage += pts;
  }

  /** Damage points this mission, and the sortie's points by kind (for the end-of-sortie breakdown). */
  private missionDamage = 0;
  tally = { damage: 0, clear: 0, time: 0, protect: 0 };

  /** Seconds left on this mission's clock (null if it has none). */
  private timeLeft(): number | null {
    const c = CLOCK[this.kind];
    return c ? Math.max(0, c.limit - this.elapsed) : null;
  }

  /** The enemies, objective and contract for this round arrive. */
  private beginFight(): void {
    const { enemies, hud } = this.d;
    const cx = this.center.x;
    const cz = this.center.y;
    const R = this.radius;
    const s = this.sector;
    const shape = this.shape;
    const bounds = { x: cx, z: cz, r: R, inside: (x: number, z: number, m: number) => shape.depth(x, z) > m };
    // Difficulty: warm-ups are easy; regular missions get 15% tougher each, the boss toughest.
    const warmup = WARMUP_KINDS.includes(this.kind);
    const level = this.stage.level; // 1 = the planet's first regular mission
    const power = this.planet.power * this.hard;
    const armor = this.planet.armor * this.hard;
    const hpMul = warmup ? WARMUP_HP * this.hard : (1 + 0.15 * (level - 1)) * armor;
    // This planet's enemy colours, and how hard they hit.
    setEnemyPalette(this.planet.palette);
    this.d.ship.incomingMul = warmup ? this.hard : power;
    const replay = this.replay;
    this.replay = null;
    const picked = (this.pair = replay ? replay.pair : this.kind === 'boss' || warmup ? [] : this.pickPair(this.planet.types));
    // One ground unit per mission (a forced ?enemies= list can name it), placed at the start.
    const groundPool = this.planet.ground ?? [];
    const groundForced = picked.find((t) => groundPool.includes(t));
    this.ground = replay
      ? replay.ground
      : groundPool.length && this.kind !== 'boss' && this.kind !== 'bonus'
        ? (groundForced ?? groundPool[Math.floor(Math.random() * groundPool.length)])
        : null;
    const types = picked.filter((t) => !groundPool.includes(t));
    // Objective towers are kept well away from where you arrive (about 3/4 of the screen).
    const away = { x: this.d.ship.root.position.x, z: this.d.ship.root.position.z, r: 75 };
    // This planet's waves: `spawn` × as many at once, arriving `spawn` × as often.
    const more = this.planet.spawn;
    // Some planets weight their waves: the jungle's are mostly flyers (its garden is where the
    // plants are); the ice planet's are thick with Snow Owls.
    const weights = this.planet.waveWeights ?? {};
    const waveTypes: Species[] = types.flatMap((t) => Array<Species>(weights[t] ?? 1).fill(t));
    const pcfg = patrolSettings(this.planet.id);
    const patrol = pcfg.enabled && PATROL_KINDS.includes(this.kind);
    // Hybrid: the special kinds patrol; drones and swarmers keep coming in waves as before.
    const hybrid = patrol && pcfg.hybrid;
    const waveOnly = hybrid ? waveTypes.filter((t) => CONSTANT_SPECIES.includes(t)) : waveTypes;
    const patrolTypes = hybrid ? waveTypes.filter((t) => !CONSTANT_SPECIES.includes(t)) : waveTypes;
    const waves = (max: number, interval: number) =>
      patrol && !hybrid ? null : { types: waveOnly, max: Math.round(max * more * (hybrid ? pcfg.waveScale : 1)), interval: interval / more };
    this.boss = null;
    if (this.kind === 'relays') {
      // Warm-up: a few small hives, nothing else.
      enemies.configure(bounds, hpMul, null);
      enemies.spawnTurrets(cx, cz, 3, 22, 62, away);
    } else if (this.kind === 'bonus') {
      // Drones and swarmers, fast and plenty, for as long as the clock runs.
      enemies.configure(bounds, armor, { types: ['drone', 'swarmer'], max: BONUS_MAX, interval: BONUS_INTERVAL });
      this.timer = BONUS_TIME;
      this.bonusKills = 0;
    } else if (this.kind === 'boss') {
      // No waves: the boss calls in its own helpers.
      enemies.configure(bounds, hpMul, null);
      this.boss = enemies.spawnBoss(this.pickBoss(), cx, cz);
      // The Sandworm stays in its arena's middle circle.
      if (this.boss instanceof Sandworm) this.boss.home = { x: cx, z: cz, r: WORM_HOME - 6 };
    } else if (this.kind in MISSION_TITLES) {
      // Missions: their own objective, with lighter waves of the zone's pair.
      // (Warm-up missions have no reinforcements.)
      enemies.configure(bounds, hpMul, warmup ? null : waves(2 + Math.floor(level / 2), 4.5));
      const { scene, world, enemies: em, hud: h, ship, effects } = this.d;
      this.mission = createMission(this.kind as MissionKind, { scene, effects, world, enemies: em, hud: h, ship });
      this.mission.begin(cx, cz, R, hpMul);
    } else if (this.kind === 'outpost') {
      enemies.configure(bounds, hpMul, waves(2 + Math.floor(level / 2), Math.max(3.5, 7 - level * 0.4)));
      // Spread across the big arena: you have to hunt them down (the radar points the way).
      enemies.spawnTurrets(cx, cz, Math.min(4 + level, 9), 30, R - 25, away);
    } else if (this.kind === 'survive') {
      enemies.configure(bounds, hpMul, waves(3 + Math.floor(level / 2), 2.4));
      enemies.spawnTurrets(cx, cz, 3, 14, 36);
      this.timer = SURVIVE_TIME;
    } else {
      enemies.configure(bounds, hpMul, waves(4, 4));
      enemies.spawnTurrets(cx, cz, 6, 8, 20);
      enemies.spawnTurrets(cx, cz, 8, 32, 50);
    }
    // No garden in the very first mission of a sortie: it has to be easy.
    if (this.planet.id === 'jungle' && this.kind !== 'boss' && this.kind !== 'bonus' && !this.stage.first) this.plantGarden(warmup);
    if (this.ground) this.placeGround(this.ground);
    if (patrol) this.spawnPatrols(patrolTypes, level);
    else if (this.planet.id === 'desert' && this.kind !== 'boss' && this.kind !== 'bonus') this.populateDesert(types);
    if (!patrol && this.planet.id === 'ice' && this.kind !== 'boss' && this.kind !== 'bonus' && waveTypes.length) {
      // Enemies already waiting all over the map (weighted like the waves, so mostly Snow Owls).
      const p = this.d.ship.root.position;
      const n = Math.max(ICE_SLEEPERS_MIN, Math.round(this.flyableArea() / ICE_SLEEPER_AREA));
      enemies.spawnSleepers(n, waveTypes, { x: p.x, z: p.z });
    }
    // A few drones about in some warm-ups: 3 at a time, the next 3 once those are down.
    this.squad = SQUAD_WARMUPS.includes(this.kind) ? new DroneSquad(enemies, this.d.ship, cx, cz, R, [3], true) : null;
    this.squad?.update(0);
    this.d.contracts.enterSector(s, cx, cz, R);
    this.phase = 'fight';
    this.elapsed = 0;
    this.missionDamage = 0;
    void hud;
  }

  /**
   * This zone's enemy types (drones, swarmers and the planet's native, plus 1 of the planet's own on the jungle and desert, 2 on the ice planet) (hives don't count: they're the objective).
   * For testing, `?enemies=swarmer,sniper` in the URL forces a pair (or a single type).
   */
  private pickPair(count: number): Species[] {
    const forced = new URLSearchParams(location.search).get('enemies');
    if (forced) {
      const list = forced.split(',').filter((x): x is Species => ZONE_SPECIES.includes(x as Species) || NATIVE_SPECIES.includes(x as Species));
      if (list.length > 0) return list;
    }
    // The constants (drones, swarmers and the planet's native creature), then `count` of the
    // planet's own enemies at random.
    const pool = [...this.planet.pool];
    const out: Species[] = [...CONSTANT_SPECIES, this.planet.native, ...(this.planet.moreNatives ?? [])];
    for (let i = 0; i < count && pool.length; i++) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
  }

  /** A random round type, never the same as the previous round's. */
  /** Mission types already flown this sortie: no repeats within a run. */
  private usedKinds = new Set<EncounterKind>();

  private randomRoundKind(): EncounterKind {
    const pool = this.stage.kind === 'warmup' ? WARMUP_KINDS : ROUND_KINDS;
    let options = pool.filter((k) => !this.usedKinds.has(k));
    // Every planet has hives somewhere: if none have come up by its last regular mission, it's one.
    const last = this.stage.kind === 'mission' && this.stage.level === this.planet.missions;
    if (last && !HIVE_KINDS.some((k) => this.usedKinds.has(k))) {
      const hives = options.filter((k) => HIVE_KINDS.includes(k));
      if (hives.length) options = hives;
    }
    if (!options.length) options = pool.filter((k) => k !== this.lastRoundKind); // (more missions than types)
    const kind = options[Math.floor(Math.random() * options.length)];
    this.lastRoundKind = kind;
    this.usedKinds.add(kind);
    return kind;
  }

  /** Which boss: `?boss=flyer|tank|titan|worm` for testing, otherwise the planet's own. */
  private pickBoss(): BossId {
    return this.bossId();
  }

  private bossId(): BossId {
    const forced = new URLSearchParams(location.search).get('boss') as BossId | null;
    if (forced && forced in BOSS_NAMES) return forced;
    return this.planet.boss;
  }

  /** Every sortie opens with Eliminate the Threats. */
  private firstKind(): EncounterKind {
    this.usedKinds.add('threats');
    this.lastRoundKind = 'threats';
    return 'threats';
  }

  /** What the next encounter will be (sets the arena size too). */
  private pickKind(): EncounterKind {
    const s = this.sector;
    const forced = new URLSearchParams(location.search).get('mission') as EncounterKind | null;
    const st = this.stage;
    if (st.first) this.usedKinds.clear(); // a new planet: any mission can come up again
    const kind: EncounterKind =
      st.kind === 'boss'
        ? 'boss'
        : st.kind === 'bonus'
          ? 'bonus'
          : forced && (ROUND_KINDS.includes(forced) || WARMUP_KINDS.includes(forced))
            ? forced
            : s === 1
              ? this.firstKind()
              : this.randomRoundKind();
    this.radius = ARENA_RADIUS[kind];
    return kind;
  }

  /** Called when the player destroys an enemy. */
  onKill(_kind: Enemy['kind'], enemy: Enemy): void {
    this.kills++;
    if (this.kind === 'bonus' && this.phase === 'fight') this.bonusKills++;
    this.d.contracts.onKill(enemy);
    this.salvage += Math.round(enemy.salvage * this.stats.salvageMul);
  }

  /** Called when the ship is destroyed: the run is over. */
  onDeath(): void {
    if (this.phase === 'over') return;
    if (this.training) {
      this.phase = 'over';
      this.respawnTimer = 2;
      return;
    }
    if (this.phase === 'victory') {
      // Shot down just after beating the boss: still a win.
      this.phase = 'over';
      this.overTimer = 2.5;
      return;
    }
    if (this.kind === 'bonus' && this.phase === 'fight') {
      // Shot down in the bonus round: no bonus points or salvage, but the sortie goes on
      // (you start the next planet with 75% armor).
      this.endBonus(true);
      return;
    }
    this.phase = 'over';
    this.won = false;
    this.overTimer = 2.5;
  }

  update(dt: number): void {
    if (this.training) {
      this.d.hud.setBoss(null);
      this.updateTraining(dt);
      return;
    }
    const { ship, enemies, arena } = this.d;
    if (this.phase !== 'over' && this.phase !== 'transition') this.confineShip();
    if (this.phase !== 'transition' && this.phase !== 'intro') this.d.contracts.update(dt, ship);
    // Health bar across the top: the boss, or what a mission has you protecting.
    const guard = this.phase === 'fight' ? this.mission?.healthBar() : null;
    if (this.boss && this.boss.alive && this.phase === 'fight') this.d.hud.setBoss(this.boss.name, this.boss.healthFraction);
    else if (guard) this.d.hud.setBoss(guard.name, guard.fraction);
    else this.d.hud.setBoss(null);

    switch (this.phase) {
      case 'intro':
        this.introTimer -= dt;
        // The mission title's done: now the boss's name, still frozen.
        if (!this.bossNameShown && this.introTimer <= BOSS_NAME_TIME) {
          this.bossNameShown = true;
          if (this.boss) this.d.hud.show(this.boss.name, BOSS_NAME_TIME - 0.6, true); // gone (faded out) just before the fight starts
        }
        if (this.introTimer <= 0) this.phase = 'fight';
        break;
      case 'victory':
        this.overTimer -= dt;
        if (this.overTimer <= 0) this.startBonus();
        break;
      case 'travel':
        this.overTimer -= dt;
        if (this.overTimer <= 0) this.startNextPlanet();
        break;
      case 'fight': {
        this.elapsed += dt;
        if (this.kind === 'bonus') {
          this.timer -= dt;
          if (this.timer <= 0) this.endBonus();
          break;
        }
        const c = CLOCK[this.kind];
        if (c?.fail && this.elapsed >= c.limit) {
          this.failEncounter('OUT OF TIME · MISSION FAILED');
          break;
        }
        this.squad?.update(dt);
        if (this.mission) {
          this.mission.update(dt);
          if (this.mission.failed) {
            this.failEncounter();
            break;
          }
        }
        const done = this.boss
          ? !this.boss.alive
          : this.mission
            ? this.mission.done
            : this.kind === 'survive'
            ? (this.timer -= dt) <= 0
            : enemies.turretsLeft === 0;
        if (done && !this.d.contracts.blocking) this.clearEncounter();
        break;
      }
      case 'failed':
        this.failTimer -= dt;
        // Failing a mission ends the sortie, just like being shot down.
        if (this.failTimer <= 0) {
          this.phase = 'over';
          this.won = false;
          this.missionFailed = true;
          this.overTimer = -10;
          this.finish();
        }
        break;
      case 'reward': {
        const p = ship.root.position;
        const r = arena.rewardPosition;
        if (ship.alive && Math.hypot(p.x - r.x, p.z - r.z) < 5) this.collectReward();
        break;
      }
      case 'gates': {
        const p = ship.root.position;
        const gate = this.gates.find((g) => Math.hypot(p.x - g.x, p.z - g.z) < 6);
        if (gate && ship.alive) this.takeGate(gate);
        break;
      }
      case 'over':
        this.overTimer -= dt;
        if (this.overTimer <= 0 && this.overTimer > -1) {
          this.overTimer = -10; // only once
          this.finish();
        }
        break;
    }
  }

  /** Bonus points for finishing a mission: clear, time left, and health of what you protected. */
  private awardBonus(): void {
    const S = TUNING.score;
    const clear = this.boss ? S.bossClear : S.clear;
    const lines: [string, number][] = [
      ['DAMAGE DEALT', this.missionDamage],
      [this.boss ? 'BOSS DEFEATED' : 'MISSION COMPLETE', clear],
    ];
    this.tally.clear += clear;
    const left = this.timeLeft();
    if (left !== null && left > 0) {
      lines.push([`TIME BONUS · ${clock(left)}`, left * S.perSecond]);
      this.tally.time += left * S.perSecond;
    }
    const guard = this.mission?.healthBar();
    if (guard && guard.fraction > 0) {
      lines.push([`${guard.name} ${Math.round(guard.fraction * 100)}%`, guard.fraction * S.protect]);
      this.tally.protect += guard.fraction * S.protect;
    }
    // Damage was already counted as it happened; add the bonuses now.
    let mission = 0;
    for (const [label, pts] of lines) {
      mission += pts;
      if (label !== 'DAMAGE DEALT') this.score += pts;
    }
    this.d.hud.showScore(lines, [
      ['THIS MISSION', mission],
      ['TOTAL SCORE', this.score],
    ]);
  }

  /**
   * The jungle's garden: infected plants planted all across the arena, about one per
   * GARDEN_AREA square units (just 1–3 in warm-ups), for you to weave between. Thornblooms mostly,
   * with Sporecaps mixed in.
   */
  private plantGarden(warmup: boolean): void {
    const area = this.flyableArea();
    const [lo, hi] = GARDEN_WARMUP;
    const count = warmup ? lo + Math.floor(Math.random() * (hi - lo + 1)) : Math.round(Math.min(GARDEN_MAX, area / GARDEN_AREA));
    const extra = this.pair.filter((t) => t === 'sporecap' || t === 'pulsar');
    const species: Species[] = ['thornbloom', 'thornbloom', ...(extra.length ? extra : ['sporecap' as Species])];
    const p = this.d.ship.root.position;
    // Keep the middle clear when there's a generator to defend.
    const keepClear = this.kind === 'defend' ? [{ x: this.center.x, z: this.center.y, r: 24 }] : [];
    this.d.enemies.spawnGarden(count, species, { x: p.x, z: p.z }, keepClear);
  }

  /** How much flyable ground the arena has, in square units (sampled on a grid). */
  private flyableArea(): number {
    const sh = this.shape;
    const R = this.radius + 40;
    const step = 10;
    let cells = 0;
    for (let x = this.center.x - R; x <= this.center.x + R; x += step) {
      for (let z = this.center.y - R; z <= this.center.y + R; z += step) if (sh.depth(x, z) > 8) cells++;
    }
    return cells * step * step;
  }

  /**
   * The tower rule for every planet but the jungle: a few Pulsars placed at the start, never
   * replaced (they never come in waves).
   */
  /** This mission's ground units (Pulsars or tethered Crawlers): a few at the start, never replaced. */
  private placeGround(species: Species): void {
    const p = this.d.ship.root.position;
    const corridor = CORRIDOR_MISSIONS.includes(this.kind as MissionKind);
    const keepClear = this.kind === 'defend' ? [{ x: this.center.x, z: this.center.y, r: 24 }] : [];
    const count = corridor ? START_GROUND.corridor : START_GROUND.open;
    this.d.enemies.spawnGround(count, species, { x: p.x, z: p.z }, keepClear, patrolSettings(this.planet.id).crawlerTether);
  }

  /** The desert's map at the start: some of this mission's enemies already waiting around the arena (asleep until you come near). */
  /** Patrol groups across the map, in proportion to its size (more in later missions). */
  private spawnPatrols(types: Species[], level: number): void {
    const p = this.d.ship.root.position;
    const cfg = patrolSettings(this.planet.id);
    const ramp = 1 + cfg.perMission * (level - 1);
    const corridor = CORRIDOR_MISSIONS.includes(this.kind as MissionKind);
    const zone = corridor && cfg.corridorZoneArea > 0 ? cfg.corridorZoneArea : cfg.zoneArea;
    const n = Math.max(cfg.minGroups, Math.round((this.flyableArea() / Math.max(500, zone)) * ramp));
    if (types.length) this.d.enemies.spawnPatrols(n, types, { x: p.x, z: p.z }, cfg, corridor);
  }

  private populateDesert(types: Species[]): void {
    const p = this.d.ship.root.position;
    const sleepers = Math.max(2, Math.round(this.flyableArea() / DESERT_SLEEPER_AREA));
    if (types.length) this.d.enemies.spawnSleepers(sleepers, types, { x: p.x, z: p.z });
  }

  /** Field Repairs (from Rook): patch up some armor after every cleared mission. */
  private fieldRepair(): void {
    const { ship, hud } = this.d;
    if (this.stats.fieldRepair <= 0 || !ship.alive || ship.armor >= this.stats.maxArmor) return;
    ship.heal(this.stats.maxArmor * this.stats.fieldRepair);
    hud.flashHeal();
  }

  private clearEncounter(): void {
    const { enemies, hud } = this.d;
    if (this.mission) this.salvage += Math.round(this.mission.bonusSalvage * this.stats.salvageMul);
    this.squad = null; // no more drones once it's won
    this.awardBonus();
    enemies.stopDrones();
    enemies.destroyAll();
    if (this.stage.kind === 'boss') {
      hud.show(this.boss ? `${this.boss.name} DESTROYED` : 'STRONGHOLD DESTROYED', 3);
      audio.play('victory');
      // Beating the last planet's boss wins the sortie (there's still its bonus round).
      if (this.stage.planet === PLANETS.length - 1) this.won = true;
      // A moment to enjoy it, then the bonus round.
      this.phase = 'victory';
      this.overTimer = 4;
      return;
    }
    hud.show('SECTOR CLEARED', 2.2);
    audio.play('sectorClear');
    this.fieldRepair();
    // The reward floats in the middle of the arena at flying height. In the left-to-right
    // corridor it goes three-quarters of the way along instead, on the way to the gates.
    const y = this.d.ship.root.position.y;
    const path = this.shape.path;
    if (path && path.length > 1) {
      const p = path[Math.round((path.length - 1) * 0.72)];
      this.d.arena.showReward(this.reward, this.tmp.set(p.x, y, p.z));
    } else if (this.kind === 'defend') {
      // The generator stands in the middle: put the reward halfway up toward the exit gates.
      const [g1, g2] = this.shape.exits;
      const mx = (g1.x + g2.x) / 2;
      const mz = (g1.z + g2.z) / 2;
      this.d.arena.showReward(this.reward, this.tmp.set(this.center.x + (mx - this.center.x) * 0.5, y, this.center.y + (mz - this.center.y) * 0.5));
    } else {
      this.d.arena.showReward(this.reward, this.tmp.set(this.center.x, y, this.center.y));
    }
    this.phase = 'reward';
  }

  /**
   * A mission was failed (generator or convoy destroyed): it blows up, a red banner holds for
   * a few seconds, and then the sortie ends, just like being shot down.
   */
  private failEncounter(text?: string): void {
    const { enemies, hud } = this.d;
    enemies.stopDrones();
    enemies.destroyAll();
    if (!text) this.mission?.onFail();
    hud.show(text ?? this.mission?.failText ?? 'OBJECTIVE FAILED', 3.4);
    audio.play('fail');
    hud.flashDamage();
    this.phase = 'failed';
    this.failTimer = 3.6;
  }

  private endMission(): void {
    this.mission?.cleanup();
    this.mission = null;
  }

  /** Take a power-up (or weapon): record it, apply it, announce it. */
  /** The run as it was when the current mission began (dev panel "Restart mission"). */
  missionSnapshot: MissionSnapshot | null = null;
  /** Set by restartMission: the next beginFight reuses these enemy types instead of rolling. */
  private replay: { pair: Species[]; ground: Species | null } | null = null;

  private takeSnapshot(): void {
    if (this.training) return;
    const { ship } = this.d;
    this.missionSnapshot = {
      sector: this.sector,
      kind: this.kind,
      seed: this.seed,
      hardMode: this.hardMode,
      stats: structuredClone(this.stats),
      levels: [...this.levels],
      takenNames: [...this.takenNames],
      armor: ship.armor,
      secondWinds: ship.secondWinds,
      rerollsLeft: this.rerollsLeft,
      kills: this.kills,
      salvage: this.salvage,
      score: this.score,
      tally: { ...this.tally },
      usedKinds: [...this.usedKinds],
      lastRoundKind: this.lastRoundKind,
      reward: this.reward,
      pair: [...this.pair],
      ground: this.ground,
    };
  }

  /** Dev power-ups taken mid-mission are kept by "Restart mission" too. */
  private keepDevLoadout(): void {
    const snap = this.missionSnapshot;
    if (!snap) return;
    // Extra max armor (Reinforced Hull and the like) comes with that much armor, as when taken.
    snap.armor = Math.min(this.stats.maxArmor, snap.armor + Math.max(0, this.stats.maxArmor - snap.stats.maxArmor));
    snap.stats = structuredClone(this.stats);
    snap.levels = [...this.levels];
    snap.takenNames = [...this.takenNames];
  }

  /**
   * Dev panel: fly a mission again from its start, with the power-ups, armor and score you had
   * then (also after being shot down). The same mission type, level layout and enemy types.
   */
  restartMission(snap = this.missionSnapshot): boolean {
    if (!snap || this.training) return false;
    this.phase = 'transition';
    this.d.ui.closeOverlays();
    this.d.releaseInput();
    this.d.ui.fade(() => {
      const { arena, enemies, ship, world } = this.d;
      arena.hideGates();
      arena.hideReward();
      this.endMission();
      this.d.contracts.leaveSector();
      this.d.clearField();
      enemies.reset();
      this.d.resetRunState();
      this.boss = null;
      this.sector = snap.sector;
      this.kind = snap.kind;
      this.seed = snap.seed;
      this.hardMode = snap.hardMode;
      this.stats = structuredClone(snap.stats);
      this.levels.clear();
      for (const [k, v] of snap.levels) this.levels.set(k, v);
      this.takenNames.length = 0;
      this.takenNames.push(...snap.takenNames);
      this.loadoutVersion++;
      this.rerollsLeft = snap.rerollsLeft;
      this.kills = snap.kills;
      this.salvage = snap.salvage;
      this.score = snap.score;
      this.tally = { ...snap.tally };
      this.usedKinds = new Set(snap.usedKinds);
      this.lastRoundKind = snap.lastRoundKind;
      this.reward = snap.reward;
      this.missionFailed = false;
      this.won = false;
      this.returned = false;
      this.bonusDied = false;
      this.bonusKills = 0;
      this.replay = { pair: [...snap.pair], ground: snap.ground };
      this.buildArena();
      ship.reset(world, this.shape.entry.x, this.shape.entry.z, this.stats);
      ship.armor = Math.min(snap.armor, this.stats.maxArmor);
      ship.secondWinds = snap.secondWinds;
      PLAYER_BONUS.firstStrike = this.stats.firstStrike;
      ship.invulnerable = Math.max(ship.invulnerable, 1.5);
      this.d.snapCamera();
      this.enter();
    });
    return true;
  }

  private applyUpgrade(u: Upgrade, isWeapon: boolean): void {
    const { ship, hud } = this.d;
    if (u.swap) u.swap.move(this.levels);
    else this.levels.set(u.id, (this.levels.get(u.id) ?? 0) + 1);
    this.takenNames.push(isWeapon ? `⚔ ${u.name}` : u.name);
    u.apply(this.stats);
    this.loadoutVersion++;
    u.onTake?.({ heal: (n) => ship.heal(n) });
    // Keep current values sensible after stat changes.
    ship.armor = Math.min(ship.armor, this.stats.maxArmor);
    hud.show(u.name.toUpperCase(), 1.6);
    audio.play('powerUp');
  }

  /**
   * Dev panel: power-ups without earning them. 'choose' and 'weapon' open the usual picker (the
   * game pauses while it's open); 'random' gives `count` random power-ups straight away.
   */
  devPowerUps(kind: 'choose' | 'weapon' | 'random', count = 3): void {
    if (this.phase === 'choosing') return;
    if (kind === 'random') {
      for (let i = 0; i < count; i++) {
        const u = rollUpgrades(this.levels, this.stats, 1)[0];
        if (u) this.applyUpgrade(u, false);
      }
      this.keepDevLoadout();
      return;
    }
    const isWeapon = kind === 'weapon';
    const options = isWeapon ? this.weaponOptions() : rollUpgrades(this.levels, this.stats);
    if (!options.length) return;
    this.d.setPaused(true);
    this.d.releaseInput();
    this.d.ui.chooseUpgrade(options, this.levels, (u) => {
      this.applyUpgrade(u, isWeapon);
      this.keepDevLoadout();
      this.d.setPaused(false);
      this.d.releaseInput();
    }, isWeapon ? 'DEV · CHOOSE A WEAPON' : 'DEV · CHOOSE A POWER-UP');
  }

  private collectReward(): void {
    const { ship, hud, arena, ui } = this.d;
    arena.hideReward();
    audio.play('powerOrb');
    if (this.reward === 'upgrade' || this.reward === 'weapon') {
      const isWeapon = this.reward === 'weapon';
      const options = isWeapon ? this.weaponOptions() : rollUpgrades(this.levels, this.stats);
      if (options.length > 0) {
        this.phase = 'choosing';
        this.d.setPaused(true);
        this.d.releaseInput();
        const title = isWeapon ? 'ARMORY · CHOOSE A WEAPON' : 'CHOOSE A POWER-UP';
        // Requisition (from Rook): swap the whole offer for a new one, a few times per sortie.
        const reroll = () => {
          if (this.rerollsLeft <= 0) return;
          this.rerollsLeft--;
          audio.play('powerOrb');
          show(isWeapon ? this.weaponOptions() : rollUpgrades(this.levels, this.stats));
        };
        const show = (opts: Upgrade[]) => ui.chooseUpgrade(opts, this.levels, take, title, this.rerollsLeft, reroll);
        const take = (u: Upgrade) => {
          this.applyUpgrade(u, isWeapon);
          this.d.setPaused(false);
          this.d.releaseInput();
          this.openGates();
        };
        show(options);
        return;
      }
    } else if (this.reward === 'armor') {
      // +10% maximum armor for the rest of the sortie, and a heal of 30% of it: worth taking even
      // at full health (a plain repair never was).
      this.stats.maxArmor = Math.round(this.stats.maxArmor * (1 + ARMOR_REWARD.max));
      ship.heal(this.stats.maxArmor * ARMOR_REWARD.heal);
      hud.flashHeal();
      hud.show(`+${Math.round(ARMOR_REWARD.max * 100)}% ARMOR`, 1.6);
      audio.play('repair');
    } else if (this.reward === 'salvage') {
      const amount = Math.round((50 + 10 * this.sector) * this.stats.salvageMul);
      this.salvage += amount;
      hud.show(`+${amount} SALVAGE`, 1.6);
      audio.play('salvage');
    }
    this.openGates();
  }

  /** Armory options, with the card text saying which weapon each one replaces. */
  private weaponOptions(): Upgrade[] {
    const options = rollWeapons(this.stats, this.levels).map((w) => {
      if (w.id.endsWith('-plus')) return w; // an enhancement for a weapon you have
      if (w.id.startsWith('b-')) return { ...w, text: `${w.text} Your boost charge for the rest of the sortie.` };
      const primary = ['w-scatter', 'w-rail'].includes(w.id);
      const current = primary ? PRIMARY_NAMES[this.stats.primary] : SECONDARY_NAMES[this.stats.secondary];
      return { ...w, text: `${w.text} Replaces your ${current} for good.` };
    });
    // Everything maxed out: fall back to regular power-ups.
    return options.length ? options : rollUpgrades(this.levels, this.stats);
  }

  /** Two gates on the far side of the arena, each showing the next encounter's reward. */
  private openGates(): void {
    const y = this.d.ship.root.position.y;
    const [g1, g2] = this.shape.exits;
    if (SCHEDULE[this.sector]?.kind === 'boss') {
      this.gates = [{ x: (g1.x + g2.x) / 2, z: (g1.z + g2.z) / 2, reward: 'final' }];
    } else {
      const pool: Reward[] = ['upgrade', 'upgrade', 'upgrade', 'weapon', 'salvage', 'armor'];
      const a = pool[Math.floor(Math.random() * pool.length)];
      let b = pool[Math.floor(Math.random() * pool.length)];
      while (b === a) b = pool[Math.floor(Math.random() * pool.length)];
      this.gates = [
        { x: g1.x, z: g1.z, reward: a },
        { x: g2.x, z: g2.z, reward: b },
      ];
    }
    this.d.arena.showGates(this.gates, y);
    this.phase = 'gates';
    this.d.hud.show('CHOOSE YOUR PATH', 2);
  }

  /** Kills in the bonus round (each one is worth extra salvage). */
  private bonusKills = 0;
  /** Shot down in the last bonus round (the next planet starts at 75% armor). */
  private bonusDied = false;

  /** After the boss: a 90-second free-for-all against drones and swarmers. */
  private startBonus(): void {
    this.phase = 'transition';
    this.d.ui.fade(() => {
      const { arena, enemies, ship, world } = this.d;
      arena.hideGates();
      arena.hideReward();
      this.endMission();
      this.d.contracts.leaveSector();
      this.d.clearField();
      enemies.reset();
      this.boss = null;
      this.sector++;
      this.kind = 'bonus';
      this.buildArena();
      ship.teleport(world, this.shape.entry.x, this.shape.entry.z);
      ship.invulnerable = Math.max(ship.invulnerable, 1.5);
      this.d.snapCamera();
      this.enter();
    });
  }

  /**
   * The bonus round is over. Time's up: bank its salvage and points. Shot down: lose them, but
   * carry on to the next planet anyway (with 75% armor).
   */
  private endBonus(died = false): void {
    const { enemies, hud } = this.d;
    enemies.stopDrones();
    enemies.destroyAll();
    const extra = died ? 0 : Math.round(this.bonusKills * BONUS_SALVAGE_PER_KILL * this.stats.salvageMul);
    this.salvage += extra;
    if (died) {
      // The damage points were added as they happened: take them back.
      this.score -= this.missionDamage;
      this.tally.damage -= this.missionDamage;
      this.missionDamage = 0;
    }
    this.bonusDied = died;
    hud.show(died ? 'SHOT DOWN · NO BONUS THIS TIME' : 'BONUS ROUND OVER', 2.5);
    audio.play(died ? 'shipDown' : 'victory');
    // Only damage counts toward the score here (it was added as it happened).
    hud.showScore(
      [['DAMAGE DEALT', this.missionDamage]],
      [
        ['KILLS', died ? 0 : this.bonusKills],
        ['BONUS SALVAGE ⬢', extra],
        ['TOTAL SCORE', this.score],
      ],
      6,
    );
    if (this.sector >= SECTORS) {
      // The last planet's bonus round: the sortie ends here (a win either way).
      this.phase = 'over';
      this.overTimer = 5;
    } else {
      // On to the next planet once the results have been read.
      this.phase = 'travel';
      this.overTimer = 5;
    }
  }

  /** Dev panel: jump to the start of a planet (its first mission). */
  skipToPlanet(id: Planet, boss = false): void {
    // The planet's first stage, or (`boss`) its boss fight.
    const first = SCHEDULE.findIndex((st) => PLANETS[st.planet].id === id && (!boss || st.kind === 'boss'));
    if (first < 0 || this.training) return;
    this.d.ship.reset(this.d.world, this.shape.entry.x, this.shape.entry.z, this.stats); // full armor
    this.sector = first; // startNextPlanet moves on to the stage after this one
    this.startNextPlanet();
  }

  /** Off to the next planet: its first mission, in a fresh arena. */
  private startNextPlanet(): void {
    this.phase = 'transition';
    this.d.ui.fade(() => {
      const { arena, enemies, ship, world } = this.d;
      arena.hideGates();
      arena.hideReward();
      this.endMission();
      this.d.contracts.leaveSector();
      this.d.clearField();
      enemies.reset();
      this.boss = null;
      this.sector++;
      this.reward = 'upgrade';
      this.kind = this.pickKind();
      this.buildArena();
      ship.teleport(world, this.shape.entry.x, this.shape.entry.z);
      // After a bonus round you always start the next planet with at least 75% armor
      // (exactly 75% if you were shot down in it: back in the air, missiles reloaded).
      const floor = ship.stats.maxArmor * NEXT_PLANET_ARMOR;
      if (!ship.alive || this.bonusDied) {
        ship.reset(world, this.shape.entry.x, this.shape.entry.z, this.stats);
        ship.armor = floor;
      } else ship.armor = Math.max(ship.armor, floor);
      this.bonusDied = false;
      ship.invulnerable = Math.max(ship.invulnerable, 1.5);
      this.d.snapCamera();
      this.enter();
    });
  }

  private takeGate(gate: Gate): void {
    this.phase = 'transition';
    this.reward = gate.reward;
    audio.play('gate');
    this.d.ui.fade(() => {
      const { arena, enemies, ship, world } = this.d;
      arena.hideGates();
      this.endMission();
      this.d.contracts.leaveSector();
      this.d.clearField();
      enemies.reset();
      this.sector++;
      // A brand new level for the next round, built behind the fade.
      this.kind = this.pickKind();
      this.buildArena();
      ship.teleport(world, this.shape.entry.x, this.shape.entry.z);
      ship.invulnerable = Math.max(ship.invulnerable, 1.5);
      this.d.snapCamera();
      this.enter();
    });
  }

  /** Return to base from the pause menu: the sortie ends here, keeping what you've earned. */
  returnToBase(): void {
    if (this.phase === 'over' || this.phase === 'transition') return;
    this.d.enemies.stopDrones();
    this.returned = true;
    this.phase = 'over';
    this.overTimer = -10;
    this.finish();
  }
  private returned = false;

  private finish(): void {
    this.d.releaseInput();
    const returned = this.returned;
    this.returned = false;
    this.d.onFinish({
      returned,
      won: this.won,
      score: Math.round(this.score),
      tally: { ...this.tally },
      failed: this.missionFailed,
      sectorsCleared: this.won ? SECTORS : this.sector - 1,
      totalSectors: SECTORS,
      kills: this.kills,
      salvage: this.salvage,
      upgrades: [...this.takenNames],
      contract: this.d.contracts.result(),
    });
  }

  /** What the mission box at the top centre says: the name, then one line of progress and the clock. */
  objective(): string {
    if (this.training) return this.arenaMode ? `BATTLE ARENA\n${this.planet.name}` : 'TRAINING\nPRACTICE';
    if (this.kind === 'bonus' && this.phase === 'fight') return `BONUS ROUND\nKILLS ${this.bonusKills} · ⏱ ${clock(Math.max(0, this.timer))}`;
    const line = this.d.contracts.objectiveLine(this.sector);
    let text = this.baseObjective();
    // The mission clock (a hard limit, or the time bonus counting down).
    const left = this.phase === 'fight' ? this.timeLeft() : null;
    if (left !== null) text += ` · ${CLOCK[this.kind]!.fail ? '⏱' : '⏱ BONUS'} ${clock(left)}`;
    return line && this.phase !== 'over' ? `${text}\n${line}` : text;
  }

  private baseObjective(): string {
    // The mission's name, then what's left to do (missions write both lines themselves).
    const head = this.boss ? this.boss.name : this.mission ? this.mission.title : TITLES[this.kind];
    switch (this.phase) {
      case 'fight':
        if (this.boss) return `${head}\n${this.boss.objectiveLine()}`;
        if (this.mission) return this.mission.objective();
        if (this.kind === 'survive') {
          if (this.timer <= 0 && this.d.contracts.blocking) return `${head}\nDESTROY THE ALPHA`;
          return `${head}\n${Math.ceil(Math.max(0, this.timer))}s LEFT`;
        }
        if (this.d.enemies.turretsLeft === 0 && this.d.contracts.blocking) return `${head}\nDESTROY THE ALPHA`;
        return `${head}\n${this.d.enemies.turretsLeft} HIVES LEFT`;
      case 'reward':
        return `${head}\nCOLLECT ${REWARD_STYLE[this.reward].label.slice(2)}`;
      case 'choosing':
        return `${head}\nCHOOSE A POWER-UP`;
      case 'gates':
        return `${head}\nCHOOSE YOUR PATH`;
      case 'failed':
        return `${head}\nMISSION FAILED`;
      default:
        return head;
    }
  }

  /** What the radar should mark right now. */
  blips(out: Blip[]): void {
    out.length = 0;
    if (this.training) {
      for (const e of this.d.enemies.enemies) if (e.alive) out.push({ x: e.root.position.x, z: e.root.position.z, kind: 'target' });
      return;
    }
    if (this.phase === 'fight' && this.boss) {
      if (this.boss.alive) this.boss.blips(out);
    } else if (this.phase === 'fight' && this.mission) {
      this.mission.blips(out);
    } else if (this.phase === 'fight') {
      for (const e of this.d.enemies.enemies) {
        if (!e.alive) continue;
        if (!e.elite && !e.planted && e.species !== 'mine' && (e.kind === 'turret' || this.kind === 'survive' || this.kind === 'bonus')) out.push({ x: e.root.position.x, z: e.root.position.z, kind: 'target' });
      }
    } else if (this.phase === 'reward') {
      const r = this.d.arena.rewardPosition;
      out.push({ x: r.x, z: r.z, kind: 'reward', color: REWARD_STYLE[this.reward].color });
    } else if (this.phase === 'gates') {
      for (const g of this.gates) out.push({ x: g.x, z: g.z, kind: 'reward', color: REWARD_STYLE[g.reward].color });
    }
    if (this.phase !== 'over' && this.phase !== 'transition') this.d.contracts.blip(out);
  }
}

// Keep the full upgrade list reachable for debugging (?debug).
export const ALL_UPGRADES = UPGRADES;
