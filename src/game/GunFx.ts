import * as THREE from 'three';

/**
 * Gun effects: muzzle flashes, shots and hits, in a hard-edged toon style, for the machine gun,
 * Scatter Cannon and Rail Lance (each a `WeaponLook` below).
 *
 * Each gun's art is one texture sheet in public/vfx (gun_fx.png, scatter_fx.png, rail_fx.png),
 * rendered in Blender by the script of the same name in art/vfx (the .blend is next to it),
 * with a version per element (e.g. gun_fx_cryo.png). Each kind of effect is a single draw call
 * however many are on screen:
 *  - tracers are flat quads in the bullet pool's InstancedMesh (see Bullets in Projectiles.ts);
 *    each bullet picks one of 4 drawings (some with sharp zig-zag kinks) through a per-instance
 *    attribute, and the pool also varies its length, width and mirroring,
 *  - each gun barrel has one flash quad that is shown for a couple of frames per shot,
 *  - hit sparks are one instanced mesh of camera-facing quads that step through 4 frames.
 */

const SHEET = 1024;

export type Rect = readonly [x: number, y: number, w: number, h: number];

/**
 * How one gun's effects look: its sheet (art/vfx/<name>_fx.py renders it) and where things are
 * in it, and how big they're drawn. Each gun has its own sheet, so each is still one draw call
 * per kind of effect.
 */
export interface WeaponLook {
  sheet: string;
  /** Shot drawings (a random one per shot); tip points right, all the same size. */
  shots: Rect[];
  /** Where the shot's bright head is (fraction of the cell's width from the left). */
  headU: number;
  /** Muzzle flash drawings, base on the left, firing right. */
  flashes: Rect[];
  /** Where the barrel end sits in a flash cell (fraction from the left). */
  flashBaseU: number;
  /** Flash length along the shot (world units); its width follows the cell's shape. */
  flashLength: number;
  /** Hit animation on an enemy, and on the ground (4 frames each). */
  hit: Rect[];
  ground: Rect[];
  /** Sizes (world units) of the hit and ground animations, and seconds per frame. */
  hitSize: number;
  groundSize: number;
  hitFrame: number;
  /** Sometimes pop a second, smaller hit beside the first (busy weapons). */
  doubles: boolean;
}

const row4 = (y: number, w = 256, h = 256) => [0, 1, 2, 3].map((f) => [f * w, y, w, h] as Rect);

/** Machine gun: thin jagged tracers, a forward flash cone, spark-star hits. */
export const GUN_LOOK: WeaponLook = {
  sheet: './vfx/gun_fx.png',
  shots: [
    [0, 0, 512, 64],
    [512, 0, 512, 64],
    [0, 64, 512, 64],
    [512, 64, 512, 64],
  ],
  headU: 0.84,
  flashes: [
    [0, 128, 512, 192],
    [512, 128, 512, 192],
    [0, 320, 512, 192],
    [512, 320, 512, 192],
  ],
  flashBaseU: 0.075,
  flashLength: 10,
  hit: row4(512),
  ground: row4(768),
  hitSize: 16,
  groundSize: 7,
  hitFrame: 0.035,
  doubles: true,
};

/** Scatter Cannon: fat slug pellets, a wide fan blast, round pops that burst into chunks. */
export const SCATTER_LOOK: WeaponLook = {
  sheet: './vfx/scatter_fx.png',
  shots: row4(0, 256, 128),
  headU: 0.7,
  flashes: row4(128),
  flashBaseU: 0.11,
  flashLength: 8,
  hit: row4(384),
  ground: row4(640),
  hitSize: 9,
  groundSize: 6,
  hitFrame: 0.04,
  doubles: false,
};

/** Rail Lance: a straight chevroned lance, a needle spike through shock rings, X-slash hits. */
export const RAIL_LOOK: WeaponLook = {
  sheet: './vfx/rail_fx.png',
  shots: [
    [0, 0, 1024, 128],
    [0, 128, 1024, 128],
  ],
  headU: 0.856,
  flashes: [
    [0, 256, 512, 256],
    [512, 256, 512, 256],
    [0, 512, 512, 256],
    [512, 512, 512, 256],
  ],
  flashBaseU: 0.05,
  flashLength: 13,
  hit: row4(768),
  ground: row4(768),
  hitSize: 14,
  groundSize: 8,
  hitFrame: 0.045,
  doubles: false,
};

