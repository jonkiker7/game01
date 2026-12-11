import { bySlot, CORE_SLOTS, SLOT_NAMES, slotIcon, SLOTS } from './run/UpgradeIcons';
import { roundsElement, type Stats, warheadsElement } from './run/Upgrades';

/**
 * A row of charge pips on an arc round a button: gold when ready, empty when spent, and the next
 * one fills up (glowing cyan) as it recharges, with a little pop when it's back. Used for missiles
 * (around MSL) and dash charges (around the dash ring), so they look and behave the same.
 */
class PipArc {
  private readonly pips: { el: HTMLElement; fill: HTMLElement }[] = [];
  private last = -1;

  /** `place(i, count)`: the CSS transform that puts pip `i` of `count` on its arc. */
  constructor(
    readonly el: HTMLElement,
    private readonly place: (i: number, count: number) => string,
  ) {}

  private build(count: number): void {
    this.el.replaceChildren();
    this.pips.length = 0;
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'pip';
      el.style.transform = this.place(i, count);
      const fill = document.createElement('div');
      fill.className = 'pip-fill';
      el.appendChild(fill);
      this.el.appendChild(el);
      this.pips.push({ el, fill });
    }
    this.last = -1;
  }

  /** @returns true if the number ready changed. */
  set(ready: number, progress: number, max: number): boolean {
    if (max !== this.pips.length) this.build(max);
    this.pips.forEach((p, i) => {
      const isReady = i < ready;
      const charging = i === ready;
      p.el.classList.toggle('ready', isReady);
      p.el.classList.toggle('charging', charging && ready < max);
      p.fill.style.transform = `scaleY(${isReady ? 1 : charging ? progress : 0})`;
    });
    if (ready === this.last) return false;
    // A little pop when a charge comes back.
    if (ready > this.last && this.last >= 0) {
      const p = this.pips[ready - 1];
      p.el.classList.remove('pop');
      void p.el.offsetWidth;
      p.el.classList.add('pop');
    }
    this.last = ready;
    return true;
  }
}

/** On-screen readouts: armor bar, salvage, mission objective, big messages, missile and dash pips, and the red damage flash. */
export class Hud {
  private readonly armorFill: HTMLElement;
  /** Current / maximum armor, to the right of the bar. */
  private readonly armorNum: HTMLElement | null;
  private readonly objective: HTMLElement;
  private readonly message: HTMLElement;
  private readonly damage: HTMLElement;
  private readonly missileBtn: HTMLElement | null;
  private readonly missilePips: PipArc;
  private readonly dashPips: PipArc | null = null;
  private readonly salvage: HTMLElement;
  private readonly score: HTMLElement;
  private readonly scorePop: HTMLElement;
  private lastScore = -1;
  private popTimer = 0;
  private lastSalvage = -1;
  private messageTimer = 0;
  private lastArmor = -1;
  private lastMaxArmor = -1;
  private lastObjective = '';

  constructor(root: HTMLElement) {
    root.insertAdjacentHTML(
      'beforeend',
      `<div id="armor"><span class="label">ARMOR</span><div class="bar"><div class="fill"></div></div><span class="num"></span></div>
       <div id="salvage"></div>
       <div id="score"></div>
       <div id="score-pop"></div>
       <div id="objective"></div>
       <div id="ship-full">SHIP FULL!</div>
       <div id="message"></div>
       <div id="damage"></div>
       <div id="boss-bar"><div class="name"></div><div class="bar"><div class="fill"></div></div></div>
       <div id="loadout"></div>`,
    );
    this.armorFill = root.querySelector('#armor .fill') as HTMLElement;
    this.armorNum = root.querySelector('#armor .num');
    this.objective = root.querySelector('#objective') as HTMLElement;
    this.message = root.querySelector('#message') as HTMLElement;
    this.damage = root.querySelector('#damage') as HTMLElement;
    this.salvage = root.querySelector('#salvage') as HTMLElement;
    window.addEventListener('resize', () => {
      this.scorePlaced = false;
      this.placeScore();
    });
    this.score = root.querySelector('#score') as HTMLElement;
    this.scorePop = root.querySelector('#score-pop') as HTMLElement;

    // Missile pips: little missile shapes on an arc around the top-left of the MSL button.
    this.missileBtn = root.querySelector('#btn-missile');
    const ring = document.createElement('div');
    ring.id = 'msl-pips';
    ring.className = 'pips';
    (root.querySelector('#buttons') ?? root).appendChild(ring);
    // One pip per missile slot, on an arc over the top-left of the MSL button.
    this.missilePips = new PipArc(ring, (i, n) => `rotate(${-150 + i * (n > 3 ? 26 : 32)}deg) translateX(40px) rotate(90deg)`);
    this.missilePips.set(3, 0, 3);

    // Dash charges: the same pips, on an arc just outside the top-left of the dash ring (its
    // 200px box; the ring's outer edge is 99px out). Drawn larger, as the ring is shown smaller
    // than MSL, so they match the missile pips on screen.
    const dash = root.querySelector('#btn-dash');
    if (dash) {
      const arc = document.createElement('div');
      arc.id = 'dash-pips';
      arc.className = 'pips';
      dash.appendChild(arc);
      this.dashPips = new PipArc(arc, (i, n) => `rotate(${-135 - (n - 1) * 6 + i * 12}deg) translateX(112px) rotate(90deg) scale(1.55)`);
    }
  }

