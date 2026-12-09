import * as THREE from 'three';

/**
 * Machine gun effects: muzzle flash, tracer rounds and hit sparks, in a hard-edged toon style.
 *
 * The art is one texture sheet, public/vfx/gun_fx.png, rendered in Blender by
 * art/vfx/gun_fx.py (the .blend is next to it). Everything here draws from that one texture,
 * and each kind of effect is a single draw call however many are on screen:
 *  - tracers are flat quads in the bullet pool's InstancedMesh (see Bullets in Projectiles.ts),
 *  - each gun barrel has one flash quad that is shown for a couple of frames per shot,
 *  - hit sparks are one instanced mesh of camera-facing quads that step through 4 frames.
 */

const SHEET = 1024;

type Rect = readonly [x: number, y: number, w: number, h: number];

/** Pixel rects in the sheet (origin top-left). Must match the layout in art/vfx/gun_fx.py. */
const CELLS = {
  tracer: [0, 0, 1024, 128] as Rect,
  flash: [
    [0, 128, 512, 192],
    [512, 128, 512, 192],
    [0, 320, 512, 192],
    [512, 320, 512, 192],
  ] as Rect[],
  hit: [0, 1, 2, 3].map((f) => [f * 256, 512, 256, 256] as Rect),
  ground: [0, 1, 2, 3].map((f) => [f * 256, 768, 256, 256] as Rect),
};

/** In the flash cells, where the barrel end sits (fraction of the cell's width from the left). */
const FLASH_BASE_U = 0.075;
/** In the tracer cell, where the bright head is (fraction from the left; the tip is at ~0.96). */
const TRACER_HEAD_U = 0.85;

/** How much the white-hot core is pushed past 1.0 so bloom picks it up (the orange stays put). */
const CORE_BOOST = 0.5;

let sheet: THREE.Texture | null = null;
const users: THREE.Material[] = [];
function sheetTexture(): THREE.Texture {
  if (!sheet) {
    // Materials compiled before the image arrived sample it as blank, so rebuild them once
    // it's loaded.
    sheet = new THREE.TextureLoader().load('./vfx/gun_fx.png', () => {
      for (const m of users) m.needsUpdate = true;
    });
    sheet.colorSpace = THREE.SRGBColorSpace;
    sheet.anisotropy = 4; // tracers are seen at a slant
  }
  return sheet;
}

/** UV offset and scale of a pixel rect (textures are flipped, so v counts from the bottom). */
function uvRect([x, y, w, h]: Rect): [number, number, number, number] {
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

function material(vertexShader: string): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: sheetTexture() }, boost: { value: CORE_BOOST } },
    vertexShader,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  users.push(m);
  return m;
}

