import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import './style.css';
import { audio } from './audio/Audio';
import { BUILD, startUpdater, takeReturnNote, updateIfWaiting, updateOnReturn } from './Updater';
import { BaseUI } from './base/BaseUI';
import { ConversationUI } from './base/Conversation';
import { HomeBase } from './base/HomeBase';
import { addToLeaderboard, applyPerks, loadSave, PERKS, rollContracts, writeSave } from './base/Save';
import { devModeOn, PauseMenu } from './game/run/PauseMenu';
import { AimIndicator } from './game/AimIndicator';
import { CameraRig } from './game/CameraRig';
import { Effects } from './game/Effects';
import { HealthBars } from './game/HealthBars';
import { EnemyManager } from './game/Enemies';
import { Hud } from './game/Hud';
import { Input } from './game/Input';
import { Pickups } from './game/Pickups';
import { type Blip, Radar } from './game/Radar';
import {
  MISSILE_LOCK_ANGLE,
  MISSILE_LOCK_REACH,
  missileBlastRadius,
  missileDamage,
  MissileSystem,
  missileRange,
} from './game/Missiles';
import { BULLET_STYLES, Bullets, EnemyShots } from './game/Projectiles';
import { Combat } from './game/Combat';
import { Mortars } from './game/Mortars';
import { ArenaVisual } from './game/run/Arena';
import { ContractTracker } from './game/run/Contracts';
import { BONUS_HEAL_DROPS, HARD_MODE, Run } from './game/run/Run';
import { applyShipLoadout, defaultStats, roundsElement, warheadsElement } from './game/run/Upgrades';
import { setGunElement } from './game/GunFx';
import { RunUI } from './game/run/RunUI';
import { Ship } from './game/Ship';
import { TUNING } from './game/Tuning';
import { Halos } from './game/Halos';
import { Tutorial } from './game/Tutorial';
import { TrainingCoach } from './game/Training';
import { setupUiScale } from './game/UiScale';
import { PLANET_LOOKS } from './game/PlanetLook';
import { pullInside } from './game/ArenaShape';
import { applySavedControlLayout, openControlLayoutEditor } from './game/ControlLayout';
import { readChoice, writeChoice } from './game/Choices';
import { getPilotName, setPilotName } from './content/characters';
import { submitScore } from './base/OnlineBoard';
import { ShadowBaker, type ShadowMode, SunShadows } from './game/Shadows';
import { isShipDesign } from './game/ShipDesigns';
import { World } from './game/World';

const $ = (id: string) => document.getElementById(id) as HTMLElement;

// ---- Gun tuning (fire rate and damage come from the run's stats) ----
const AIM_ASSIST_ANGLE = 0.2; // radians either side of the nose where bullets bend toward an enemy
const AIM_ASSIST_RANGE = 38;
const GUN_SPREAD = 0.03;
/** Each bullet's damage while Split Shot is on (they fan out, so they don't all hit). */
const SPLIT_SHOT_DAMAGE = 0.6;
const SIDE_SHOT_ANGLE = 0.14; // radians between Split Shot bullets

// ---------- Renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('app').appendChild(renderer.domElement);

/**
 * Quality levels. HIGH adds bloom (the soft glow around bright things).
 * LOW skips it and renders at a lower resolution for slower phones.
 * Tap the fps counter to switch; the game also drops to LOW by itself if it runs slowly.
 */
type Quality = 'high' | 'low';
const QUALITY_KEY = 'star-rotor-quality';
function savedQuality(): Quality | null {
  const fromUrl = new URLSearchParams(location.search).get('quality');
  if (fromUrl === 'high' || fromUrl === 'low') return fromUrl;
  try {
    const v = localStorage.getItem(QUALITY_KEY);
    return v === 'high' || v === 'low' ? v : null;
  } catch {
    return null;
  }
}
let quality: Quality = savedQuality() ?? 'high';
let qualityChosen = savedQuality() !== null; // if the player picked one, don't auto-switch

// ---------- Scene & lighting ----------
const scene = new THREE.Scene();
scene.background = new THREE.Color('#000000'); // beyond the arena's tree band it's all black
// No distance fog and no sky fill light: the canyon fog and the blue rim light do those jobs, and
// leaving them out (rather than at zero) saves shader work on every surface.
const sun = new THREE.DirectionalLight('#ffffff', 4.25);
sun.position.set(-40, 60, 25);
scene.add(sun);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const sunShadows = new SunShadows(sun, scene);
sunShadows.setDirection(79, 31); // compass direction the light comes from, and height above the horizon
sunShadows.darkness = 1;
const rim = new THREE.DirectionalLight('#5fd8ff', 2.8); // cool back light for colour contrast
rim.position.set(30, 20, -40);
scene.add(rim);

// ---------- Game objects ----------
const world = new World(scene);

// ---------- Shadows: baked for the static arena, live only for moving things ----------
const SHADOW_KEY = 'star-rotor-shadows';
const baker = new ShadowBaker(renderer);
const SHADOW_DEFAULT: ShadowMode = 'baked';
let shadowMode: ShadowMode = readChoice<ShadowMode>(SHADOW_KEY, SHADOW_DEFAULT, ['baked', 'live', 'off']);
let shadowStrength = 1;
function rebakeShadows(): void {
  if (shadowMode === 'baked') baker.bake(world.group, sunShadows.toSun, world.region());
}
/** Apply the shadow mode (and quality: live shadows only exist on HIGH). */
function applyShadows(): void {
  shadowStrength = PLANET_LOOKS[world.biome].shadowDarkness;
  baker.strength = shadowMode === 'baked' ? 0.85 * shadowStrength : 0;
  world.setStaticCasting(shadowMode === 'live');
  sunShadows.enabled = shadowMode !== 'off' && quality === 'high';
  sunShadows.darkness = shadowStrength;
  rebakeShadows();
}
function setShadowMode(m: ShadowMode): void {
  shadowMode = m;
  writeChoice(SHADOW_KEY, m, SHADOW_DEFAULT);
  applyShadows();
}
world.patchGround = (mat) => baker.patch(mat);
for (const o of world.group.children) if (o.userData.isGround) baker.patch((o as THREE.Mesh).material as THREE.Material);
world.onGenerated = () => rebakeShadows();

// ---------- Each planet's look (lighting, shadows, fog: see PlanetLook.ts) ----------
let sunKey = '';
/**
 * Light the world for the planet it's on. Runs when the planet changes (before its terrain is
 * built, so shadows bake with its sun) and when the dev panel changes a setting.
 */
