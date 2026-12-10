import { uiScale } from './UiScale';
export type ButtonName = 'gun' | 'missile' | 'special' | 'dash';
/** Buttons that double as aiming sticks (hold and drag). */
export type AimButton = 'gun' | 'missile';

interface InputElements {
  hud: HTMLElement;
  stickZone: HTMLElement;
  stickBase: HTMLElement;
  stickKnob: HTMLElement;
  buttons: Record<ButtonName, HTMLElement>;
}

interface AimStick {
  x: number;
  y: number;
  ring: HTMLElement;
  knob: HTMLElement;
}

const DEADZONE = 0.12;
const AIM_RADIUS = 70; // px: how far the thumb can drag from the MSL button
const AIM_DEADZONE = 14; // px: drags shorter than this keep aiming straight ahead

/** The screen direction each arrow key dashes (x right, y down). */
const KEY_DASH: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

const KEY_BUTTONS: Record<string, ButtonName> = {
  KeyJ: 'gun',
  KeyK: 'missile',
  KeyU: 'special',
  // Dashes up, down, left or right on screen; movement stays on WASD.
  ArrowUp: 'dash',
  ArrowDown: 'dash',
  ArrowLeft: 'dash',
  ArrowRight: 'dash',
};

/**
 * Touch + keyboard input.
 * - Left half of the screen: a floating stick that appears under your thumb.
 * - Right side: buttons (each tracked by its own finger, so you can hold GUN while tapping BOOST).
 *   GUN and MSL double as aiming sticks: hold one and drag your thumb toward where you want to shoot.
 * - The dash ring around GUN: tap anywhere on it to dash that way (360°).
 * - Keyboard for testing on a computer: WASD moves, arrows dash, J gun, K missile, U nova.
 */
export class Input {
  private stickX = 0;
  private stickY = 0;
  private stickPointer: number | null = null;
  private stickOriginX = 0;
  private stickOriginY = 0;
  private readonly stickRadius = 60;

  private readonly touchHeld: Record<ButtonName, boolean> = { gun: false, missile: false, special: false, dash: false };
  private readonly keys = new Set<string>();
  private readonly pressed = new Set<ButtonName>();
  private readonly released = new Set<ButtonName>();
  private readonly aims: Record<AimButton, AimStick>;
  /** Force-release functions for the stick and every button (see releaseAll). */
  private readonly releasers: (() => void)[] = [];
  /** Where the last dash press points, on screen (x right, y down; length 1). */
  readonly dashDir = { x: 0, y: -1 };

  constructor(private readonly el: InputElements) {
    this.aims = { gun: this.makeAimStick(), missile: this.makeAimStick() };
    this.bindStick();
    for (const name of Object.keys(el.buttons) as ButtonName[]) this.bindButton(name, el.buttons[name]);
    this.bindKeyboard();

    // Safety nets for a "stuck" button: phones sometimes never deliver the finger-lifted event
    // (a popup appears under the thumb, a notification or edge swipe steals the touch, etc.).
    // - No fingers on the screen at all means nothing can be held.
    const noTouches = (e: TouchEvent) => {
      if (e.touches.length === 0) this.releaseAll();
    };
    window.addEventListener('touchend', noTouches, { passive: true });
    window.addEventListener('touchcancel', noTouches, { passive: true });
    // - Losing focus (app switch, notification shade, lock screen) releases everything.
    window.addEventListener('blur', () => this.releaseAll());
    window.addEventListener('pagehide', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.releaseAll();
    });