  /** Dash charges: @param ready charges ready; @param progress 0..1 on the next one; @param max charges. */
  setDashCharges(ready: number, progress: number, max: number): void {
    this.dashPips?.set(ready, progress, max);
  }

  /**
   * @param ready missiles ready; @param progress 0..1 on the next one recharging;
   * @param max missile capacity (upgrades can raise it).
   */
  setMissiles(ready: number, progress: number, max: number): void {
    if (this.missilePips.set(ready, progress, max)) this.missileBtn?.classList.toggle('empty', ready === 0);
  }

  /** Shake the MSL button when it's pressed with no missiles. */
  missileEmpty(): void {
    const b = this.missileBtn;
    if (!b) return;
    b.classList.remove('denied');
    void b.offsetWidth;
    b.classList.add('denied');
  }

  setArmor(armor: number, max: number): void {
    if (armor === this.lastArmor && max === this.lastMaxArmor) return;
    this.lastArmor = armor;
    this.lastMaxArmor = max;
    const k = armor / max;
    if (this.armorNum) this.armorNum.textContent = `${Math.ceil(armor)}/${Math.round(max)}`;
    this.armorFill.style.transform = `scaleX(${k})`;
    this.armorFill.classList.toggle('low', k <= 0.3);
  }

  private poisoned = false;
  /** The armor bar turns sickly green while the ship is poisoned. */
  setPoisoned(on: boolean): void {
    if (on === this.poisoned) return;
    this.poisoned = on;
    this.armorFill.classList.toggle('poison', on);
  }

  private lastLoadout = '';
  private scorePlaced = false;
  private loadoutVersion = -1;
  private loadoutCheck = 0;
  /**
   * The loadout column down the left: an icon per slot (primary weapon, secondary weapon, boost,
   * armor; nova and other once they have something) showing what's fitted, with +N for how many
   * power-ups that slot has this sortie.
   */
  setLoadout(levels: Map<string, number>, s: Stats, version = -2): void {
    // Nothing changed (the run bumps `version` when it does): skip, but still check once a second
    // in case something changed the stats some other way.
    const now = performance.now();
    if (version === this.loadoutVersion && now - this.loadoutCheck < 1000) return;
    this.loadoutVersion = version;
    this.loadoutCheck = now;
    let key = `${s.primary}|${s.secondary}|${s.boostCharge}|${roundsElement(s)}|${warheadsElement(s)}`;
    for (const [id, n] of levels) key += `|${id}:${n}`;
    if (key === this.lastLoadout) return;
    this.lastLoadout = key;
    const groups = bySlot(levels);
    const el = document.getElementById('loadout');
    if (!el) return;
    el.innerHTML = SLOTS.map((slot) => {
      const n = groups.get(slot)!.reduce((sum, [, lv]) => sum + lv, 0);
      if (!n && !CORE_SLOTS.includes(slot)) return '';
      return `<div class="slot${n ? '' : ' empty'}" title="${SLOT_NAMES[slot]}">${slotIcon(slot, s)}${n ? `<b>+${n}</b>` : ''}</div>`;
    }).join('');
  }

  setScore(points: number): void {
    const p = Math.round(points);
    if (p === this.lastScore) return;
    this.lastScore = p;
    this.score.textContent = `SCORE ${p.toLocaleString('en-US')}`;
    // Only the salvage count's width moves it, so measuring every frame would just force a layout.
    if (!this.scorePlaced) this.placeScore();
  }

  /** The score sits just right of the salvage count (whose width changes with the number). */
  private placeScore(): void {
    if (!this.salvage.offsetWidth) return;
    this.score.style.left = `${this.salvage.offsetLeft + this.salvage.offsetWidth + 10}px`;
    this.scorePlaced = true;
  }

  /** The boss bar sits just under the mission box at the top centre. */
  private placeBossBar(): void {
    const el = document.getElementById('boss-bar');
    if (el && this.objective.offsetHeight) el.style.top = `${this.objective.offsetTop + this.objective.offsetHeight + 16}px`;
  }

