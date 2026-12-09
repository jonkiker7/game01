import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CameraRig } from './game/CameraRig';
import { Effects } from './game/Effects';
import { type FxElement, PRIMARY_LOOKS, setGunElement, showFlash } from './game/GunFx';
import { addOutlines, glow, toon } from './game/materials';
import { MissileSystem } from './game/Missiles';
import type { MissileKind } from './game/MissileModel';
import { BULLET_STYLES, Bullets, type Hittable } from './game/Projectiles';
import { HOVER_HEIGHT } from './game/Ship';
import { buildShipDesign } from './game/ShipDesigns';
import type { World } from './game/World';

/**
 * Weapon effects preview (vfx.html): the ship hovering over plain ground, firing its machine
 * gun and missiles at three drifting targets, with the game's camera angle, bloom and effect
 * code. For judging the effects without playing a mission.
 *
 * Buttons: ground colour, gun type (machine gun, scatter, rail), element (fire, cryo, plasma, arc), gun and missiles on/off, slow motion, pause. `?manual` stops the clock so a test script can
 * step frames with `window.__vfx.step(dt, frames)`.
 */

const GROUNDS: Record<string, string> = { desert: '#d98c6a', jungle: '#6f9a3e', ice: '#cfe4ef', night: '#2b2140' };
const GUN_RATE = 11; // bullets per second (the default machine gun)
const SPREAD = 0.03;
const MUZZLE_FLASH_TIME = 0.1; // as in Ship.ts

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight('#e4fff6', '#3b2350', 1.1));
const sun = new THREE.DirectionalLight('#fff1d6', 2.3);
sun.position.set(-40, 60, 25);
scene.add(sun);

const groundMat = new THREE.MeshBasicMaterial({ color: GROUNDS.desert });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), groundMat);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
// A few rocks so motion and depth read.
const rockMat = toon('#8a4f3c');
for (let i = 0; i < 40; i++) {
  const r = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + Math.random() * 2, 0), rockMat);
  r.position.set((Math.random() - 0.5) * 120, 0.5, -Math.random() * 120 + 30);
  scene.add(r);
}
const groundY = () => 0;

// The ship, as in the game (Manta, scaled like Ship.ts).
const ship = new THREE.Group();
ship.scale.setScalar(0.85);
ship.position.set(0, HOVER_HEIGHT, 0);
const parts = buildShipDesign('b', ship, glow('#6ff7ff'));
addOutlines(ship);
scene.add(ship);

// Targets: dark drones drifting side to side ahead of the ship.
class Target implements Hittable {
  readonly root = new THREE.Group();
  readonly radius = 2.6;
  readonly hitBottom = -1.6;
  readonly hitTop = 1.6;
  readonly aimHeight = 0;
  alive = true;
  constructor(
    readonly baseX: number,
    readonly z: number,
    readonly phase: number,
  ) {
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 0), toon('#4a2a5e'));
    this.root.add(body);
    addOutlines(this.root);
    this.root.position.set(baseX, HOVER_HEIGHT, z);
    scene.add(this.root);
  }
  damage(): void {}
  update(t: number): void {
    this.root.position.x = this.baseX + Math.sin(t * 0.7 + this.phase) * 6;
    this.root.rotation.y = t;
  }
}
const targets = [new Target(-9, -34, 0), new Target(4, -44, 2), new Target(13, -30, 4)];

const effects = new Effects(scene, groundY);
type Gun = keyof typeof PRIMARY_LOOKS;
const GUNS: Gun[] = ['machinegun', 'scatter', 'rail'];
const guns = { machinegun: new Bullets(scene, effects, BULLET_STYLES.machinegun), scatter: new Bullets(scene, effects, BULLET_STYLES.scatter), rail: new Bullets(scene, effects, BULLET_STYLES.rail) };
/** Shots per second of each gun (as in the game, relative to the machine gun). */
const GUN_RATES: Record<Gun, number> = { machinegun: 1, scatter: 0.36, rail: 0.2 };
let gun: Gun = 'machinegun';
// Missiles only ask the world for the ground height.
const missiles = new MissileSystem(scene, { heightAt: groundY } as unknown as World, effects);

const rig = new CameraRig(window.innerWidth / window.innerHeight);
rig.snapTo(ship.position);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, rig.camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.4, 1.2));
composer.addPass(new OutputPass());

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  composer.setSize(w, h);
  rig.setAspect(w / h);
  rig.snapTo(ship.position);
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------------------- simulation

let time = 0;
let gunTimer = 0;
let barrel = 0;
let groundTimer = 0;
let missileTimer = 0.3;
let gunOn = true;
let missilesOn = true;
const KINDS: MissileKind[] = ['missile', 'swarm', 'cluster', 'bomb'];
let kind: MissileKind = 'missile';
/** Cluster bomblets waiting to go off (as in main.ts). */
const bomblets: { p: THREE.Vector3; t: number }[] = [];
let nextTarget = 0;
const flashLeft = [0, 0];
const muzzle = new THREE.Vector3();
const dir = new THREE.Vector3();
const camPos = new THREE.Vector3();
const tmp = new THREE.Vector3();