/** A flat quad lying in the XZ plane (facing up), with its UVs set to one cell of the sheet. */
function flatQuad(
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

const TRACER_VERT = /* glsl */ `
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

/**
 * Tracer quad for the bullet pool: unit size, long axis along +Z (the pool turns +Z to the
 * direction of travel), with the bright head at z = 0 so it sits on the bullet's real position.
 */
export function tracerGeometry(): THREE.BufferGeometry {
  return flatQuad(CELLS.tracer, -0.5, 0.5, -TRACER_HEAD_U, 1 - TRACER_HEAD_U, 1);
}

export function tracerMaterial(): THREE.ShaderMaterial {
  const m = material(TRACER_VERT);
  m.userData.noHalo = true; // a flat quad: a halo shell around it would look wrong
  return m;
}

// ---------------------------------------------------------------------------- muzzle flash

/** Size of the flash (world units): length along the shot, and width. */
const FLASH_LENGTH = 7;
const FLASH_WIDTH = FLASH_LENGTH * (192 / 512);

let flashGeos: THREE.BufferGeometry[] | null = null;
let flashMat: THREE.ShaderMaterial | null = null;

/**
 * A muzzle flash for one gun barrel: a flat quad whose base sits on the barrel's end and that
 * points along -Z (the ship's forward). Show it with `showFlash`, hide it by making it invisible.
 */
export function muzzleFlashMesh(): THREE.Mesh {
  flashGeos ??= CELLS.flash.map((rect) =>
    flatQuad(rect, -FLASH_WIDTH / 2, FLASH_WIDTH / 2, -FLASH_LENGTH * (1 - FLASH_BASE_U), FLASH_LENGTH * FLASH_BASE_U, -1),
  );
  if (!flashMat) {
    flashMat = material(TRACER_VERT);
    flashMat.userData.noHalo = true;
  }
  const mesh = new THREE.Mesh(flashGeos[0], flashMat);
  mesh.userData.noHalo = true;
  mesh.renderOrder = 5;
  mesh.visible = false;
  return mesh;
}

/** Shows a flash with a random one of the 4 drawings, size and flip, so a stream never repeats. */
export function showFlash(mesh: THREE.Mesh): void {
  if (flashGeos) mesh.geometry = flashGeos[(Math.random() * flashGeos.length) | 0];
  const s = 0.85 + Math.random() * 0.3;
  mesh.scale.set(Math.random() < 0.5 ? -s : s, 1, s);
  mesh.visible = true;
}

// ---------------------------------------------------------------------------- hit sparks

const HIT_VERT = /* glsl */ `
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
    mv.z += 4.0; // nudge toward the camera so the spark isn't buried in what it hit
    gl_Position = projectionMatrix * mv;
    vUv = aUv.xy + uv * aUv.zw;
    vAlpha = aMisc.z;
  }
`;

/** Seconds per frame of the 4-frame hit animations (about 2 frames each at 60 fps). */
const HIT_FRAME = 0.035;
const HIT_FRAMES = 4;

/**
 * Hit sparks: camera-facing quads that play a 4-frame flipbook and vanish. One draw call for
 * all of them; when the pool is full the oldest spark is reused.
 */
export class GunHits {
  private readonly mesh: THREE.Mesh;
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly pos: THREE.InstancedBufferAttribute;
  private readonly uvs: THREE.InstancedBufferAttribute;
  private readonly misc: THREE.InstancedBufferAttribute;
  private readonly age: Float32Array;
  private readonly size: Float32Array;
  private readonly kind: Uint8Array;
  private readonly frames = [CELLS.hit.map(uvRect), CELLS.ground.map(uvRect)];
  private next = 0;

  constructor(
    scene: THREE.Scene,
    private readonly max = 128,
  ) {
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
    this.geo.instanceCount = max;
    this.age = new Float32Array(max).fill(Infinity);
    this.size = new Float32Array(max);
    this.kind = new Uint8Array(max);
    const mat = material(HIT_VERT);
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.userData.noHalo = true;
    scene.add(this.mesh);
  }

  /** A spark where a bullet hit: `ground` for bullets hitting the ground, else an enemy hit. */
  spawn(p: THREE.Vector3, ground: boolean, size = 1): void {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.age[i] = 0;
    this.kind[i] = ground ? 1 : 0;
    this.size[i] = (ground ? 7 : 8) * size * (0.85 + Math.random() * 0.3);
    this.pos.setXYZ(i, p.x, p.y, p.z);
    this.misc.setXYZ(i, this.size[i], Math.random() * Math.PI * 2, 1);
  }

  update(dt: number): void {
    let last = -1;
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] === Infinity) {
        this.misc.setX(i, 0); // zero size: nothing drawn
        continue;
      }
      this.age[i] += dt;
      const f = Math.floor(this.age[i] / HIT_FRAME);
      if (f >= HIT_FRAMES) {
        this.age[i] = Infinity;
        this.misc.setX(i, 0);
        continue;
      }
      const [u, v, su, sv] = this.frames[this.kind[i]][f];
      this.uvs.setXYZW(i, u, v, su, sv);
      this.misc.setX(i, this.size[i]);
      last = i;
    }
    // Draw only up to the last live spark.
    this.geo.instanceCount = last + 1;
    this.pos.needsUpdate = true;
    this.uvs.needsUpdate = true;
    this.misc.needsUpdate = true;
  }
}
