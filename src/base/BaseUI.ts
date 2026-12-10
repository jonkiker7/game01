import { audio } from '../audio/Audio';
import { drawTally } from './RunLog';
export interface ShopRow {
  name: string;
  text: string;
  /** e.g. "LV 2/5", "OWNED", "EQUIPPED" */
  status: string;
  /** Button label, e.g. "⬢ 220", "EQUIP"; null for no button (maxed, equipped). */
  button: string | null;
  disabled?: boolean;
  onClick?: () => void;
  /** Tapping the row (not its button) shows it in the shop's preview, if it has one. */
  preview?: () => void;
  /** Highlighted as the one being previewed. */
  selected?: boolean;
  /** An extra class for the row (e.g. 'sellback'). */
  className?: string;
}

/** Home base overlays: the salvage readout and the shop panels (conversations are in Conversation.ts). */
export class BaseUI {
  private readonly shop: HTMLElement;
  private readonly salvage: HTMLElement;

  constructor(root: HTMLElement) {
    root.insertAdjacentHTML(
      'beforeend',
      `<div id="base-salvage"></div>
       <div id="room-toast"><h3></h3><span></span></div>
       <div id="guide-tag"></div>
       <div id="shop" class="overlay"><div class="panel"><div class="head"><h2></h2><span class="wallet"></span><button class="x" aria-label="Close">✕</button></div><div class="body"><div class="rows"></div></div><button class="close">DONE ▸</button></div></div>`,
    );
    this.shop = root.querySelector('#shop') as HTMLElement;
    this.salvage = root.querySelector('#base-salvage') as HTMLElement;
    // Close with DONE, the ✕, or by tapping outside the panel.
    for (const sel of ['.close', '.x']) {
      this.shop.querySelector(sel)!.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        this.closeShop();
      });
    }
    this.shop.addEventListener('pointerup', (e) => {
      if (e.target === this.shop) this.closeShop();
    });
  }

  get busy(): boolean {
    return this.shop.classList.contains('visible');
  }

  private toastTimer = 0;
  /** The run tally card is showing. */
  tallyOpen = false;

  /**
   * The run tally card. Back from a sortie (`tick`), the count ticks up by one as a new tally mark
   * is drawn in; read from the board in your quarters, it just shows. `beatOn` (> 0) adds which
   * run the game was first beaten on; `firstWin` makes that the headline. Closes after a few
   * seconds or on a tap, then `onClose`.
   */
  showRunTally(runs: number, beatOn: number, firstWin: boolean, onClose?: () => void, tick = true): void {
    document.getElementById('run-tally')?.remove();
    const el = document.createElement('div');
    el.id = 'run-tally';
    el.innerHTML = `<div class="card"><span class="label">SORTIES FLOWN</span><b class="num"></b><canvas></canvas><span class="beat"></span></div>`;
    document.getElementById('hud')!.appendChild(el);
    this.tallyOpen = true;
    const num = el.querySelector('.num') as HTMLElement;
    const beat = el.querySelector('.beat') as HTMLElement;
    const canvas = el.querySelector('canvas') as HTMLCanvasElement;
    const marks = Math.min(runs, 50); // five rows of ten fit the card; the number tells the rest
    const perRow = 5;
    const rows = Math.ceil(Math.ceil(Math.max(1, marks) / 5) / perRow);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = 26;
    canvas.width = Math.round(perRow * (size * 0.28 * 3 + size * 0.75) * dpr + 20 * dpr);
    canvas.height = Math.round((rows * size * 1.35 + 8) * dpr);
    canvas.style.width = `${canvas.width / dpr}px`;
    const ctx = canvas.getContext('2d')!;
    // `k`: how far the newest mark is drawn in (1 = all of it).
    const paint = (k: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawTally(ctx, marks - 1, k, 12, 4, size, '#f2c46d', perRow);
    };
    num.textContent = String(tick ? runs - 1 : runs);
    paint(tick ? 0 : 1);
    if (firstWin) beat.textContent = `GAME BEATEN IN ${beatOn} ${beatOn === 1 ? 'RUN' : 'RUNS'}!`;
    else if (beatOn > 0) beat.textContent = `First beaten on run #${beatOn}`;
    beat.classList.toggle('big', firstWin);
    if (!firstWin) beat.classList.add('show');
    requestAnimationFrame(() => el.classList.add('show'));

    // After a moment, the new mark is drawn in and the number ticks up.
    let raf = 0;
    if (tick) {
      const t0 = performance.now() + 550;
      const step = (now: number) => {
        const k = Math.min(1, Math.max(0, (now - t0) / 380));
        if (k > 0) paint(k);
        if (k < 1) {
          raf = requestAnimationFrame(step);
          return;
        }
        num.textContent = String(runs);
        num.classList.add('pop');
        beat.classList.add('show');
      };
      raf = requestAnimationFrame(step);
    }

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      el.classList.remove('show');
      window.setTimeout(() => el.remove(), 300);
      this.tallyOpen = false;
      onClose?.();
    };
    const timer = window.setTimeout(close, firstWin ? 4800 : 3200);
    el.addEventListener('pointerup', close);
  }

  /** Big room name that fades in when you walk into a room. */
  toast(title: string, sub: string): void {
    const t = document.getElementById('room-toast')!;
    t.querySelector('h3')!.textContent = title;
    t.querySelector('span')!.textContent = sub;
    t.classList.remove('show');
    void t.offsetWidth;
    t.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 2200);
  }

  /** "Guiding to …" readout while BOLT's waypoint is active (null hides it). */
  setGuide(text: string | null): void {
    const g = document.getElementById('guide-tag')!;
    g.textContent = text ?? '';
    g.classList.toggle('show', !!text);
  }

  setSalvage(n: number): void {
    this.salvage.textContent = `⬢ ${n} SALVAGE`;
    const wallet = this.shop.querySelector('.wallet');
    if (wallet) wallet.textContent = `⬢ ${n}`;
  }

  private onShopClose: (() => void) | null = null;

  /**
   * Open a shop. `side` is an optional panel shown to the right of the list (the Outfitter's
   * pilot preview); rows with `preview` show themselves there when tapped.
   */
  openShop(title: string, rows: () => ShopRow[], onClose?: () => void, side?: HTMLElement): void {
    (this.shop.querySelector('h2') as HTMLElement).textContent = title;
    this.onShopClose = onClose ?? null;
    const body = this.shop.querySelector('.body') as HTMLElement;
    body.querySelector('.preview')?.remove();
    if (side) body.appendChild(side);
    this.shop.classList.toggle('with-preview', !!side);
    const render = () => {
      const list = this.shop.querySelector('.rows') as HTMLElement;
      list.replaceChildren();
      for (const r of rows()) {
        const row = document.createElement('div');
        row.className = r.selected ? 'row selected' : 'row';
        if (r.className) row.classList.add(r.className);
        if (r.preview) {
          row.classList.add('tappable');
          row.addEventListener('pointerup', (e) => {
            e.stopPropagation();
            audio.play('uiTap');
            r.preview!();
            render();
          });
        }
        row.innerHTML = `<div class="info"><b>${r.name}</b><span>${r.text}</span></div><div class="status">${r.status}</div>`;
        if (r.button) {
          const b = document.createElement('button');
          b.textContent = r.button;
          b.disabled = !!r.disabled;
          b.addEventListener('pointerup', (e) => {
            e.stopPropagation();
            if (b.disabled) return void audio.play('uiDeny');
            audio.play(r.button?.startsWith('⬢') ? 'buy' : 'uiConfirm');
            r.onClick?.();
            r.preview?.();
            render();
          });
          row.appendChild(b);
        }
        list.appendChild(row);
      }
    };
    render();
    this.shop.classList.add('visible');
  }

  closeShop(): void {
    this.shop.classList.remove('visible');
    const cb = this.onShopClose;
    this.onShopClose = null;
    cb?.();
  }
}