function applyWorldLook(): void {
  const L = PLANET_LOOKS[world.biome];
  sun.intensity = L.sunIntensity;
  sun.color.set(L.sunColor);
  rim.intensity = L.rimLight;
  rim.color.set(L.rimColor);
  sunShadows.setDirection(L.sunAngle, L.sunHeight);
  shadowStrength = L.shadowDarkness;
  baker.strength = shadowMode === 'baked' ? 0.85 * shadowStrength : 0;
  sunShadows.darkness = shadowStrength;
  world.refreshFog();
}
/** After a dev panel change: re-light, and re-bake the shadows if the sun moved. */
function worldLookChanged(): void {
  applyWorldLook();
  const L = PLANET_LOOKS[world.biome];
  const key = `${world.biome}|${L.sunAngle}|${L.sunHeight}`;
  if (key !== sunKey) rebakeShadows();
  sunKey = key;
}
world.onBiome = () => {
  applyWorldLook();
  sunKey = `${world.biome}|${PLANET_LOOKS[world.biome].sunAngle}|${PLANET_LOOKS[world.biome].sunHeight}`;
};
applyWorldLook();
applyShadows();
const effects = new Effects(scene, (x, z) => world.heightAt(x, z));
// Pick the ship design with ?ship=a|b|c|d (see designs.html); defaults to the Manta.
const shipParam = new URLSearchParams(location.search).get('ship');
const save = loadSave();
setPilotName(save.pilotName); // the name you gave BOLT (PLAYER 1 until then)
const ship = new Ship(scene, isShipDesign(shipParam) ? shipParam : save.ship);
const missiles = new MissileSystem(scene, world, effects);
const aim = new AimIndicator(scene);
// One bullet pool per gun type, each with its own look, speed and range.
const guns = {
  machinegun: new Bullets(scene, effects, BULLET_STYLES.machinegun),
  scatter: new Bullets(scene, effects, BULLET_STYLES.scatter),
  rail: new Bullets(scene, effects, BULLET_STYLES.rail),
};
const allGuns = Object.values(guns);
const enemyShots = new EnemyShots(scene, effects);
const mortars = new Mortars(scene, effects);
const enemies = new EnemyManager(scene, world, effects);
/** Small health bars over damaged enemies (dev panel: Performance → health bars). */
const healthBars = new HealthBars(scene);
const hud = new Hud($('hud'));
enemies.hud = hud;
const pickups = new Pickups(scene, effects);
const pickupTarget = new THREE.Vector3();
// All hits go through Combat so Arc / Cryo / Plasma upgrades can react.
const combat = new Combat(enemies, effects, () => ship.stats);
for (const g of allGuns)
  g.onHit = (t, dmg) => {
    combat.hit(t, dmg, 'gun');
    audio.play('hit');
  };

// ---- Nova (special ability) ----
// After firing it recharges over TUNING.nova.cooldown seconds; damage you deal speeds that up
// (every `damagePerSecond` damage takes a second off). Nova's own damage doesn't count, so it
// can't refill itself. The Capacitor power-up speeds up both.
const NOVA_RADIUS = 26;
const NOVA_DAMAGE = 90;
let specialCharge = 0; // 0 = just fired, 1 = ready
function chargeNova(seconds: number): void {
  if (specialCharge >= 1) return;
  specialCharge = Math.min(1, specialCharge + (seconds * ship.stats.specialChargeMul) / TUNING.nova.cooldown);
  if (specialCharge >= 1) audio.play('novaReady');
}
combat.onDamage = (amount, source) => {
  if (source !== 'nova') chargeNova(amount / TUNING.nova.damagePerSecond);
  run.addDamage(amount);
};

// ---- Cluster bomblets waiting to go off ----
const bomblets: { x: number; y: number; z: number; t: number }[] = [];
const bombletPos = new THREE.Vector3();
const radar = new Radar($('hud'));

// ?debug in the URL exposes game objects for automated tests and console tinkering.
if (new URLSearchParams(location.search).has('debug')) {
  Object.assign(window, { __game: { audio, baker, get bloom() { return bloom; }, get halos() { return halos; }, get perf() { return perf; }, get rig() { return rig; }, ship, enemies, enemyShots, missiles, pickups, combat, mortars, save, get base() { return base; }, get run() { return run; }, chargeNova: () => (specialCharge = 1), get coach() { return coach; }, tuning: TUNING } });
}

const rig = new CameraRig(window.innerWidth / window.innerHeight);
rig.snapTo(ship.root.position);

// ---------- The run (sortie) ----------
const runUI = new RunUI($('hud'));
let paused = false;
const blips: Blip[] = [];
const contracts = new ContractTracker(scene, world, enemies, hud);
/** Your ship's stats before a sortie: the defaults plus Rook's permanent upgrades. */
function stationStats() {
  const st = defaultStats();
  applyShipLoadout(st, save.ship); // each ship flies its own way (weapons, armor, speed)
  applyPerks(st, save); // permanent upgrades bought from the Quartermaster
  return st;
}
const run = new Run({
  scene,
  effects,
  contracts,
  activeContract: () => save.contracts.active,
  ship,
  enemies,
  world,
  arena: new ArenaVisual(scene),
  ui: runUI,
  hud,
  clearField: () => {
    for (const g of allGuns) g.clear();
    bomblets.length = 0;
    enemyShots.clear();
    mortars.clear();
    missiles.clear();
    pickups.clear();
  },
  snapCamera: () => rig.snapTo(ship.root.position),
  setPaused: (p) => (paused = p),
  resetRunState: () => (specialCharge = 0),
  hardMode: () => save.hardMode,
  baseStats: stationStats,
  onFinish: (r) => {
    save.salvage += r.salvage;
    if (r.contract?.done && save.contracts.active) {
      // Contract complete: pay out, and the crew member who posted it remembers.
      const c = save.contracts.active;
      save.salvage += c.reward;
      save.contracts.done++;
      save.contracts.byClient[c.client] = (save.contracts.byClient[c.client] ?? 0) + 1;
      save.contracts.active = null;
    }
    save.contracts.offers = rollContracts(); // a fresh board after every sortie
    save.lastRun = { won: r.won, sectors: r.sectorsCleared, kills: r.kills };
    save.runs++;
    addToLeaderboard(save, r.score);
    // And the shared board: the station's board refreshes once it's sent.
    void submitScore(getPilotName(), r.score).then(() => base.refreshBoard());
    const newBest = r.score > save.best;
    const prevBest = save.best;
    if (newBest) save.best = r.score;
    const firstWin = r.won && !save.beatGame;
    if (r.won) {
      save.wins++;
      save.beatGame = true; // all the way through: BOLT offers hard mode back at the station
      if (!save.firstWinRun) save.firstWinRun = save.runs;
    }
    else if (!r.returned) save.deaths++; // leaving early isn't being shot down
    writeSave(save);
    // Back at the station, the run tally ticks up.
    const back = () =>
      runUI.fade(() => {
        // A newer build went live during the sortie: load it now, landing with the tally there.
        if (updateOnReturn(firstWin)) return;
        goToBase('landed');
        base.celebrateRun(firstWin);
      });
    runUI.showEnd({ ...r, totalSalvage: save.salvage, best: Math.max(prevBest, r.score), newBest }, back, 'RETURN TO STATION ▸');
  },
  releaseInput: () => input.releaseAll(),
});

