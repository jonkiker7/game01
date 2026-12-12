import GUI from 'lil-gui';
import type { ShadowMode, SunShadows } from '../game/Shadows';
import { type PatrolSettings, TUNING } from '../game/Tuning';
import { sameValue } from '../game/Choices';
import { CAMERA_DISTANCE } from '../game/CameraRig';
import { type PlanetLook, PLANET_LOOK_DEFAULTS, PLANET_LOOKS } from '../game/PlanetLook';
import type { Biome } from '../game/World';

/**
 * Developer panel (open the game with `?dev`): sliders for each planet's look (lighting,
 * shadows, glow, vignette, fog), performance switches, and some gameplay numbers. Artistic
 * settings belong to the planet you're on; performance ones are the same everywhere. Changes
 * apply live and are remembered on this device (only while `?dev` is on). "Copy settings"
 * puts them on the clipboard so they can be made the game's defaults.
 */

export interface DevHooks {
  shadows: SunShadows;
  /** Re-apply the current planet's look after a change (re-bakes shadows if the sun moved). */
  lookChanged: () => void;
  /** Which planet you're on (the look settings shown are that planet's). */
  getBiome: () => Biome;
  /** Whether HIGH quality is on (real shadows only exist on HIGH). */
  isHigh: () => boolean;
  /** Shadow mode (baked / live / off). */
  setShadows: (mode: ShadowMode) => void;
  getShadowMode: () => ShadowMode;
  /** Re-bake the arena's shadows (after the sun moves). */
  rebake: () => void;
  /** Live numbers for the Performance section. */
  perf: { fps: number; frameMs: number; cpuMs: number; drawCalls: number; triangles: number; bakeMs: number };
  setQuality: (q: 'high' | 'low') => void;
  getQuality: () => 'high' | 'low';
  setResScale: (v: number) => void;
  setOutlines: (on: boolean) => void;
  /** Glow: 'auto' (full bloom on HIGH, halos on LOW), 'full', 'light', 'halos' or 'off'. */
  setGlow: (g: 'auto' | 'full' | 'light' | 'halos' | 'off') => void;
  getGlow: () => 'auto' | 'full' | 'light' | 'halos' | 'off';
  setProps: (on: boolean) => void;
  /** Small health bars over damaged enemies. */
  setHealthBars: (on: boolean) => void;
  /** Camera distance multiplier (1 = normal). */
  setCameraDistance: (d: number) => void;
  /** Jump to the start of a planet, or (`boss`) its boss fight (starting a sortie first if at the station). */
  skipTo: (planet: 'jungle' | 'desert' | 'ice', boss?: boolean) => void;
  /** Open the on-screen control layout editor. */
  editControls: () => void;
  /** Wipe salvage and Rook's permanent upgrades (for testing). */
  resetProgress: () => void;
  /** Power-ups without earning them (in a sortie): pick one, pick a weapon, or 3 at random. */
  powerUps: (kind: 'choose' | 'weapon' | 'random') => void;
  /** Fly the current (or last) mission again from its start, with the power-ups you had then. */
  restartMission: () => void;
  /** Fly the battle arena: spawn any enemy from its own panel on the right. */
  battleArena: () => void;
  /** Set the ship's armor (in a sortie), up to its max; returns what it was set to. */
  setArmor: (amount: number) => number | null;
}

const KEY = 'star-rotor-dev';

/** Settings that are the same on every planet (performance and camera). */
const LOOK_DEFAULTS = {
  shadowMode: 'baked' as ShadowMode,
  shadowArea: 190,
  cameraDistance: CAMERA_DISTANCE,
};

type Look = typeof LOOK_DEFAULTS;
type Planets = Record<Biome, PlanetLook>;

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const TUNING_DEFAULTS = clone(TUNING);
const BIOMES: Biome[] = ['jungle', 'desert', 'ice', 'city'];