export const PRIMARY_LOOKS = { machinegun: GUN_LOOK, scatter: SCATTER_LOOK, rail: RAIL_LOOK };

/** How much the white-hot core is pushed past 1.0 so bloom picks it up (the orange stays put). */
const CORE_BOOST = 0.5;

interface Sheet {
  tex: THREE.Texture;
  users: THREE.Material[];
  loaded: boolean;
  /** Called once the image has arrived. */
  waiting: (() => void)[];
}
const sheets = new Map<string, Sheet>();
function sheetTexture(url: string): Sheet {
  let sheet = sheets.get(url);
  if (!sheet) {
    const s: Sheet = { tex: null!, users: [], loaded: false, waiting: [] };
    // Materials compiled before the image arrived sample it as blank, so rebuild them once
    // it's loaded.
    s.tex = new THREE.TextureLoader().load(url, () => {
      s.loaded = true;
      for (const m of s.users) m.needsUpdate = true;
      for (const f of s.waiting) f();
      s.waiting.length = 0;
    });
    s.tex.colorSpace = THREE.SRGBColorSpace;
    s.tex.anisotropy = 4; // tracers and trails are seen at a slant
    sheet = s;
    sheets.set(url, sheet);
  }
  return sheet;
}

/**
 * A weapon's element. Each effects sheet has a version per element (same shapes, different
 * colours; see art/vfx/palettes.py): fire is the default orange/pink, cryo is baby blue and
 * violet, plasma red and crimson, arc electric cyan and purple.
 */
export type FxElement = 'fire' | 'cryo' | 'plasma' | 'arc';

/** Materials drawing from each base sheet (so its element can be swapped), and its element. */
const families = new Map<string, { users: THREE.ShaderMaterial[]; element: FxElement }>();

/**
 * Recolours every effect drawn from `baseUrl` (e.g. './vfx/gun_fx.png') for an element, by
 * swapping in that element's sheet (e.g. gun_fx_cryo.png). The old colours stay until the new
 * sheet has loaded, so an effect never blanks out. Cheap to call every frame.
 */
export function setSheetElement(baseUrl: string, element: FxElement): void {
  const fam = families.get(baseUrl);
  if (!fam || fam.element === element) return;
  fam.element = element;
  const url = element === 'fire' ? baseUrl : baseUrl.replace(/\.png$/, `_${element}.png`);
  const sheet = sheetTexture(url);
  const swap = () => {
    if (fam.element !== element) return; // changed again while loading
    for (const m of fam.users) m.uniforms.map.value = sheet.tex;
  };
  if (sheet.loaded) swap();
  else sheet.waiting.push(swap);
}

/** The guns' effects (shots, muzzle flashes, hits) take this element's colours. */
export function setGunElement(element: FxElement): void {
  for (const look of Object.values(PRIMARY_LOOKS)) setSheetElement(look.sheet, element);
}

/** UV offset and scale of a pixel rect (textures are flipped, so v counts from the bottom). */
export function uvRect([x, y, w, h]: Rect): [number, number, number, number] {
  return [x / SHEET, 1 - (y + h) / SHEET, w / SHEET, h / SHEET];
}

const FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform float boost;
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    vec4 t = texture2D(map, vUv);
    float a = t.a * vAlpha;
    if (a < 0.02) discard;
    // Only the near-white core gets brighter than 1, so bloom haloes the core and the
    // orange bands keep their colour.
    float luma = dot(t.rgb, vec3(0.3, 0.59, 0.11));
    gl_FragColor = vec4(t.rgb * (1.0 + boost * luma * luma * luma * luma), a);
    #include <colorspace_fragment>
  }