// ---------- Post-processing (HIGH quality) ----------
const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }),
);
const renderPass = new RenderPass(scene, rig.camera);
composer.addPass(renderPass);

// ---------- Home base (the space station) ----------
const baseUI = new BaseUI($('hud'));
const base = new HomeBase(save, baseUI, new ConversationUI($('hud')));
type Mode = 'base' | 'run';
let mode: Mode = 'base';
const gunBtn = $('btn-gun');

function setMode(m: Mode): void {
  if (m !== 'base') base.leave();
  mode = m;
  document.body.classList.toggle('mode-base', m === 'base');
  renderPass.scene = m === 'base' ? base.scene : scene;
  renderPass.camera = m === 'base' ? base.camera : rig.camera;
  gunBtn.textContent = 'GUN';
  gunBtn.classList.remove('idle');
  input.releaseAll();
}

function goToBase(spawn: 'wake' | 'landed' = 'wake'): void {
  updateIfWaiting(); // a newer build went live during the sortie: load it now
  setMode('base');
  audio.song('base');
  audio.setEngine(0);
  base.enter(spawn);
}

// Boarding the ship at the base plays the launch cutscene, then fades into a sortie.
base.onLaunch = () =>
  runUI.fade(() => {
    ship.setDesign(save.ship);
    setMode('run');
    tutorialPending = base.tutorialNext;
    base.tutorialNext = false;
    // Saying yes to the tutorial flies a training mission instead of a sortie.
    if (tutorialPending) {
      run.startTraining();
      coach.begin();
    } else run.start();
  });
// Only colours brighter than 1.2 (glows; not even sunlit white hulls) bloom, so the ground and models stay crisp.
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.4, 1.2);
composer.addPass(bloom);

/**
 * Glow, from most to least expensive:
 * - full:  bloom at full quality (blurs every bright pixel; several full-screen passes)
 * - light: bloom with the blur at half resolution and no antialiasing on the off-screen image
 * - halos: no post-processing at all; each glowing object gets its own soft glow shell
 * - off:   no glow
 * 'auto' picks full on HIGH and halos on LOW. Chosen in the dev panel, saved on this device.
 */
type GlowMode = 'full' | 'light' | 'halos' | 'off';
type GlowSetting = GlowMode | 'auto';
const GLOW_KEY = 'star-rotor-glow';
const GLOW_DEFAULT: GlowSetting = 'auto';
let glowSetting: GlowSetting = readChoice<GlowSetting>(GLOW_KEY, GLOW_DEFAULT, ['auto', 'full', 'light', 'halos', 'off']);
let bloomScale = 1; // bloom's blur resolution (light bloom halves it)
const halos = new Halos(() => [scene, base.scene]);
function glowMode(): GlowMode {
  return glowSetting === 'auto' ? (quality === 'high' ? 'full' : 'halos') : glowSetting;
}
/** Apply the glow mode (call after quality or the setting changes). */
function applyGlow(): void {
  const g = glowMode();
  halos.enabled = g === 'halos';
  const light = g === 'light';
  if ((bloomScale !== 1) !== light) {
    bloomScale = light ? 0.5 : 1;
    // The off-screen image: 4× antialiasing for full bloom, none for light (much cheaper).
    for (const rt of [composer.renderTarget1, composer.renderTarget2]) {
      rt.samples = light ? 0 : 4;
      rt.dispose();
    }
    resize();
  }
}
function setGlow(s: GlowSetting): void {
  glowSetting = s;
  writeChoice(GLOW_KEY, s, GLOW_DEFAULT);
  applyGlow();
}

// Developer panel: `?dev` in the URL adds sliders for lighting, shadows, glow and tuning.
let devPanelLoaded = false;
/** Load and show the dev panel (from ?dev, or the switch in the pause menu). */
function showDevPanel(on: boolean): void {
  const el = document.getElementById('dev-panel');
  if (el) el.style.display = on ? '' : 'none';
  if (!on || devPanelLoaded) return;
  devPanelLoaded = true;
  import('./dev/DevPanel').then(({ openDevPanel }) =>
    openDevPanel({
      shadows: sunShadows,
      lookChanged: worldLookChanged,
      getBiome: () => world.biome,
      isHigh: () => quality === 'high',
      setShadows: (mode) => setShadowMode(mode),
      rebake: rebakeShadows,
      getShadowMode: () => shadowMode,
      perf,
      setQuality: (q) => setQuality(q, true),
      getQuality: () => quality,
      setResScale: (v) => {
        resScale = v;
        resize();
      },
      setGlow,
      getGlow: () => glowSetting,
      setOutlines: (on) =>
        [scene, base.scene].forEach((root) =>
          root.traverse((o) => {
            if (o.userData.isOutline) o.visible = on;
          }),
        ),
      setProps: (on) => world.setProps(on),
      setHealthBars: (on) => (healthBars.enabled = on),
      setCameraDistance: (d) => {
        rig.setDistance(d);
        enemies.cullDistance = 130 * Math.max(1, d); // so enemies don't pop in at the edges
      },
      skipTo: (planet, boss) => {
        const go = () => run.skipToPlanet(planet, boss);
        if (mode === 'run' && !run.training) {
          if (menuPaused) closePause();
          go();
          return;
        }
        // At the station (or in training): start a sortie, then jump.
        coach.stop();
        ship.setDesign(save.ship);
        setMode('run');
        tutorialPending = false;
        run.start();
        go();
      },
      battleArena: () => {
        if (menuPaused) closePause();
        input.releaseAll();
        runUI.fade(() => {
          coach.stop();
          ship.setDesign(save.ship);
          setMode('run');
          tutorialPending = false;
          run.startArena(world.biome === 'desert' || world.biome === 'ice' ? world.biome : 'jungle');
        });
      },
      restartMission: () => {
        // The snapshot from when the current (or last) mission began: taken before run.start()
        // below, which would replace it with the new sortie's first mission.
        const snap = run.missionSnapshot;
        if (!snap) {
          hud.show('NO MISSION TO RESTART YET', 1.6);
          return;
        }
        if (mode === 'run' && !run.training) {
          if (menuPaused) closePause();
          run.restartMission(snap);
          return;
        }
        // Back at the station (shot down and returned) or in training: start a sortie, then jump.
        coach.stop();
        ship.setDesign(save.ship);
        setMode('run');
        tutorialPending = false;
        run.start();
        run.restartMission(snap);
      },
      setArmor: (amount) => {
        if (mode !== 'run' || !ship.alive) return null;
        ship.armor = Math.max(1, Math.min(ship.stats.maxArmor, Math.round(amount)));
        hud.show(`ARMOR ${Math.round(ship.armor)}/${Math.round(ship.stats.maxArmor)}`, 1.2);
        return ship.armor;
      },
      powerUps: (kind) => {
        if (mode !== 'run') return;
        if (menuPaused) closePause();
        run.devPowerUps(kind);
      },
      editControls: () => {
        const was = menuPaused;
        menuPaused = true; // hold the world still while the buttons are moved
        input.releaseAll();
        openControlLayoutEditor(() => {
          menuPaused = was;
          input.releaseAll();
        });
      },
      resetProgress: () => {
        save.salvage = 0;
        save.perks = {};
        writeSave(save);
        base.refreshSalvage();
        hud.show('SALVAGE & UPGRADES RESET', 1.6);
      },
    }),
  );
}
if (devModeOn()) showDevPanel(true);

