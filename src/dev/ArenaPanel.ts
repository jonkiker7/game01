import type { BossId } from '../game/Bosses';
import type { Planet } from '../game/run/Run';

/**
 * The battle arena's spawn panel (dev): a small drop-down on the right, under the radar. Pick a
 * planet, an enemy and how many, then SPAWN; CLEAR removes everything. Only shown in the arena.
 */
export interface ArenaHooks {
  planet: () => Planet;
  setPlanet: (p: Planet) => void;
  spawn: (what: string, count: number) => void;
  clear: () => void;
  setInvincible: (on: boolean) => void;
}

const GROUPS: [string, [string, string][]][] = [
  ['The Swarm', [['drone', 'Drone'], ['swarmer', 'Swarmer'], ['hive', 'Hive'], ['lancer', 'Lancer'], ['sniper', 'Sniper'], ['minelayer', 'Mine Layer']]],
  ['Ground', [['pulsar', 'Pulsar'], ['crawler', 'Shield Crawler']]],
  ['Jungle', [['thornbloom', 'Thornbloom'], ['sporecap', 'Sporecap']]],
  ['Desert', [['vulture', 'Carrion Vulture'], ['beetle', 'Stink Beetle']]],
  ['Ice', [['owl', 'Snow Owl'], ['drifter', 'Frost Drifter']]],
  [
    'Bosses',
    (
      [
        ['titan', 'Jungle Titan'],
        ['worm', 'Sandworm'],
        ['wyrm', 'Frost Wyrm'],
        ['flyer', 'Skyreaver'],
        ['tank', 'Juggernaut'],
      ] as [BossId, string][]
    ).map(([id, name]): [string, string] => [`boss:${id}`, name]),
  ],
];

const CSS = `
#arena-panel {
  position: fixed;
  top: calc(140px + env(safe-area-inset-top));
  right: calc(12px + var(--safe-r, 0px));
  z-index: 50;
  width: 190px;
  font: 12px/1.3 system-ui, sans-serif;
  color: #eef;
  background: rgba(14, 10, 30, 0.88);
  border: 1px solid rgba(160, 140, 255, 0.5);
  border-radius: 8px;
  touch-action: manipulation;
  user-select: none;
}
#arena-panel .head {
  padding: 6px 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  cursor: pointer;
}
#arena-panel .body { padding: 0 8px 8px; display: grid; gap: 6px; }
#arena-panel.closed .body { display: none; }
#arena-panel.closed { width: auto; }
#arena-panel select, #arena-panel button {
  font: inherit;
  color: inherit;
  background: rgba(40, 30, 80, 0.9);
  border: 1px solid rgba(160, 140, 255, 0.5);
  border-radius: 5px;
  padding: 5px 6px;
  width: 100%;
}
#arena-panel .row { display: flex; gap: 6px; }
#arena-panel .row > * { flex: 1; }
#arena-panel .spawn { background: #5b3fd6; font-weight: 700; }
#arena-panel label { display: flex; align-items: center; gap: 6px; }
#arena-panel label input { width: auto; }
`;

export class ArenaPanel {
  private readonly el: HTMLElement;
  private readonly planetSel: HTMLSelectElement;

  constructor(private readonly h: ArenaHooks) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.el = document.createElement('div');
    this.el.id = 'arena-panel';
    this.el.className = 'closed';
    const options = GROUPS.map(
      ([label, list]) => `<optgroup label="${label}">${list.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</optgroup>`,
    ).join('');
    this.el.innerHTML = `
      <div class="head">⚔ ARENA ▸</div>
      <div class="body">
        <select class="planet">
          <option value="jungle">Planet: Jungle</option>
          <option value="desert">Planet: Desert</option>
          <option value="ice">Planet: Ice</option>
        </select>
        <select class="enemy">${options}</select>
        <div class="row">
          <select class="count">${[1, 2, 3, 5, 10].map((n) => `<option value="${n}">× ${n}</option>`).join('')}</select>
          <button class="spawn">SPAWN</button>
        </div>
        <div class="row">
          <button class="clear">CLEAR ALL</button>
        </div>
        <label><input type="checkbox" class="god" /> Invincible</label>
      </div>`;
    document.body.appendChild(this.el);
    // Taps here never reach the game's controls underneath.
    for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'mousedown']) this.el.addEventListener(ev, (e) => e.stopPropagation());
    const q = <T extends HTMLElement>(sel: string) => this.el.querySelector(sel) as T;
    const head = q<HTMLElement>('.head');
    // Folded, it's a small tab clear of the fire buttons; it folds itself after SPAWN or CLEAR
    // so you can fight straight away.
    const fold = (closed: boolean) => {
      this.el.classList.toggle('closed', closed);
      head.textContent = closed ? '⚔ ARENA ▸' : '⚔ ARENA ▾';
    };
    head.addEventListener('click', () => fold(!this.el.classList.contains('closed')));
    this.planetSel = q<HTMLSelectElement>('.planet');
    this.planetSel.addEventListener('change', () => h.setPlanet(this.planetSel.value as Planet));
    const enemy = q<HTMLSelectElement>('.enemy');
    const count = q<HTMLSelectElement>('.count');
    q<HTMLButtonElement>('.spawn').addEventListener('click', () => {
      h.spawn(enemy.value, Number(count.value));
      fold(true);
    });
    q<HTMLButtonElement>('.clear').addEventListener('click', () => {
      h.clear();
      fold(true);
    });
    const god = q<HTMLInputElement>('.god');
    god.addEventListener('change', () => h.setInvincible(god.checked));
    this.show(false);
  }

  show(on: boolean): void {
    this.el.style.display = on ? '' : 'none';
    if (on) this.planetSel.value = this.h.planet();
  }
}