`;

/**
 * The effects material: samples an effects sheet (1024² PNG in public/vfx) with no lighting, and
 * pushes only the white-hot parts past 1.0 so bloom haloes them and the colour bands stay crisp.
 */
export function fxMaterial(vertexShader: string, url: string): THREE.ShaderMaterial {
  const sheet = sheetTexture(url);
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: sheet.tex }, boost: { value: CORE_BOOST }, nudge: { value: 0 } },
    vertexShader,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  m.userData.noHalo = true; // flat quads: a halo shell around them would look wrong
  sheet.users.push(m);
  let fam = families.get(url);
  if (!fam) families.set(url, (fam = { users: [], element: 'fire' }));
  fam.users.push(m);
  return m;
}


/** A flat quad lying in the XZ plane (facing up), with its UVs set to one cell of the sheet. */
export function flatQuad(
  rect: Rect,
  /** x range (across) and z range (along) of the quad, in local units. */
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  /** Which local z end the cell's right-hand edge (u = 1) maps to. */
  uAlongZ: 1 | -1,
): THREE.BufferGeometry {
  const [u, v, su, sv] = uvRect(rect);
  const geo = new THREE.BufferGeometry();
  // Corners: (x0,z0) (x1,z0) (x1,z1) (x0,z1). u runs along z, v across x.
  const zs = [z0, z0, z1, z1];
  const xs = [x0, x1, x1, x0];
  const pos: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i < 4; i++) {
    pos.push(xs[i], 0, zs[i]);
    const tz = (zs[i] - z0) / (z1 - z0); // 0 at z0, 1 at z1
    const tu = uAlongZ === 1 ? tz : 1 - tz;
    const tx = (xs[i] - x0) / (x1 - x0);
    uv.push(u + tu * su, v + tx * sv);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  return geo;
}

// ---------------------------------------------------------------------------- tracer

/** Vertex shader for plain (or instanced) meshes with their own UVs. */
export const FLAT_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    vUv = uv;
    vAlpha = 1.0;
    vec4 p = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * p;
  }
`;