// ---------- Sound on/off button (top of the screen, at the base and in sorties) ----------
$('hud').insertAdjacentHTML('beforeend', '<button id="btn-sound" aria-label="Sound on or off"></button>');
const soundBtn = $('btn-sound');
const showSound = () => {
  soundBtn.textContent = audio.volumes.muted ? '🔇' : '🔊';
  soundBtn.classList.toggle('off', audio.volumes.muted);
};
showSound();
// Browsers only allow sound after a tap, so the game opens on TAP TO START: that tap starts the
// music straight away. The speaker pulses if sound still isn't running.
// (Not after a reload for a new build on the way back from a sortie: that lands straight at the station.)
const returnNote = takeReturnNote();
if (!new URLSearchParams(location.search).has('debug') && !returnNote) {
  document.body.insertAdjacentHTML('beforeend', '<div id="tap-start"><b>STAR ROTOR</b><span>TAP TO START</span></div>');
  const tap = $('tap-start');
  const go = (e: Event) => {
    e.stopPropagation();
    tap.classList.add('gone');
    window.setTimeout(() => tap.remove(), 500);
  };
  tap.addEventListener('pointerup', go);
  tap.addEventListener('pointerdown', (e) => e.stopPropagation());
}
window.setInterval(() => soundBtn.classList.toggle('waiting', !audio.volumes.muted && audio.status !== 'playing'), 1000);
soundBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  audio.setVolumes({ muted: !audio.volumes.muted });
  showSound();
  audio.play('uiTap');
});

applySavedControlLayout(); // a layout saved from the dev panel's editor

// ---------- Pause menu ----------
const pauseMenu = new PauseMenu($('hud'));
let menuPaused = false;

// ---------- Flight tutorial ----------
const tutorial = new Tutorial($('hud'));
let tutorialPending = false;
// Flight training's step-by-step coach, and leaving training.
const coach = new TrainingCoach($('hud'));
coach.onStep = (_i, done) => {
  if (done.includes('nova')) specialCharge = 1; // charged up, so you can try it
};
// A new training step pauses the game while it's open; minimizing it carries on.
coach.onHold = (on) => {
  menuPaused = on;
  input.releaseAll();
};
coach.onExit = () => {
  if (!run.training) return;
  input.releaseAll();
  runUI.fade(() => {
    coach.stop();
    run.exitTraining();
    goToBase('landed');
  });
};
// Always at the base, near the action (LAUNCH) button: offer the tutorial again.
$('hud').insertAdjacentHTML('beforeend', '<button id="btn-tutorial">FLIGHT TUTORIAL</button>');
const tutorialBtn = $('btn-tutorial');
$('hud').insertAdjacentHTML('beforeend', `<div id="hard-badge">☠ HARD MODE x${HARD_MODE}</div>`);
const hardBadge = $('hard-badge');
tutorialBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  base.offerTutorial(false);
});
function openPause(): void {
  if (mode === 'base') {
    // At the station: settings (sound, UI size, the dev panel switch) and your ship's stats.
    if (menuPaused || base.busyLaunching) return;
    menuPaused = true;
    input.releaseAll();
    audio.play('uiConfirm');
    const st = stationStats();
    pauseMenu.show({
      atBase: true,
      stats: st,
      armor: st.maxArmor,
      ship: save.ship,
      levels: new Map(),
      perks: PERKS.map((p) => [p.name, save.perks[p.id] ?? 0, p.costs.length]),
      objective: ['AT THE STATION'],
      contract: save.contracts.active ? { title: save.contracts.active.title, sector: save.contracts.active.sector, status: '' } : null,
    });
    return;
  }
  if (mode !== 'run' || paused || menuPaused || run.phase === 'over' || run.phase === 'transition') return;
  menuPaused = true;
  input.releaseAll();
  audio.play('uiConfirm');
  const r = run;
  const active = save.contracts.active;
  pauseMenu.show({
    training: r.training,
    stats: r.stats,
    armor: ship.armor,
    ship: save.ship,
    levels: r.levels,
    perks: PERKS.map((p) => [p.name, save.perks[p.id] ?? 0, p.costs.length]),
    objective: [...r.objective().split('\n').filter((l) => !l.startsWith('◆')), `LEVEL SEED ${r.seed}`], // the contract gets its own line
    contract: active ? { title: active.title, sector: active.sector, status: contracts.objectiveLine(r.sector)?.replace('◆ ', '') ?? '' } : null,
  });
}
function closePause(): void {
  menuPaused = false;
  audio.play('uiTap');
  pauseMenu.hide();
  input.releaseAll();
}
pauseMenu.pauseButton.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  openPause();
});
pauseMenu.onResume = closePause;
// Return to base from the pause menu (in training: leave training).
pauseMenu.onReturnToBase = () => {
  closePause();
  if (run.training) coach.onExit?.();
  else run.returnToBase();
};
pauseMenu.onDevToggle = (on) => showDevPanel(on);
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (menuPaused) closePause();
    else openPause();
  }
});
// Leaving the app (switching apps, locking the phone) pauses a sortie.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) openPause();
});
composer.addPass(new OutputPass());

// ---------- Hit-stop: freeze for a split second on big impacts (Hades does this a lot) ----------
let hitStop = 0;
// Longest frame step. `?dtmax=0.3` (testing only) lets very slow test browsers keep real time.
const MAX_DT = Number(new URLSearchParams(location.search).get('dtmax')) || 1 / 20;
const freeze = (seconds: number) => (hitStop = Math.max(hitStop, seconds));

const input = new Input({
  hud: $('hud'),
  stickZone: $('stick-zone'),
  stickBase: $('stick-base'),
  stickKnob: $('stick-knob'),
  buttons: {
    gun: $('btn-gun'),
    missile: $('btn-missile'),
    special: $('btn-special'),
    dash: $('dash-hit'),
  },
});