  /** A short breakdown of points earned (e.g. when a sector is cleared). */
  showScore(lines: [string, number][], totals: [string, number][] = [], seconds = 5): void {
    const row = (label: string, pts: number, total: boolean) => {
      const r = document.createElement('div');
      if (total) r.className = 'total';
      const l = document.createElement('span');
      l.textContent = label;
      const v = document.createElement('b');
      v.textContent = `${total ? '' : '+'}${Math.round(pts).toLocaleString('en-US')}`;
      r.append(l, v);
      return r;
    };
    this.scorePop.replaceChildren(...lines.map(([l, p]) => row(l, p, false)), ...totals.map(([l, p]) => row(l, p, true)));
    this.scorePop.classList.add('visible');
    this.popTimer = seconds;
  }

  setSalvage(amount: number): void {
    if (amount === this.lastSalvage) return;
    this.lastSalvage = amount;
    this.salvage.textContent = `⬢ ${amount}`;
    this.placeScore();
  }

  private bossShown = '';

  /** The boss's name and health bar across the top (null hides it). */
  setBoss(name: string | null, fraction = 1): void {
    const el = document.getElementById('boss-bar')!;
    if ((name ?? '') !== this.bossShown) {
      this.bossShown = name ?? '';
      el.classList.toggle('visible', !!name);
      this.placeBossBar();
      (el.querySelector('.name') as HTMLElement).textContent = name ?? '';
    }
    if (name) (el.querySelector('.fill') as HTMLElement).style.transform = `scaleX(${Math.max(0, fraction)})`;
  }

  private fullShown = false;

  /** "SHIP FULL!" blinking at the bottom of the screen while you can't carry any more. */
  setShipFull(full: boolean): void {
    const el = document.getElementById('ship-full')!;
    if (full === this.fullShown) return;
    this.fullShown = full;
    el.classList.toggle('show', full);
  }

  /** The current mission objective, in the box at the top centre. */
  setObjective(text: string): void {
    if (text === this.lastObjective) return;
    this.lastObjective = text;
    this.objective.textContent = text;
    this.placeBossBar();
  }

  show(text: string, seconds = 2.2, big = false): void {
    this.message.classList.toggle('big', big);
    this.message.textContent = text;
    this.message.style.fontSize = '';
    if (big) this.fitWide();
    this.message.classList.add('visible');
    this.messageTimer = seconds;
  }

  /**
   * Make the big title fill 85% of the screen, both ways (like the area titles in Control):
   * try every way of breaking it into lines, and keep whichever lets the text be biggest.
   */
  private fitWide(): void {
    const m = this.message;
    const words = (m.textContent ?? '').split(' ').filter(Boolean);
    if (!words.length) return;
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = `900 100px ${getComputedStyle(m).fontFamily}`;
    const SPACING = 0.08; // letter-spacing (em), as in the CSS
    const LINE = 1.05; // line height (em)
    const width = (line: string) => ctx.measureText(line).width + line.length * SPACING * 100;
    const W = window.innerWidth * 0.85;
    const H = window.innerHeight * 0.85;
    let best = { size: 0, lines: [words.join(' ')] };
    // Every split of the words into lines (titles are short, so this is quick).
    const n = words.length;
    for (let mask = 0; mask < 1 << (n - 1); mask++) {
      const lines: string[] = [];
      let cur = words[0];
      for (let i = 1; i < n; i++) {
        if (mask & (1 << (i - 1))) {
          lines.push(cur);
          cur = words[i];
        } else cur += ' ' + words[i];
      }
      lines.push(cur);
      const widest = Math.max(...lines.map(width));
      const size = Math.min((W / widest) * 100, H / (lines.length * LINE));
      if (size > best.size) best = { size, lines };
    }
    m.replaceChildren(...best.lines.flatMap((l, i) => (i ? [document.createElement('br'), l] : [l])));
    m.style.fontSize = `${best.size}px`;
  }

  /** Take down the big message now (e.g. the mission title, when the tutorial starts). */
  hideMessage(): void {
    this.messageTimer = 0;
    this.message.classList.remove('visible');
  }

  /** Brief green glow at the screen edges when armor is restored. */
  flashHeal(): void {
    this.damage.classList.remove('hit', 'heal');
    void this.damage.offsetWidth;
    this.damage.classList.add('heal');
  }

  flashDamage(): void {
    this.damage.classList.remove('hit', 'heal');
    void this.damage.offsetWidth; // restart the CSS animation
    this.damage.classList.add('hit');
  }

  update(dt: number): void {
    if (this.messageTimer > 0) {
      this.messageTimer -= dt;
      if (this.messageTimer <= 0) this.message.classList.remove('visible');
    }
    if (this.popTimer > 0) {
      this.popTimer -= dt;
      if (this.popTimer <= 0) this.scorePop.classList.remove('visible');
    }
  }
}