/** Tracer vertex shader: like FLAT_VERT, but each instance reads its own cell of the sheet. */
const TRACER_VERT = /* glsl */ `
  attribute float aVariant;
  uniform vec4 cells[4];
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    vec4 c = cells[int(aVariant + 0.5)];
    vUv = c.xy + uv * c.zw;
    vAlpha = 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

/**
 * Shot quad for a bullet pool: unit size, long axis along +Z (the pool turns +Z to the direction
 * of travel), with the bright head at z = 0 so it sits on the bullet's real position. Its UVs
 * span 0..1 and the shader maps them into the instance's cell, chosen by the per-instance
 * `aVariant` attribute (0..look.shots.length-1) that the pool fills in.
 */
export function tracerGeometry(look: WeaponLook, max: number): THREE.BufferGeometry {
  const geo = flatQuad([0, 0, SHEET, SHEET], -0.5, 0.5, -look.headU, 1 - look.headU, 1);
  geo.setAttribute('aVariant', new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage));
  return geo;
}

export function tracerMaterial(look: WeaponLook): THREE.ShaderMaterial {
  const m = fxMaterial(TRACER_VERT, look.sheet);
  const cells = look.shots.map((r) => new THREE.Vector4(...uvRect(r)));
  while (cells.length < 4) cells.push(cells[cells.length - 1]);
  m.uniforms.cells = { value: cells };
  return m;
}

// ---------------------------------------------------------------------------- muzzle flash

const flashes = new Map<WeaponLook, { geos: THREE.BufferGeometry[]; mat: THREE.ShaderMaterial }>();
function flashParts(look: WeaponLook) {
  let f = flashes.get(look);
  if (!f) {
    const len = look.flashLength;
    const geos = look.flashes.map((rect) => {
      const w = (len * rect[3]) / rect[2];
      return flatQuad(rect, -w / 2, w / 2, -len * (1 - look.flashBaseU), len * look.flashBaseU, -1);
    });
    const mat = fxMaterial(FLAT_VERT, look.sheet);
    // Drawn over the ship's own nose, so the flash is never hidden under the hull.
    mat.depthTest = false;
    // Cached for good and shared by every flash (the Lancer's too), so never freed with a model.
    mat.userData.shared = true;
    for (const g of geos) g.userData.shared = true;
    flashes.set(look, (f = { geos, mat }));
  }
  return f;
}

/**
 * A muzzle flash for one gun barrel: a flat quad whose base sits on the barrel's end and that
 * points along -Z (the ship's forward). Show it with `showFlash`, hide it by making it invisible.
 */
export function muzzleFlashMesh(): THREE.Mesh {
  const f = flashParts(GUN_LOOK);
  const mesh = new THREE.Mesh(f.geos[0], f.mat);
  mesh.userData.noHalo = true;
  mesh.renderOrder = 7;
  mesh.visible = false;
  return mesh;
}

/**
 * Shows a flash in the gun's look, with a random one of its drawings, size and flip, so a stream
 * never repeats.
 */
export function showFlash(mesh: THREE.Mesh, look: WeaponLook = GUN_LOOK): void {
  const f = flashParts(look);
  mesh.geometry = f.geos[(Math.random() * f.geos.length) | 0];
  mesh.material = f.mat;
  const s = 0.9 + Math.random() * 0.25;
  mesh.scale.set(Math.random() < 0.5 ? -s : s, 1, s);
  mesh.visible = true;
}

/** Flash materials that keep one element's colours, whatever the player's guns use. */
const fixedFlashMats = new Map<string, THREE.ShaderMaterial>();

/**
 * Like `showFlash`, but always in `element`'s colours (for enemies, e.g. the Lancer's red flash):
 * its material isn't recoloured when the player picks up an element.
 */
export function showFixedFlash(mesh: THREE.Mesh, look: WeaponLook, element: FxElement): void {
  showFlash(mesh, look);
  const url = element === 'fire' ? look.sheet : look.sheet.replace(/\.png$/, `_${element}.png`);
  let mat = fixedFlashMats.get(url);
  if (!mat) {
    const sheet = sheetTexture(url);
    mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: sheet.tex }, boost: { value: CORE_BOOST }, nudge: { value: 0 } },
      vertexShader: FLAT_VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
    });
    mat.userData.noHalo = true;
    mat.userData.shared = true;
    sheet.users.push(mat);
    fixedFlashMats.set(url, mat);
  }
  mesh.material = mat;
}

// ---------------------------------------------------------------------------- hit sparks

const SPRITE_VERT = /* glsl */ `
  uniform float nudge;
  attribute vec3 aPos;
  attribute vec4 aUv;
  attribute vec3 aMisc; // size, spin, alpha
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    vec4 mv = viewMatrix * vec4(aPos, 1.0);
    float c = cos(aMisc.y);
    float s = sin(aMisc.y);
    vec2 p = position.xy * aMisc.x;
    mv.xy += vec2(c * p.x - s * p.y, s * p.x + c * p.y);
    mv.z += nudge; // toward the camera, so a spark isn't buried in what it hit
    gl_Position = projectionMatrix * mv;
    vUv = aUv.xy + uv * aUv.zw;
    vAlpha = aMisc.z;
  }