// ---------- Events ----------
// Ramjet upgrade: each dash damages every enemy it passes through, once.
const rammed = new Set<object>();
ship.onBoost = () => {
  rammed.clear();
  rig.kick(12, 0.6);
  input.vibrate(30);
  effects.boostBurst(ship.root.position);
  audio.play('boost');
  coach.notify('boost');
  fireBoostCharge();
};
ship.onRoll = (dir) => {
  rammed.clear();
  audio.play('roll', { pan: dir * 0.5 });
  coach.notify('roll');
  fireBoostCharge();
  rig.kick(6, 0.4);
  input.vibrate(18);
};
ship.onFullCharge = () => {
  input.vibrate(15);
  audio.play('chargeFull');
};
ship.onMissileEmpty = () => {
  hud.missileEmpty();
  input.vibrate(8);
  audio.play('missileEmpty');
};
/** The enemy a missile would lock onto right now (closest one near the aim line, within range). */
function missileLock(charge: number, heading: number) {
  const p = ship.root.position;
  return enemies.findInCone(p.x, p.z, heading, missileRange(charge) + MISSILE_LOCK_REACH, MISSILE_LOCK_ANGLE);
}

ship.onMissile = (charge, heading) => {
  coach.notify('missile');
  const p = ship.root.position;
  if (ship.stats.secondary === 'swarm') {
    // Swarm Rockets: a volley of small homing rockets, one per nearby target (more with charge).
    const count = 3 + Math.round(charge * 3) + ship.stats.swarmBonus;
    const range = missileRange(charge) + 12;
    const targets = enemies.nearest(p.x, p.z, range, count);
    for (let i = 0; i < count; i++) {
      const t = targets.length ? targets[i % targets.length] : null;
      const spread = heading + (i - (count - 1) / 2) * 0.22;
      missiles.fire(p, spread, 0.12 + charge * 0.2, t, 'swarm');
    }
  } else if (ship.stats.secondary === 'bomb') {
    // Siege Bomb (Atlas): lobbed high onto the ground where you aim (or where the locked enemy is).
    missiles.fire(p, heading, charge, missileLock(charge, heading), 'bomb');
  } else {
    const kind = ship.stats.secondary === 'cluster' ? 'cluster' : 'missile';
    missiles.fire(p, heading, charge, missileLock(charge, heading), kind);
  }
  rig.kick(1 + charge * 2, 0.15);
  audio.play('missile', { pitch: 1.15 - charge * 0.3 });
};
ship.onHit = () => {
  freeze(0.05);
  hud.flashDamage();
  rig.kick(0, 0.6);
  input.vibrate(40);
  audio.play('playerHit');
};
ship.onSecondWind = () => {
  // Rook's Second Wind: a flash and a shockwave instead of going down.
  freeze(0.25);
  const p = ship.root.position;
  effects.burst(p, 14, '#7dff9a');
  rig.kick(2, 1);
  input.vibrate(120);
  audio.play('repair');
  hud.flashHeal();
  hud.show('SECOND WIND', 2);
};
ship.onDeath = () => {
  freeze(0.18);
  const p = ship.root.position;
  effects.explosion(p, 7, world.heightAt(p.x, p.z));
  rig.kick(4, 2);
  input.vibrate(200);
  audio.play('shipDown');
  audio.setEngine(0);
  hud.show('SHIP DOWN');
  run.onDeath();
};
pickups.onCollect = (heal) => {
  ship.heal(heal);
  hud.flashHeal();
  input.vibrate(25);
  audio.play('heal');
};

/** Siege Bomb blast: this much wider and stronger than a missile's. */
const SIEGE_BOMB_RADIUS = 1.7;
const SIEGE_BOMB_DAMAGE = 1.5;
missiles.onExplode = (pos, power) => {
  freeze(0.03 + power * 0.04);
  const st = ship.stats;
  const swarm = st.secondary === 'swarm';
  const bomb = st.secondary === 'bomb';
  // Siege Bombs (Atlas): a much bigger, harder blast.
  const dmg = missileDamage(power) * st.missileDamageMul * (swarm ? 0.6 : bomb ? SIEGE_BOMB_DAMAGE : 1);
  const radius = missileBlastRadius(power) * st.missileRadiusMul * (bomb ? SIEGE_BOMB_RADIUS : 1);
  enemies.damageAt(pos, radius, dmg, (t, amt) => combat.hit(t, amt, 'missile'));
  combat.blastReach(pos, radius);
  if (bomb) effects.burst(pos, radius, '#ffb648');
  // Cluster Bomb: the blast throws out 5 bomblets that go off a moment later.
  if (st.secondary === 'cluster') {
    const spreadR = missileBlastRadius(power) * st.missileRadiusMul * 1.7;
    const n = st.clusterBomblets;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.8;
      const r = spreadR * (0.55 + Math.random() * 0.45);
      const b = { x: pos.x + Math.cos(a) * r, y: pos.y, z: pos.z + Math.sin(a) * r, t: 0.2 + Math.random() * 0.25 };
      bomblets.push(b);
      // You see each bomblet thrown out of the blast, spinning, before it goes off.
      bombletPos.set(b.x, b.y, b.z);
      effects.bombletToss(pos, bombletPos, b.t);
    }
  }
  rig.kick(0, 0.5 + power * 0.9);
  input.vibrate(25 + Math.round(power * 30));
  audio.play('explosionBig', { volume: swarm ? 0.45 : 0.6 + power * 0.4, pitch: 1.2 - power * 0.3 });
};
enemies.onKill = (kind, pos, enemy) => {
  run.onKill(kind, enemy);
  coach.notify('kill');
  combat.onKill(enemy, pos, world.heightAt(pos.x, pos.z));
  // Sometimes a wreck drops a healing orb that floats up to flying height.
  const healDrops = TUNING.enemies.healDrops * (run.inBonusRound ? BONUS_HEAL_DROPS : 1);
  if (Math.random() < enemy.dropChance * healDrops + ship.stats.dropBonus) {
    enemies.projectToPlane(pos, pickupTarget);
    // Wrecks can fall outside the arena's edge: the orb floats back in where the ship can reach it.
    const reach = pullInside(world.shape, pickupTarget.x, pickupTarget.z, 8);
    pickupTarget.x = reach.x;
    pickupTarget.z = reach.z;
    pickups.drop(pos, pickupTarget);
  }
  const big = kind !== 'drone';
  audio.play(big ? 'explosionBig' : 'explosionSmall');
  freeze(big ? 0.08 : 0.05);
  rig.kick(0, big ? 1 : 0.6);
  input.vibrate(30);
};

// ---------- Machine gun ----------
let gunTimer = 0;
let barrel = 0;
const muzzlePos = new THREE.Vector3();
const visualPos = new THREE.Vector3();
const bulletDir = new THREE.Vector3();
const cameraPos = new THREE.Vector3();