    // Block long-press menus and iOS pinch gestures.
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  /** Movement direction. x = right, y = up on screen. Length is 0..1. */
  getMove(): { x: number; y: number } {
    const kx = (this.key('KeyD') ? 1 : 0) - (this.key('KeyA') ? 1 : 0);
    const ky = (this.key('KeyW') ? 1 : 0) - (this.key('KeyS') ? 1 : 0);
    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      return { x: kx / len, y: ky / len };
    }
    return { x: this.stickX, y: this.stickY };
  }

  isHeld(name: ButtonName): boolean {
    if (this.touchHeld[name]) return true;
    for (const [code, btn] of Object.entries(KEY_BUTTONS)) {
      if (btn === name && this.keys.has(code)) return true;
    }
    return false;
  }

  /** True once per tap/keypress. */
  consumePress(name: ButtonName): boolean {
    return this.pressed.delete(name);
  }

  /** True once when a held button/key is let go. */
  consumeRelease(name: ButtonName): boolean {
    return this.released.delete(name);
  }

  /**
   * Aim direction while dragging from GUN or MSL (x = right, y = up on screen, length 1).
   * Returns {0, 0} when the thumb hasn't been dragged, meaning "aim straight ahead".
   */
  getAim(name: AimButton): { x: number; y: number } {
    const a = this.aims[name];
    return { x: a.x, y: a.y };
  }

  /** Let go of every button and the stick (e.g. when a full-screen menu opens or closes). */
  releaseAll(): void {
    for (const release of this.releasers) release();
    this.keys.clear();
  }

  /** Call at the end of every frame so unused taps don't linger. */
  endFrame(): void {
    this.pressed.clear();
    this.released.clear();
  }

  vibrate(ms: number): void {
    navigator.vibrate?.(ms);
  }

  private key(...codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }

  private bindStick(): void {
    const { stickZone, stickBase } = this.el;

    stickZone.addEventListener('pointerdown', (e) => {
      if (this.stickPointer !== null) return;
      e.preventDefault();
      this.stickPointer = e.pointerId;
      stickZone.setPointerCapture(e.pointerId);
      this.stickOriginX = e.clientX;
      this.stickOriginY = e.clientY;
      stickBase.style.left = `${e.clientX}px`;
      stickBase.style.top = `${e.clientY}px`;
      stickBase.classList.add('active');
      this.updateStick(e.clientX, e.clientY);
    });

    stickZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickPointer) return;
      this.updateStick(e.clientX, e.clientY);
    });

    const forceRelease = () => {
      if (this.stickPointer === null) return;
      this.stickPointer = null;
      this.stickX = 0;
      this.stickY = 0;
      this.el.stickKnob.style.transform = '';
      stickBase.classList.remove('active');
      // Return the stick to its resting spot so players can see where it is.
      stickBase.style.left = '';
      stickBase.style.top = '';
    };
    const release = (e: PointerEvent) => {
      if (e.pointerId === this.stickPointer) forceRelease();
    };
    stickZone.addEventListener('pointerup', release);
    stickZone.addEventListener('pointercancel', release);
    stickZone.addEventListener('lostpointercapture', release);
    // Also catch the finger lifting anywhere on the page, in case capture was lost.
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    this.releasers.push(forceRelease);
  }

  private updateStick(px: number, py: number): void {
    // The stick is drawn at the HUD's scale, so its reach scales too.
    const s = uiScale();
    const R = this.stickRadius * s;
    let dx = px - this.stickOriginX;
    let dy = py - this.stickOriginY;
    const dist = Math.hypot(dx, dy);
    if (dist > R) {
      dx = (dx / dist) * R;
      dy = (dy / dist) * R;
    }
    this.el.stickKnob.style.transform = `translate(${dx / s}px, ${dy / s}px)`;

    const len = Math.min(dist, R) / R;
    if (len < DEADZONE) {
      this.stickX = 0;
      this.stickY = 0;
      return;
    }
    // Rescale so movement starts smoothly just outside the deadzone.
    const scaled = (len - DEADZONE) / (1 - DEADZONE);
    this.stickX = (dx / (len * R)) * scaled;
    this.stickY = (-dy / (len * R)) * scaled;
  }

  private bindButton(name: ButtonName, el: HTMLElement): void {
    let pointer: number | null = null;
    let centerX = 0;
    let centerY = 0;
    const aim = name === 'gun' || name === 'missile' ? this.aims[name] : null;

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (pointer !== null) return;
      pointer = e.pointerId;
      el.setPointerCapture(e.pointerId);
      this.touchHeld[name] = true;
      this.pressed.add(name);
      if (name === 'dash') {
        // The dash ring: the direction from its middle to the thumb.
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy);
        if (d > 0) {
          this.dashDir.x = dx / d;
          this.dashDir.y = dy / d;
        }
      }
      el.classList.add('pressed');
      this.vibrate(8);

      if (aim) {
        const r = el.getBoundingClientRect();
        centerX = r.left + r.width / 2;
        centerY = r.top + r.height / 2;
        aim.ring.style.left = `${centerX}px`;
        aim.ring.style.top = `${centerY}px`;
        aim.ring.classList.add('active');
        this.updateAim(aim, e.clientX - centerX, e.clientY - centerY);
      }
    });

    if (aim) {
      el.addEventListener('pointermove', (e) => {
        if (e.pointerId !== pointer) return;
        this.updateAim(aim, e.clientX - centerX, e.clientY - centerY);
      });
    }

    const forceRelease = () => {
      if (pointer === null) return;
      pointer = null;
      this.touchHeld[name] = false;
      this.released.add(name);
      el.classList.remove('pressed');
      if (aim) {
        aim.ring.classList.remove('active');
        aim.knob.style.transform = '';
        aim.x = 0;
        aim.y = 0;
      }
    };
    const release = (e: PointerEvent) => {
      if (e.pointerId === pointer) forceRelease();
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
    // Also catch the finger lifting anywhere on the page, in case capture was lost.
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    this.releasers.push(forceRelease);
  }

  private makeAimStick(): AimStick {
    const ring = document.createElement('div');
    ring.className = 'aim-ring';
    const knob = document.createElement('div');
    knob.className = 'aim-knob';
    ring.appendChild(knob);
    this.el.hud.appendChild(ring);
    return { x: 0, y: 0, ring, knob };
  }

  private updateAim(aim: AimStick, dx: number, dy: number): void {
    const s = uiScale(); // the aim ring is drawn at the HUD's scale
    const dist = Math.hypot(dx, dy);
    const k = dist > AIM_RADIUS * s ? (AIM_RADIUS * s) / dist : 1;
    aim.knob.style.transform = `translate(${(dx * k) / s}px, ${(dy * k) / s}px)`;
    if (dist < AIM_DEADZONE * s) {
      aim.x = 0;
      aim.y = 0;
    } else {
      aim.x = dx / dist;
      aim.y = -dy / dist;
    }
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      // Typing in a text box (your name): leave the keys alone.
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea')) return;
      if (e.code in KEY_BUTTONS || e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      if (!e.repeat && KEY_DASH[e.code]) [this.dashDir.x, this.dashDir.y] = KEY_DASH[e.code];
      if (!e.repeat && KEY_BUTTONS[e.code]) this.pressed.add(KEY_BUTTONS[e.code]);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      const btn = KEY_BUTTONS[e.code];
      if (btn && !this.isHeld(btn)) this.released.add(btn);
    });
    window.addEventListener('blur', () => this.keys.clear());
  }
}