`;

/** One flipbook animation: its frames (pixel rects in the sheet) and seconds per frame. */
export interface Flip {
  frames: Rect[];
  frameTime: number;
  /** Loop the frames until the sprite's `life` (see spawn) runs out, instead of playing once. */
  loop?: boolean;
}

/**
 * Flipbook sprites: camera-facing quads that play an animation from an effects sheet and
 * vanish. One draw call for all of them; when the pool is full the oldest is reused.
 */
export class Flipbook {
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly pos: THREE.InstancedBufferAttribute;
  private readonly uvs: THREE.InstancedBufferAttribute;
  private readonly misc: THREE.InstancedBufferAttribute;
  private readonly age: Float32Array;
  private readonly size: Float32Array;
  private readonly anim: Uint8Array;
  /** Moving sprites (thrown bomblets): velocity, and when a looping one ends. */
  private readonly vel: Float32Array;
  private readonly moving: Uint8Array;
  private readonly life: Float32Array;
  private readonly frames: [number, number, number, number][][];
  private next = 0;

  constructor(
    scene: THREE.Scene,
    url: string,
    private readonly anims: Flip[],
    private readonly max: number,
    /** How far (world units) sprites are pulled toward the camera. */
    nudge = 0,
    /** Gravity on moving sprites (world units / s²). */
    private readonly gravity = 0,
  ) {
    this.frames = anims.map((a) => a.frames.map(uvRect));
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = quad.index;
    this.geo.setAttribute('position', quad.getAttribute('position'));
    this.geo.setAttribute('uv', quad.getAttribute('uv'));
    const attr = (n: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.pos = attr(3);
    this.uvs = attr(4);
    this.misc = attr(3);
    this.geo.setAttribute('aPos', this.pos);
    this.geo.setAttribute('aUv', this.uvs);
    this.geo.setAttribute('aMisc', this.misc);
    this.geo.instanceCount = 0;
    this.age = new Float32Array(max).fill(Infinity);
    this.size = new Float32Array(max);
    this.anim = new Uint8Array(max);
    this.vel = new Float32Array(max * 3);
    this.moving = new Uint8Array(max);
    this.life = new Float32Array(max);
    const mat = fxMaterial(SPRITE_VERT, url);
    mat.uniforms.nudge.value = nudge;
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.userData.noHalo = true;
    scene.add(mesh);
  }

  /**
   * Plays animation `anim` at `p`, `size` world units across, at a random spin.
   * `delay` seconds before it appears (for staggered bursts).
   */
  spawn(p: THREE.Vector3, anim: number, size: number, delay = 0, vel?: THREE.Vector3, life = 0): void {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.age[i] = -delay;
    this.anim[i] = anim;
    this.size[i] = size;
    this.pos.setXYZ(i, p.x, p.y, p.z);
    this.misc.setXYZ(i, 0, Math.random() * Math.PI * 2, 1);
    this.moving[i] = vel ? 1 : 0;
    if (vel) this.vel.set([vel.x, vel.y, vel.z], i * 3);
    this.life[i] = life;
  }

  update(dt: number): void {
    let last = -1;
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] === Infinity) continue;
      this.age[i] += dt;
      if (this.age[i] < 0) {
        this.misc.setX(i, 0); // waiting: zero size, nothing drawn
        last = i;
        continue;
      }
      const a = this.anims[this.anim[i]];
      let f = Math.floor(this.age[i] / a.frameTime);
      if (a.loop) f = this.age[i] < this.life[i] ? f % a.frames.length : a.frames.length;
      if (this.moving[i]) {
        const j = i * 3;
        this.vel[j + 1] -= this.gravity * dt;
        this.pos.setXYZ(i, this.pos.getX(i) + this.vel[j] * dt, this.pos.getY(i) + this.vel[j + 1] * dt, this.pos.getZ(i) + this.vel[j + 2] * dt);
      }
      if (f >= a.frames.length) {
        this.age[i] = Infinity;
        this.misc.setX(i, 0);
        continue;
      }
      const [u, v, su, sv] = this.frames[this.anim[i]][f];
      this.uvs.setXYZW(i, u, v, su, sv);
      this.misc.setX(i, this.size[i]);
      last = i;
    }
    // Draw only up to the last live sprite.
    this.geo.instanceCount = last + 1;
    this.pos.needsUpdate = true;
    this.uvs.needsUpdate = true;
    this.misc.needsUpdate = true;
  }
}

/** A gun's hit effects: its hit animation on enemies, and on the ground. */
export class GunHits extends Flipbook {
  constructor(
    scene: THREE.Scene,
    private readonly look: WeaponLook = GUN_LOOK,
  ) {
    super(
      scene,
      look.sheet,
      [
        { frames: look.hit, frameTime: look.hitFrame },
        { frames: look.ground, frameTime: look.hitFrame },
      ],
      128,
      4,
    );
  }

  /** A hit where a shot struck: `ground` for shots hitting the ground, else an enemy hit. */
  hit(p: THREE.Vector3, ground: boolean): void {
    const look = this.look;
    this.spawn(p, ground ? 1 : 0, (ground ? look.groundSize : look.hitSize) * (0.75 + Math.random() * 0.5));
    // Now and then a second, smaller hit pops just off the first, a moment later, so a stream
    // of hits flickers irregularly instead of repeating one burst.
    if (look.doubles && !ground && Math.random() < 0.35) {
      const a = Math.random() * Math.PI * 2;
      this.extra.set(p.x + Math.cos(a) * 2.4, p.y, p.z + Math.sin(a) * 2.4);
      this.spawn(this.extra, 0, look.hitSize * (0.5 + Math.random() * 0.25), 0.03 + Math.random() * 0.04);
    }
  }

  private readonly extra = new THREE.Vector3();
}