function updateGun(dt: number): void {
  const st = ship.stats;
  const weapon = st.primary;
  // Each gun fires at its own pace: machine gun fast, scatter and rail slower but heavier.
  const rate = st.gunRate * (weapon === 'scatter' ? 0.36 : weapon === 'rail' ? 0.2 : 1);
  gunTimer -= dt;
  if (!ship.isFiring || gunTimer > 0) return;
  gunTimer += 1 / rate;
  if (gunTimer < 0) gunTimer = 0;

  ship.getMuzzle(barrel, muzzlePos);
  ship.flashMuzzle(barrel);
  barrel = 1 - barrel;
  audio.play(weapon === 'machinegun' ? 'gun' : weapon);

  // Bullets always fly level. Aim assist turns them toward where an enemy appears on screen;
  // hits are judged on screen too (see Bullets.update), so towers below can still be hit.
  const p = ship.root.position;
  let angle = ship.heading;
  const target = enemies.findInCone(p.x, p.z, ship.heading, AIM_ASSIST_RANGE, AIM_ASSIST_ANGLE);
  if (target) {
    const v = enemies.visualPosition(target, visualPos);
    angle = Math.atan2(-(v.x - muzzlePos.x), -(v.z - muzzlePos.z));
  }
  const pool = guns[weapon];
  const fire = (a: number, damage: number) =>
    pool.fire(muzzlePos, bulletDir.set(-Math.sin(a), 0, -Math.cos(a)), damage, ship.velocity);

  if (weapon === 'scatter') {
    // A cone of pellets; Split Shot adds two more per level.
    const pellets = st.scatterPellets + st.gunSideShots * 2;
    for (let i = 0; i < pellets; i++) {
      const k = pellets === 1 ? 0 : i / (pellets - 1) - 0.5;
      fire(angle + k * 0.56 + (Math.random() - 0.5) * 0.05, st.gunDamage * 0.85);
    }
    rig.kick(0, 0.12);
    return;
  }
  // Split Shot adds bullets fanned out to each side; with it, each bullet does 60% damage
  // (3 bullets = 1.8× in all, 5 = 3×).
  const split = st.gunSideShots > 0 ? SPLIT_SHOT_DAMAGE : 1;
  const damage = (weapon === 'rail' ? st.gunDamage * st.railDamageMul : st.gunDamage) * split;
  angle += weapon === 'rail' ? 0 : (Math.random() - 0.5) * GUN_SPREAD * 2;
  for (let i = -st.gunSideShots; i <= st.gunSideShots; i++) fire(angle + i * SIDE_SHOT_ANGLE, damage);
  if (weapon === 'rail') rig.kick(0, 0.2);
}

/** Nova: a shockwave around the ship that damages everything nearby and wipes out enemy shots. */
/**
 * Boost charges (Armory): every boost and barrel roll sends out a ring that freezes, burns or
 * zaps the enemies around the ship. Bosses are only chilled (frozen solid would stall them).
 */
/** Boost charge rings: a bit bigger than the Nova (26), so they actually catch enemies. */
const BURST_RADIUS = 27.5;
/**
 * What a burst hits each enemy for: half a fully charged missile (scaled by missile damage
 * upgrades), since landing dashes is harder than shooting.
 */
const BURST_DAMAGE = 60;
const BURST_COLORS = { frost: '#8fe6ff', flame: '#ff8a3d', arc: '#9fb8ff' } as const;
const burstPos = new THREE.Vector3();
function fireBoostCharge(): void {
  const st = ship.stats;
  if (st.boostCharge === 'none' || !ship.alive) return;
  const lv = st.boostChargeLevel;
  const p = ship.root.position;
  const radius = BURST_RADIUS * (1 + 0.15 * (lv - 1));
  if (st.boostCharge === 'arc') {
    // Lightning to the nearest few enemies.
    const targets = enemies.nearest(p.x, p.z, radius * 1.6, 3 + lv);
    for (const t of targets) {
      burstPos.copy(t.root.position);
      burstPos.y = p.y;
      effects.lightning(p, burstPos, BURST_COLORS.arc);
      combat.hit(t, (BURST_DAMAGE + 15 * (lv - 1)) * st.missileDamageMul, 'arc');
    }
    effects.burst(p, radius, BURST_COLORS.arc);
  } else {
    const frost = st.boostCharge === 'frost';
    enemies.forEachNear(p.x, p.z, radius, (e) => {
      const boss = e.species === 'boss' || e.species === 'bosspart';
      if (frost) {
        if (boss) e.chill(2, lv);
        else e.freeze(1.2 + 0.6 * (lv - 1), lv);
      } else e.ignite(8 + 5 * (lv - 1), 3, lv);
      combat.hit(e, BURST_DAMAGE * st.missileDamageMul, 'burst');
    });
    effects.burst(p, radius, BURST_COLORS[st.boostCharge]);
  }
  audio.play('nova', { volume: 0.35, pitch: 1.5 });
}

function fireNova(): void {
  const p = ship.root.position;
  const radius = NOVA_RADIUS * ship.stats.novaRadiusMul;
  specialCharge = 0;
  coach.notify('nova');
  ship.invulnerable = Math.max(ship.invulnerable, 0.6);
  enemyShots.clear();
  mortars.clear();
  enemies.damageAt(p, radius, NOVA_DAMAGE, (t, amt) => combat.hit(t, amt, 'nova'));
  effects.nova(p, radius);
  audio.play('nova');
  freeze(0.1);
  rig.kick(10, 1.4);
  input.vibrate(80);
}

// ---------- Resize & fullscreen ----------
let resScale = 1; // dev panel: render resolution multiplier
function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  // Phones have very dense screens; capping the pixel ratio keeps the frame rate up.
  const ratio = Math.min(window.devicePixelRatio, quality === 'high' ? 1.75 : 1.25) * resScale;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h);
  composer.setPixelRatio(ratio);
  composer.setSize(w, h);
  bloom.setSize(w * ratio * bloomScale, h * ratio * bloomScale);
  rig.setAspect(w / h);
  base.setAspect(w / h);
}

function setQuality(q: Quality, remember: boolean): void {
  quality = q;
  applyShadows(); // live shadows on HIGH only; baked ones cost almost nothing, so they stay on LOW
  applyGlow();
  if (remember) {
    qualityChosen = true;
    try {
      localStorage.setItem(QUALITY_KEY, q);
    } catch {
      /* private mode — fine */
    }
  }
  resize();
}
window.addEventListener('resize', resize);
resize();
applyGlow();

// On Android, the first touch goes fullscreen and locks landscape.
// (iPhone Safari doesn't allow this; use "Add to Home Screen" there instead.)
if (window.matchMedia('(pointer: coarse)').matches) {
  window.addEventListener(
    'pointerdown',
    async () => {
      try {
        if (document.fullscreenEnabled && !document.fullscreenElement) {
          await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        }
        const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        await orientation.lock?.('landscape');
      } catch {
        /* not supported on this device — that's fine */
      }
    },
    { once: true },
  );
}

// ---------- Main loop ----------
const fpsEl = $('fps');
fpsEl.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  setQuality(quality === 'high' ? 'low' : 'high', true);
  hud.show(quality === 'high' ? 'QUALITY: HIGH' : 'QUALITY: LOW', 1.2);
});
const enginePos = new THREE.Vector3();
let perfTime = 0;
let perfFrames = 0;
let elapsed = 0;
const dashCdArc = $('dash-cd');
const specialBtn = $('btn-special');
const aimLead = new THREE.Vector2();
const camTarget = new THREE.Vector3();
let frames = 0;
let fpsTimer = 0;
let last = performance.now();