function step(dt: number): void {
  time += dt;
  for (const t of targets) t.update(time);

  // Machine gun: alternate barrels, aim at each target in turn.
  gunTimer -= dt;
  while (gunOn && gunTimer <= 0) {
    gunTimer += 1 / (GUN_RATE * GUN_RATES[gun]);
    parts.muzzles[barrel].getWorldPosition(muzzle);
    showFlash(parts.muzzles[barrel], PRIMARY_LOOKS[gun]);
    flashLeft[barrel] = MUZZLE_FLASH_TIME;
    barrel = 1 - barrel;
    const target = targets[Math.floor(time * 1.5) % targets.length].root.position;
    const aim = Math.atan2(-(target.x - muzzle.x), -(target.z - muzzle.z));
    const fire = (a: number) => guns[gun].fire(muzzle, dir.set(-Math.sin(a), 0, -Math.cos(a)), 1);
    if (gun === 'scatter') for (let i = 0; i < 6; i++) fire(aim + (i / 5 - 0.5) * 0.56 + (Math.random() - 0.5) * 0.05);
    else fire(aim + (gun === 'rail' ? 0 : (Math.random() - 0.5) * SPREAD * 2));
  }
  parts.muzzles.forEach((m, i) => {
    flashLeft[i] -= dt;
    m.visible = flashLeft[i] > 0;
    if (m.visible && flashLeft[i] < MUZZLE_FLASH_TIME * 0.3) m.scale.multiplyScalar(0.8);
  });
  for (const s of parts.spinners) s.obj.rotation.y += dt * 30 * s.dir;

  // Bullets that hit the ground (in the game, shots angled down at ground targets).
  groundTimer -= dt;
  if (groundTimer <= 0) {
    groundTimer = 0.12;
    effects.gunHit(tmp.set(-22 + Math.random() * 10, 0.3, -20 - Math.random() * 12), true, PRIMARY_LOOKS[gun]);
  }

  rig.camera.getWorldPosition(camPos);
  for (const g of Object.values(guns)) g.update(dt, targets, groundY, camPos);

  // A missile every so often, at the next target, with a random charge (range and blast size).
  missileTimer -= dt;
  if (missilesOn && missileTimer <= 0) {
    missileTimer = 0.9;
    const t = targets[nextTarget++ % targets.length];
    const p = t.root.position;
    const heading = Math.atan2(-(p.x - ship.position.x), -(p.z - ship.position.z));
    const charge = 0.4 + Math.random() * 0.6;
    if (kind === 'swarm') {
      for (let i = 0; i < 5; i++) missiles.fire(ship.position, heading + (i - 2) * 0.22, 0.12 + charge * 0.2, targets[(nextTarget + i) % targets.length], 'swarm');
    } else {
      missiles.fire(ship.position, heading, charge, t, kind);
    }
  }
  for (let i = bomblets.length - 1; i >= 0; i--) {
    const b = bomblets[i];
    b.t -= dt;
    if (b.t > 0) continue;
    bomblets.splice(i, 1);
    effects.missileExplosion(b.p, 2.8, 'bomblet');
  }
  missiles.update(dt, targets, camPos);
  effects.update(dt, ship.position);
}

function render(): void {
  composer.render();
}

// ---------------------------------------------------------------------------- controls

let speed = 1;
let paused = false;
const ui = document.getElementById('ui') as HTMLElement;
function button(label: string, onClick: (b: HTMLButtonElement) => void): void {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = () => onClick(b);
  ui.appendChild(b);
}
for (const [name, color] of Object.entries(GROUNDS)) button(name, () => groundMat.color.set(color));
const ELEMENTS: FxElement[] = ['fire', 'cryo', 'plasma', 'arc'];
let element = 0;
function setElement(i: number): void {
  element = i;
  setGunElement(ELEMENTS[i]);
  missiles.setElement(ELEMENTS[i]);
}
button('machinegun', (b) => {
  gun = GUNS[(GUNS.indexOf(gun) + 1) % GUNS.length];
  b.textContent = gun;
});
button('fire', (b) => {
  setElement((element + 1) % ELEMENTS.length);
  b.textContent = ELEMENTS[element];
});
button('gun', (b) => {
  gunOn = !gunOn;
  b.classList.toggle('on', !gunOn);
});
button('missiles', (b) => {
  missilesOn = !missilesOn;
  b.classList.toggle('on', !missilesOn);
});
button('slow-mo', (b) => {
  speed = speed === 1 ? 0.15 : 1;
  b.classList.toggle('on', speed !== 1);
});
button('pause', (b) => {
  paused = !paused;
  b.classList.toggle('on', paused);
});

button('missile', (b) => {
  kind = KINDS[(KINDS.indexOf(kind) + 1) % KINDS.length];
  b.textContent = kind;
});
missiles.onExplode = (pos, power) => {
  if (kind !== 'cluster') return;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.random() * 0.8;
    const r = (3.5 + 3.5 * power) * 1.7 * (0.55 + Math.random() * 0.45);
    const b = { p: new THREE.Vector3(pos.x + Math.cos(a) * r, pos.y, pos.z + Math.sin(a) * r), t: 0.2 + Math.random() * 0.25 };
    bomblets.push(b);
    effects.bombletToss(pos, b.p, b.t);
  }
};

const manual = new URLSearchParams(location.search).has('manual');
Object.assign(window, {
  __vfx: {
    /** Advance `frames` frames of `dt` seconds each, then draw. */
    step(dt: number, frames = 1) {
      for (let i = 0; i < frames; i++) step(dt);
      render();
    },
    setGun(on: boolean) {
      gunOn = on;
    },
    setMissiles(on: boolean) {
      missilesOn = on;
    },
    /** Fire one missile now, at the next target. */
    fireMissile() {
      missileTimer = 0;
      const was = missilesOn;
      missilesOn = true;
      step(0);
      missilesOn = was;
      missileTimer = 0.9;
    },
    setKind(name: MissileKind) {
      kind = name;
    },
    setGunType(name: Gun) {
      gun = name;
    },
    setElement(name: FxElement) {
      setElement(ELEMENTS.indexOf(name));
    },
    setGround(name: string) {
      groundMat.color.set(GROUNDS[name] ?? name);
    },
  },
});

let last = performance.now();
renderer.setAnimationLoop((now: number) => {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (manual) return;
  if (!paused) step(dt * speed);
  render();
});