export function openDevPanel(h: DevHooks): void {
  const look: Look = { ...LOOK_DEFAULTS, shadowMode: h.getShadowMode() };
  // Restore what was set last time on this device: each value only while the game's default
  // for it is still the one it replaced (a newer default wins). Saves from before defaults were
  // recorded are out of date, so they're skipped.
  try {
    type Saved = {
      look?: Partial<Look>;
      planets?: Partial<Planets>;
      tuning?: typeof TUNING;
      defaults?: { look?: Partial<Look>; planets?: Partial<Planets>; tuning?: typeof TUNING };
    };
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    const was = saved?.defaults;
    if (saved?.look && was?.look) {
      for (const k of Object.keys(LOOK_DEFAULTS) as (keyof Look)[]) {
        if (k === 'shadowMode' || !(k in saved.look)) continue; // the game remembers the shadow mode itself
        if (sameValue(was.look[k], LOOK_DEFAULTS[k])) (look as Record<string, unknown>)[k] = saved.look[k];
      }
    }
    for (const b of BIOMES) {
      const mine = saved?.planets?.[b];
      const old = was?.planets?.[b];
      if (!mine || !old) continue;
      for (const k of Object.keys(PLANET_LOOK_DEFAULTS[b]) as (keyof PlanetLook)[]) {
        if (k in mine && sameValue(old[k], PLANET_LOOK_DEFAULTS[b][k])) (PLANET_LOOKS[b] as unknown as Record<string, unknown>)[k] = mine[k];
      }
    }
    if (saved?.tuning && was?.tuning) {
      for (const g of Object.keys(TUNING) as (keyof typeof TUNING)[]) {
        const mine = saved.tuning[g] as Record<string, number> | undefined;
        const old = was.tuning[g] as Record<string, number> | undefined;
        const now = TUNING_DEFAULTS[g] as Record<string, number>;
        if (!mine || !old) continue;
        for (const k of Object.keys(now)) if (k in mine && sameValue(old[k], now[k])) (TUNING[g] as Record<string, number>)[k] = mine[k];
      }
    }
  } catch {
    /* ignore a broken save */
  }

  let lastShadow = '';
  const apply = () => {
    h.shadows.area = look.shadowArea;
    if (look.shadowMode !== lastShadow) h.setShadows(look.shadowMode);
    lastShadow = look.shadowMode;
    h.setCameraDistance(look.cameraDistance);
    h.lookChanged();
  };
  const save = () => {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ look, planets: PLANET_LOOKS, tuning: TUNING, defaults: { look: LOOK_DEFAULTS, planets: PLANET_LOOK_DEFAULTS, tuning: TUNING_DEFAULTS } }),
      );
    } catch {
      /* private mode */
    }
  };
  const changed = () => {
    apply();
    save();
  };

  /**
   * What the planet sliders edit: always the look of the planet you're on (each property reads
   * and writes PLANET_LOOKS[current planet]).
   */
  const planet = {} as PlanetLook;
  for (const k of Object.keys(PLANET_LOOK_DEFAULTS.jungle) as (keyof PlanetLook)[]) {
    Object.defineProperty(planet, k, {
      get: () => PLANET_LOOKS[h.getBiome()][k],
      set: (v) => ((PLANET_LOOKS[h.getBiome()] as unknown as Record<string, unknown>)[k] = v),
    });
  }

  // Our own fixed box on the left of the screen (lil-gui's default placement is top-centre/right).
  const box = document.createElement('div');
  box.id = 'dev-panel';
  document.body.appendChild(box);
  const gui = new GUI({ title: 'DEV', container: box, width: 250 });
  gui.close();

  // ---- The planet you're on: everything artistic.
  const planetF = gui.addFolder('Planet look');
  const light = planetF.addFolder('Lighting');
  light.add(planet, 'sunIntensity', 0, 5, 0.05).name('sun brightness').onChange(changed);
  light.addColor(planet, 'sunColor').name('sun colour').onChange(changed);
  light.add(planet, 'sunAngle', -180, 180, 1).name('sun direction °').onChange(changed);
  light.add(planet, 'sunHeight', 15, 89, 1).name('sun height °').onChange(changed);
  light.add(planet, 'rimLight', 0, 3, 0.05).name('rim light').onChange(changed);
  light.addColor(planet, 'rimColor').name('rim light colour').onChange(changed);
  light.add(planet, 'shadowDarkness', 0, 1, 0.05).name('shadow darkness').onChange(changed);
  const canyon = planetF.addFolder('Canyon fog');
  canyon.addColor(planet, 'fogColor').name('colour').onChange(changed);
  canyon.add(planet, 'fogDensity', 0, 0.6, 0.01).name('density').onChange(changed);
  canyon.add(planet, 'fogHeight', 0, 1, 0.01).name('height (0 = floor, 1 = rim)').onChange(changed);
  const post = planetF.addFolder('Glow and vignette');
  post.add(planet, 'glowStrength', 0, 3, 0.05).name('glow strength').onChange(changed);
  post.add(planet, 'glowSpread', 0, 1, 0.05).name('glow spread').onChange(changed);
  post.add(planet, 'glowThreshold', 0, 3, 0.05).name('glow threshold').onChange(changed);
  post.add(planet, 'haloStrength', 0, 2, 0.05).name('halo strength (halos mode)').onChange(changed);
  post.add(planet, 'vignette', 0, 1, 0.05).name('vignette strength').onChange(changed);
  post.add(planet, 'vignetteSize', 0, 90, 1).name('vignette clear centre %').onChange(changed);
  // Follow the planet you're on: retitle and show its values.
  let shownBiome: Biome | null = null;
  const followPlanet = () => {
    const b = h.getBiome();
    if (b === shownBiome) return;
    shownBiome = b;
    planetF.title(`Planet look: ${b.toUpperCase()}`);
    planetF.controllersRecursive().forEach((c) => c.updateDisplay());
  };
  followPlanet();
  setInterval(followPlanet, 500);

  // ---- The same on every planet.
  const camF = gui.addFolder('Camera');
  camF.add(look, 'cameraDistance', 0.7, 3, 0.05).name('camera distance ×').onChange(changed);

  const shade = gui.addFolder('Shadows (all planets)');
  shade.add(look, 'shadowMode', { 'baked (terrain once per arena)': 'baked', 'live (all, every frame)': 'live', off: 'off' }).name('mode').onChange(changed);
  shade.add(look, 'shadowArea', 60, 250, 5).name('live area (bigger = blurrier)').onChange(changed);

  // ---- Performance: live numbers, and switches to see what each feature costs (not saved).
  const perfF = gui.addFolder('Performance');
  const p = h.perf;
  perfF.add(p, 'fps').name('fps').listen().disable();
  perfF.add(p, 'frameMs').name('frame time ms').listen().disable();
  perfF.add(p, 'cpuMs').name('game code ms').listen().disable();
  perfF.add(p, 'drawCalls').name('draw calls').listen().disable();
  perfF.add(p, 'triangles').name('triangles').listen().disable();
  perfF.add(p, 'bakeMs').name('last shadow bake ms').listen().disable();
  const sw = { quality: h.getQuality(), glow: h.getGlow(), outlines: true, plants: true, healthBars: true, resolution: 1 };
  perfF.add(sw, 'quality', { HIGH: 'high', LOW: 'low' }).name('quality').onChange((q: 'high' | 'low') => h.setQuality(q));
  perfF
    .add(sw, 'glow', {
      'auto (full on HIGH, halos on LOW)': 'auto',
      'full bloom': 'full',
      'light bloom (½ res)': 'light',
      'halos (no post-processing)': 'halos',
      off: 'off',
    })
    .name('glow (saved)')
    .onChange((g: 'auto' | 'full' | 'light' | 'halos' | 'off') => h.setGlow(g));

  perfF.add(sw, 'outlines').name('ink outlines').onChange((on: boolean) => h.setOutlines(on));
  perfF.add(sw, 'plants').name('trees, plants, rocks').onChange((on: boolean) => h.setProps(on));
  perfF.add(sw, 'healthBars').name('enemy health bars').onChange((on: boolean) => h.setHealthBars(on));
  perfF.add(sw, 'resolution', 0.4, 1, 0.05).name('resolution ×').onChange((v: number) => h.setResScale(v));
  // New enemies come with outlines: keep them hidden while the switch is off.
  setInterval(() => {
    if (!sw.outlines) h.setOutlines(false);
  }, 1000);

  const play = gui.addFolder('Gameplay');
  play.close();
  const ship = play.addFolder('Ship');
  ship.add(TUNING.ship, 'maxSpeed', 10, 120, 1).name('top speed').onChange(changed);
  ship.add(TUNING.ship, 'boostSpeed', 40, 300, 5).name('boost speed').onChange(changed);
  ship.add(TUNING.ship, 'rollSpeed', 20, 200, 5).name('dodge speed').onChange(changed);
  const str = play.addFolder('Enemy strength');
  str.add(TUNING.enemies, 'strength', 0.5, 2, 0.05).name('health × (all enemies)').onChange(changed);
  str.add(TUNING.enemies, 'damage', 0.5, 2, 0.05).name('damage to you ×').onChange(changed);
  const drift = play.addFolder('Enemy wander and spacing');
  drift.add(TUNING.drift, 'wander', 0, 30, 0.5).name('random wander speed').onChange(changed);
  drift.add(TUNING.drift, 'turn', 0.1, 4, 0.1).name('wander changes direction ×').onChange(changed);
  drift.add(TUNING.drift, 'spacing', 0, 20, 0.5).name('flyers keep apart').onChange(changed);
  drift.add(TUNING.drift, 'push', 0, 60, 1).name('push-apart speed').onChange(changed);
  const sc = play.addFolder('Score');
  sc.add(TUNING.score, 'perDamage', 0, 5, 0.1).name('points per damage').onChange(changed);
  sc.add(TUNING.score, 'perSecond', 0, 100, 1).name('time bonus per second').onChange(changed);
  sc.add(TUNING.score, 'clear', 0, 5000, 50).name('mission clear bonus').onChange(changed);
  sc.add(TUNING.score, 'bossClear', 0, 10000, 100).name('boss clear bonus').onChange(changed);
  sc.add(TUNING.score, 'protect', 0, 5000, 50).name('protect bonus (full health)').onChange(changed);
  const pul = play.addFolder('Pulsars');
  pul.add(TUNING.pulsar, 'arms', 1, 4, 1).name('spiral arms').onChange(changed);
  pul.add(TUNING.pulsar, 'volleyGap', 0.08, 0.6, 0.01).name('seconds between orbs').onChange(changed);
  pul.add(TUNING.pulsar, 'minDamage', 0, 10, 0.5).name('damage when clustered').onChange(changed);
  pul.add(TUNING.pulsar, 'maxDamage', 0, 10, 0.5).name('damage when spread out').onChange(changed);
  pul.add(TUNING.pulsar, 'fullDamageSpacing', 5, 150, 5).name('spacing for full damage').onChange(changed);
  const nova = play.addFolder('Nova');
  nova.add(TUNING.nova, 'cooldown', 1, 30, 0.5).name('cooldown s').onChange(changed);
  nova.add(TUNING.nova, 'damagePerSecond', 20, 1000, 10).name('damage per second off').onChange(changed);
  const bombs = play.addFolder('Tower bombs');
  bombs.add(TUNING.towerBombs, 'speed', 5, 100, 1).name('speed').onChange(changed);
  bombs.add(TUNING.towerBombs, 'radius', 3, 40, 0.5).name('blast radius').onChange(changed);
  bombs.add(TUNING.towerBombs, 'damage', 0, 50, 1).name('damage').onChange(changed);
  const swarm = play.addFolder('Swarmers');
  swarm.add(TUNING.swarmers, 'chaseSpeed', 5, 60, 1).name('chase speed').onChange(changed);
  swarm.add(TUNING.swarmers, 'windup', 0.1, 2, 0.05).name('warning before dive s').onChange(changed);
  swarm.add(TUNING.swarmers, 'diveSpeed', 10, 120, 1).name('dive speed').onChange(changed);
  swarm.add(TUNING.swarmers, 'damage', 0, 30, 1).name('damage').onChange(changed);
  swarm.add(TUNING.swarmers, 'restMin', 0.2, 6, 0.1).name('rest between dives s').onChange(changed);
  // Patrol groups, one folder per planet (new groups pick up the loop and group settings; the
  // rest apply at once).
  const patrolF = play.addFolder('Patrols');
  patrolF.close();
  const PATROL_CONTROLS: [keyof PatrolSettings, string, number, number, number][] = [
    ['zoneArea', 'sq units per group', 1000, 20000, 250],
    ['corridorZoneArea', 'sq units per group: corridors (0 = same)', 0, 20000, 250],
    ['minGroups', 'fewest groups', 0, 20, 1],
    ['perMission', 'more per mission (0.075 = 7.5%)', 0, 0.5, 0.005],
    ['kindsPerGroup', 'enemy kinds per group', 1, 4, 1],
    ['perKind', 'enemies of each kind', 1, 5, 1],
    ['swarmersPerKind', 'swarmers per swarmer pick', 1, 8, 1],
    ['nestSpacing', 'homes at least this far apart', 10, 150, 5],
    ['arriveClear', 'homes this far from arrival', 0, 200, 5],
    ['loopRadius', 'loop size (from home)', 5, 120, 1],
    ['loopPoints', 'loop corners', 2, 8, 1],
    ['loopSpeed', 'patrol speed', 1, 60, 1],
    ['formation', 'members spaced', 0, 30, 0.5],
    ['attackRange', 'attacks within', 10, 150, 1],
    ['leash', 'leash (from home)', 20, 250, 5],
    ['corridorLeash', 'leash on corridor maps', 20, 250, 5],
    ['maxAttackingGroups', 'groups attacking at once (0 = any)', 0, 10, 1],
    ['returnSpeed', 'flying home speed', 5, 80, 1],
    ['refill', 'refill after s', 0, 180, 1],
    ['refillAway', 'refill only when this far', 0, 250, 5],
    ['crawlerTether', 'Crawler walks within (radius)', 0, 120, 1],
  ];
  for (const [label, settings] of [['Jungle', TUNING.patrolsJungle], ['Desert', TUNING.patrolsDesert], ['Ice', TUNING.patrolsIce]] as const) {
    const f = patrolF.addFolder(label);
    f.close();
    f.add(settings, 'enabled').name('patrols on (next mission)').onChange(changed);
    f.add(settings, 'hybrid').name('hybrid: drones & swarmers in waves').onChange(changed);
    f.add(settings, 'waveScale', 0, 3, 0.05).name('hybrid: wave size ×').onChange(changed);
    for (const [key, name, min, max, step] of PATROL_CONTROLS) f.add(settings, key, min, max, step).name(name).onChange(changed);
  }

  const skip = gui.addFolder('Skip to');
  skip.add({ desert: () => h.skipTo('desert') }, 'desert').name('🏜 Start of the desert');
  skip.add({ ice: () => h.skipTo('ice') }, 'ice').name('❄ Start of the ice planet');
  skip.add({ jungleBoss: () => h.skipTo('jungle', true) }, 'jungleBoss').name('🌿 Jungle boss (Titan)');
  skip.add({ desertBoss: () => h.skipTo('desert', true) }, 'desertBoss').name('🏜 Desert boss (Sandworm)');
  skip.add({ iceBoss: () => h.skipTo('ice', true) }, 'iceBoss').name('❄ Ice boss (Frost Wyrm)');
  const pow = gui.addFolder('Power-ups (in a sortie)');
  pow.add({ choose: () => h.powerUps('choose') }, 'choose').name('⬆ Choose a power-up');
  pow.add({ weapon: () => h.powerUps('weapon') }, 'weapon').name('⚔ Choose a weapon');
  pow.add({ random: () => h.powerUps('random') }, 'random').name('🎲 +3 random power-ups');
  const arenaBtn = gui.add({ arena: () => h.battleArena() }, 'arena').name('⚔ Go to Battle Arena');
  const restart = gui.add({ restart: () => h.restartMission() }, 'restart').name('↻ Restart mission');
  // Type an amount and press enter (or leave the box): capped at the ship's max armor.
  const armorBox = { armor: 100 };
  const armorCtl = gui
    .add(armorBox, 'armor', 1)
    .name('🛡 Set armor amount')
    .onFinishChange((v: number) => {
      const set = h.setArmor(v);
      if (set !== null) {
        armorBox.armor = set;
        armorCtl.updateDisplay();
      }
    });
  // Most-used first: Battle Arena, Restart, armor, Skip to, Power-ups, Gameplay, then Planet look and the rest.
  gui.$children.prepend(arenaBtn.domElement, restart.domElement, armorCtl.domElement, skip.domElement, pow.domElement, play.domElement);
  gui.add({ edit: () => h.editControls() }, 'edit').name('🎮 Edit control layout');
  gui
    .add(
      {
        copy: () => {
          const text = JSON.stringify({ look, planets: PLANET_LOOKS, tuning: TUNING }, null, 2);
          navigator.clipboard?.writeText(text).then(
            () => alert('Settings copied. Paste them to Claude to make them the defaults.'),
            () => prompt('Copy these settings:', text),
          ) ?? prompt('Copy these settings:', text);
        },
      },
      'copy',
    )
    .name('📋 Copy settings');
  gui
    .add(
      {
        reset: () => {
          if (!confirm('Reset all dev settings to the defaults?')) return;
          Object.assign(look, LOOK_DEFAULTS);
          for (const b of BIOMES) Object.assign(PLANET_LOOKS[b], PLANET_LOOK_DEFAULTS[b]);
          for (const k of Object.keys(TUNING) as (keyof typeof TUNING)[]) Object.assign(TUNING[k], TUNING_DEFAULTS[k]);
          gui.controllersRecursive().forEach((c) => c.updateDisplay());
          changed();
        },
      },
      'reset',
    )
    .name('↺ Reset to defaults');
  gui
    .add(
      {
        wipe: () => {
          if (!confirm('Reset your salvage to 0 and remove all of Rook\'s upgrades?')) return;
          h.resetProgress();
        },
      },
      'wipe',
    )
    .name('⚠ Reset salvage & upgrades');

  // Keep shadows in step with the quality setting (tap the fps counter to switch).
  let wasHigh = h.isHigh();
  window.setInterval(() => {
    if (h.isHigh() !== wasHigh) {
      wasHigh = h.isHigh();
      apply();
    }
  }, 500);

  apply();
}