let wasCharging = false;
let lastLock: unknown = null;
let wasDucked = false;

/** One step of the sortie's game logic (movement, enemies, shots, effects). */
function simulate(dt: number): void {
  // The tutorial waits for the mission title to clear, then runs with the game paused.
  if (tutorialPending && run.phase === 'fight') {
    tutorialPending = false;
    menuPaused = true;
    hud.hideMessage();
    input.releaseAll();
    tutorial.start(() => {
      menuPaused = false;
      input.releaseAll();
      coach.startSteps(); // in training: now try each control
    });
  }
  // The mission title is up: only its countdown runs; the world holds still underneath it.
  if (run.frozen && !paused && !menuPaused) {
    run.update(dt);
    dt = 0;
    ship.update(0, input, world);
    enemies.update(0, ship, enemyShots, mortars, rig.camera);
    effects.update(0, rig.lookTarget);
    return;
  }
  if (paused || menuPaused) dt = 0; // upgrade screen or pause menu is open: the world holds still

  if (!paused && !menuPaused) {
    if (ship.alive) chargeNova(dt);
    ship.update(dt, input, world);
    run.update(dt);
    if (coach.active && ship.alive) coach.update(ship.root.position.x, ship.root.position.z);
    updateGun(dt);
  }
  // Ramjet: damage enemies the ship dashes through.
  if (ship.isDashing && ship.stats.ramDamage > 0) {
    const p = ship.root.position;
    enemies.forEachNear(p.x, p.z, 3, (e) => {
      if (rammed.has(e)) return;
      rammed.add(e);
      combat.hit(e, ship.stats.ramDamage, 'ram');
      effects.spark(e.root.position, '#6ff7ff', 2);
    });
  }
  missiles.radiusMul = ship.stats.missileRadiusMul * (ship.stats.secondary === 'bomb' ? SIEGE_BOMB_RADIUS : 1);
  combat.update(dt, ship.root.position);
  // Nova button.
  if (input.consumePress('special') && ship.alive && !paused && !menuPaused) {
    if (specialCharge >= 1) fireNova();
    else input.vibrate(8);
  }
  // Cluster bomblets.
  for (let i = bomblets.length - 1; i >= 0; i--) {
    const bm = bomblets[i];
    bm.t -= dt;
    if (bm.t > 0) continue;
    bomblets.splice(i, 1);
    const st = ship.stats;
    bombletPos.set(bm.x, bm.y, bm.z);
    effects.missileExplosion(bombletPos, 2.8 * st.missileRadiusMul, 'bomblet');
    enemies.damageAt(bombletPos, 3.5 * st.missileRadiusMul, 22 * st.missileDamageMul, (t, amt) => combat.hit(t, amt, 'bomblet'));
    combat.blastReach(bombletPos, 3.5 * st.missileRadiusMul);
    rig.kick(0, 0.2);
    audio.play('explosionSmall', { volume: 0.6 });
  }
  pickups.healMul = ship.stats.healMul;
  enemies.update(dt, ship, enemyShots, mortars, rig.camera);
  healthBars.update(enemies.enemies, rig.camera);
  mortars.update(dt, ship, (x, z) => world.heightAt(x, z));
  cameraPos.setFromMatrixPosition(rig.camera.matrixWorld);
  for (const g of allGuns) g.update(dt, enemies.enemies, (x, z) => world.heightAt(x, z), cameraPos);
  enemyShots.update(dt, ship, cameraPos.setFromMatrixPosition(rig.camera.matrixWorld));
  pickups.update(dt, ship);
  // Bullets and missiles take their element's colours (orange by default; cryo blue, etc.).
  setGunElement(roundsElement(ship.stats) ?? 'fire');
  missiles.setElement(warheadsElement(ship.stats) ?? 'fire');
  missiles.update(dt, enemies.enemies, cameraPos.setFromMatrixPosition(rig.camera.matrixWorld));
  if (ship.isBoosting && ship.alive) {
    for (let i = 0; i < 2; i++) effects.trail(ship.getEngine(i, enginePos));
  }
  effects.update(dt, rig.lookTarget);
  const lock = ship.isCharging ? missileLock(ship.charge, ship.aimHeading) : null;
  aim.update(dt, ship, lock);
  // Sounds: starting a charge, and each new lock-on.
  if (ship.isCharging && !wasCharging) audio.play('charge');
  wasCharging = ship.isCharging;
  if (lock && lock !== lastLock) audio.play('lock');
  lastLock = lock;
  world.update(dt);
}

let frameStart = 0;
renderer.setAnimationLoop((now: number) => {
  frameStart = performance.now();
  const realDt = Math.min((now - last) / 1000, MAX_DT); // clamp so a hiccup doesn't teleport the ship
  last = now;
  elapsed += realDt;

  // Hit-stop: the world pauses for a moment, but the screen keeps rendering.
  let dt = realDt;
  if (hitStop > 0) {
    hitStop -= realDt;
    dt = realDt * 0.05;
  }

  if (mode === 'base') {
    base.update(realDt, input);
    const label = base.actionLabel;
    if (gunBtn.textContent !== (label ?? 'USE')) gunBtn.textContent = label ?? 'USE';
    gunBtn.classList.toggle('idle', label === null);
    tutorialBtn.classList.toggle('show', label === 'LAUNCH'); // only beside the ship
    hardBadge.classList.toggle('show', save.hardMode); // hard mode on: a badge by the launch button
    present(realDt);
    return;
  }

  // Very slow test browsers (`?dtmax=`) run the game logic in small steps per frame, so fast
  // things still collide properly; normal play is always one step per frame.
  const steps = MAX_DT > 1 / 20 ? Math.max(1, Math.ceil(dt / (1 / 30))) : 1;
  for (let i = 0; i < steps; i++) simulate(dt / steps);
  if (paused || menuPaused) dt = 0;

  // While charging a missile, lean the camera toward the target so it stays on screen.
  if (ship.isCharging) {
    const r = missileRange(ship.charge) * 0.4;
    aimLead.set(-Math.sin(ship.aimHeading) * r, -Math.cos(ship.aimHeading) * r);
  } else {
    aimLead.set(0, 0);
  }
  rig.update(dt, run.cameraTarget(ship.root.position, camTarget), ship.velocity, aimLead);
  sunShadows.follow(rig.lookTarget.x, rig.lookTarget.z);

  // The sweep shows the next charge coming back only once every boost charge is spent.
  // The ring's dark sweep shows the next dash charge coming back once every charge is spent.
  const dashCd = (ship.boostStock > 0 ? 0 : ship.boostCooldown / ship.stats.boostCooldown).toFixed(3);
  if (dashCdArc.dataset.cd !== dashCd) {
    dashCdArc.dataset.cd = dashCd;
    dashCdArc.style.strokeDasharray = `${dashCd} 1`;
  }
  // Dash charge pips, like the missiles': empty when spent, filling up as each comes back.
  const dashMax = ship.stats.boostCharges;
  const dashFill = ship.boostStock < dashMax && ship.stats.boostCooldown > 0 ? 1 - ship.boostCooldown / ship.stats.boostCooldown : 0;
  hud.setDashCharges(ship.boostStock, Math.max(0, Math.min(1, dashFill)), dashMax);
  hud.setArmor(ship.armor, ship.stats.maxArmor);
  hud.setPoisoned(ship.poisonTime > 0);
  syncArenaPanel();
  hud.setMissiles(ship.missiles, ship.missileRecharge, ship.stats.missileMax);
  hud.setLoadout(run.levels, run.stats, run.loadoutVersion);
  hud.setSalvage(run.salvage);
  hud.setScore(run.score);
  specialBtn.style.setProperty('--charge', String(specialCharge));
  specialBtn.classList.toggle('ready', specialCharge >= 1);
  hud.setObjective(run.objective());
  hud.setShipFull(run.phase === 'fight' && !!run.mission?.full);
  run.blips(blips);
  radar.draw(ship.root.position.x, ship.root.position.z, ship.heading, blips, elapsed, { outline: run.shape.outline });
  hud.update(dt);

  // Engine hum rises with speed; music muffles while a menu or power-up choice is open.
  const top = TUNING.ship.maxSpeed * ship.stats.speedMul;
  audio.setEngine(ship.alive && !paused && !menuPaused ? 0.15 + 0.85 * Math.min(1, Math.hypot(ship.velocity.x, ship.velocity.y) / top) : 0, ship.isBoosting);
  const ducked = paused || menuPaused;
  if (ducked !== wasDucked) audio.setDucked((wasDucked = ducked));

  present(realDt);
});

/** Numbers for the dev panel's Performance section. */
const perf = { fps: 0, frameMs: 0, cpuMs: 0, drawCalls: 0, triangles: 0, bakeMs: 0 };
let perfCpu = 0;
let perfCount = 0;
let perfAcc = 0;
renderer.info.autoReset = false; // count every pass of a frame (shadows, scene, glow) together

/** Draw the frame (base or sortie), then housekeeping: input, fps readout, auto quality. */
let vignetteKey = '';
/**
 * Glow and vignette for what's on screen: the planet's look in a sortie, the jungle's at the
 * station. Cheap enough to run every frame.
 */
function applyScreenLook(): void {
  const L = PLANET_LOOKS[mode === 'run' ? world.biome : 'jungle'];
  bloom.strength = L.glowStrength;
  bloom.radius = L.glowSpread;
  bloom.threshold = L.glowThreshold;
  halos.strength = L.haloStrength;
  const key = `${L.vignette}|${L.vignetteSize}`;
  if (key !== vignetteKey) {
    vignetteKey = key;
    const root = document.documentElement.style;
    root.setProperty('--vig', String(L.vignette));
    root.setProperty('--vig-size', `${L.vignetteSize}%`);
  }
}

function present(realDt: number): void {
  // Bloom needs the post-processing chain; halos and no glow draw straight to the screen.
  const g = glowMode();
  halos.update(realDt);
  applyScreenLook();
  if (g === 'full' || g === 'light') composer.render(realDt);
  else if (mode === 'base') renderer.render(base.scene, base.camera);
  else renderer.render(scene, rig.camera);
  input.endFrame();
  perf.drawCalls = renderer.info.render.calls;
  perf.triangles = renderer.info.render.triangles;
  renderer.info.reset();
  perfCpu += performance.now() - frameStart;
  perfAcc += realDt;
  perfCount++;
  if (perfAcc >= 0.5) {
    perf.fps = Math.round(perfCount / perfAcc);
    perf.frameMs = +((perfAcc / perfCount) * 1000).toFixed(1);
    perf.cpuMs = +(perfCpu / perfCount).toFixed(1);
    perf.bakeMs = Math.round(baker.lastBakeMs);
    perfAcc = perfCpu = perfCount = 0;
  }

  frames++;
  fpsTimer += realDt;
  if (fpsTimer >= 0.5) {
    fpsEl.textContent = `${Math.round(frames / fpsTimer)} fps · ${quality.toUpperCase()} · v${BUILD.slice(4)}`;
    frames = 0;
    fpsTimer = 0;
  }

  // Auto quality: after a few seconds of warm-up, if HIGH averages under 45 fps, drop to LOW.
  if (!qualityChosen && quality === 'high' && elapsed > 3) {
    perfTime += realDt;
    perfFrames++;
    if (perfTime >= 3) {
      if (perfFrames / perfTime < 45) setQuality('low', false);
      qualityChosen = true;
    }
  }
}

// Controls and HUD keep the same size relative to the screen on every device (and the player's
// UI SIZE setting). Everything in the HUD exists by now.
setupUiScale($('hud'));

// ---------- Battle arena (dev): its spawn panel on the right, only while in the arena ----------
let arenaPanel: import('./dev/ArenaPanel').ArenaPanel | null = null;
let arenaPanelLoading = false;
let arenaShown = false;
function syncArenaPanel(): void {
  const want = mode === 'run' && run.training && run.arenaMode;
  if (want === arenaShown) return;
  if (want && !arenaPanel) {
    if (!arenaPanelLoading) {
      arenaPanelLoading = true;
      void import('./dev/ArenaPanel').then(({ ArenaPanel }) => {
        arenaPanel = new ArenaPanel({
          planet: () => run.arenaPlanet,
          setPlanet: (p) => runUI.fade(() => run.startArena(p)),
          spawn: (what, count) => run.arenaSpawn(what, count),
          clear: () => run.arenaClear(),
          setInvincible: (on) => (run.arenaGod = on),
        });
      });
    }
    return; // shown on a later frame, once loaded
  }
  arenaShown = want;
  arenaPanel?.show(want);
}

// Go! Start at the station (or straight into a sortie with ?sortie, handy for testing).
if (new URLSearchParams(location.search).has('sortie')) {
  setMode('run');
  run.start();
} else if (new URLSearchParams(location.search).has('training')) {
  setMode('run');
  tutorialPending = !new URLSearchParams(location.search).has('notips');
  run.startTraining();
  coach.begin();
  if (!tutorialPending) window.setTimeout(() => coach.startSteps(), 3000);
} else if (returnNote) {
  goToBase('landed');
  // Once the page has finished loading and the station is on screen, the tally ticks up.
  const tally = () => window.setTimeout(() => base.celebrateRun(returnNote.firstWin), 400);
  if (document.readyState === 'complete') tally();
  else window.addEventListener('load', tally, { once: true });
} else {
  goToBase();
}

// Load newer builds automatically (at the station, never mid-sortie).
startUpdater(() => mode === 'base' && !base.busyLaunching);
