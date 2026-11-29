import { audio } from '../audio/Audio';
import { CHARACTERS, cleanName, getPilotName, NAME_MAX, type CharacterId, type Mood } from '../content/characters';
import type { Line } from '../content/dialogue';
import { portraitUrl } from './Portraits';

export interface EndOption {
  label: string;
  action?: () => void;
}

const TYPE_SPEED = 55; // characters per second

/**
 * Hades-style conversation screen: big portraits on either side (the player on the left, the
 * crew member on the right), a name banner, and text that types out. Tap to finish the line or
 * move on; choices appear as buttons. Expressions change line by line.
 */
export class ConversationUI {
  private readonly el: HTMLElement;
  private readonly left: HTMLImageElement;
  private readonly right: HTMLImageElement;
  private readonly banner: HTMLElement;
  private readonly text: HTMLElement;
  private readonly choices: HTMLElement;
  private readonly hint: HTMLElement;
  private queue: Line[] = [];
  private endOptions: EndOption[] = [];
  private full = '';
  private shown = 0;
  private typing = 0;
  private waitingChoice = false;
  private lastSrc: Record<'left' | 'right', string> = { left: '', right: '' };

  constructor(root: HTMLElement) {
    root.insertAdjacentHTML(
      'beforeend',
      `<div id="convo">
         <img class="portrait left" alt="" />
         <img class="portrait right" alt="" />
         <div class="box">
           <div class="banner"></div>
           <div class="text"></div>
           <div class="choices"></div>
           <div class="hint">▼</div>
         </div>
       </div>`,
    );
    this.el = root.querySelector('#convo') as HTMLElement;
    this.left = this.el.querySelector('.portrait.left') as HTMLImageElement;
    this.right = this.el.querySelector('.portrait.right') as HTMLImageElement;
    this.banner = this.el.querySelector('.banner') as HTMLElement;
    this.text = this.el.querySelector('.text') as HTMLElement;
    this.choices = this.el.querySelector('.choices') as HTMLElement;
    this.hint = this.el.querySelector('.hint') as HTMLElement;
    this.el.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.tap();
    });
  }

  /** Called with a choice's `action` (e.g. 'guide:armory') when the player picks it. */
  onAction?: (action: string) => void;

  get active(): boolean {
    return this.el.classList.contains('visible');
  }

  /**
   * Play a conversation with `partner`. When the lines run out, `endOptions` are offered as
   * buttons (e.g. "UPGRADES" / "LEAVE"); with none, the conversation just closes.
   */
  play(partner: CharacterId, lines: Line[], endOptions: EndOption[] = []): void {
    this.queue = [...lines];
    this.endOptions = endOptions;
    this.lastSrc = { left: '', right: '' };
    this.setPortrait('left', 'pilot', 'neutral');
    this.setPortrait('right', partner, 'neutral');
    this.el.classList.add('visible');
    document.body.classList.add('in-convo');
    this.next();
  }

  close(): void {
    window.clearInterval(this.typing);
    this.el.classList.remove('visible');
    document.body.classList.remove('in-convo');
  }

  private tap(): void {
    if (this.waitingChoice) return;
    if (this.shown < this.full.length) {
      // Finish the line instantly.
      this.shown = this.full.length;
      this.text.textContent = this.full;
      window.clearInterval(this.typing);
      this.hint.classList.add('show');
      return;
    }
    this.next();
  }

  private next(): void {
    const line = this.queue.shift();
    this.choices.replaceChildren();
    this.choices.scrollTop = 0;
    this.choices.classList.remove('more-below');
    this.waitingChoice = false;
    this.hint.classList.remove('show');

    if (!line) {
      if (this.endOptions.length === 0) {
        this.close();
        return;
      }
      // Keep the partner's last line on screen and offer the end options.
      this.showChoices(this.endOptions.map((o) => ({ text: o.label, run: () => (this.close(), o.action?.()) })));
      return;
    }

    if ('choices' in line) {
      // Light up the pilot's portrait (it's your turn), but keep the last line and banner showing.
      this.speaker('pilot', 'neutral', false);
      this.showChoices(
        line.choices.map((c) => ({
          text: c.text,
          run: () => {
            if (c.action) this.onAction?.(c.action);
            // The pilot "says" the chosen option, then the replies follow.
            this.queue.unshift({ who: 'pilot', mood: 'neutral', text: c.text }, ...(c.reply ?? []));
            this.next();
          },
        })),
      );
      return;
    }

    this.speaker(line.who, line.mood ?? 'neutral');
    this.type(line.text.replaceAll('{callsign}', getPilotName()));
  }

  /**
   * `partner` asks a question and the player types an answer (e.g. their name). `onDone` gets
   * the text, or null if they skipped.
   */
  ask(partner: CharacterId, question: string, placeholder: string, onDone: (answer: string | null) => void, initial = ''): void {
    this.queue = [];
    this.endOptions = [];
    this.lastSrc = { left: '', right: '' };
    this.setPortrait('left', 'pilot', 'neutral');
    this.setPortrait('right', partner, 'neutral');
    this.el.classList.add('visible');
    document.body.classList.add('in-convo');
    this.choices.replaceChildren();
    this.speaker(partner, 'happy');
    this.type(question);
    this.waitingChoice = true;
    const form = document.createElement('form');
    form.className = 'ask';
    form.innerHTML = `<input maxlength="${NAME_MAX}" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done" /><button type="submit">OK</button><button type="button" class="skip">SKIP</button>`;
    const input = form.querySelector('input')!;
    input.placeholder = placeholder;
    input.value = cleanName(initial);
    // Only what fits on the leaderboard: capitals, digits, spaces and . - _ (no emoji).
    input.addEventListener('input', () => {
      const v = cleanName(input.value);
      if (v !== input.value) input.value = v;
    });
    const finish = (answer: string | null) => {
      input.blur();
      this.choices.replaceChildren();
      this.close();
      onDone(answer);
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = cleanName(input.value).trim();
      if (v) finish(v);
      else input.focus();
    });
    form.querySelector('.skip')!.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      finish(null);
    });
    // Keep taps on the box from moving the conversation on.
    for (const ev of ['pointerup', 'pointerdown']) form.addEventListener(ev, (e) => e.stopPropagation());
    this.choices.appendChild(form);
    window.setTimeout(() => input.focus(), 50);
  }

  private showChoices(options: { text: string; run: () => void }[]): void {
    this.waitingChoice = true;
    for (const o of options) {
      const b = document.createElement('button');
      b.textContent = o.text;
      // The list scrolls when it's long: a finger that dragged to scroll isn't a tap.
      let downY = 0;
      let downScroll = 0;
      b.addEventListener('pointerdown', (e) => {
        downY = e.clientY;
        downScroll = this.choices.scrollTop;
      });
      b.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        if (Math.abs(e.clientY - downY) > 10 || Math.abs(this.choices.scrollTop - downScroll) > 4) return;
        o.run();
      });
      this.choices.appendChild(b);
    }
    // More options below than fit: fade the bottom edge (and say so) until scrolled down.
    const more = () => this.choices.classList.toggle('more-below', this.choices.scrollTop + this.choices.clientHeight < this.choices.scrollHeight - 4);
    this.choices.onscroll = more;
    requestAnimationFrame(more);
  }

  /** Highlight whoever is talking, update their expression and the name banner. */
  private speaker(who: CharacterId, mood: Mood, updateBanner = true): void {
    const side = who === 'pilot' ? 'left' : 'right';
    this.setPortrait(side, who, mood);
    this.left.classList.toggle('talking', side === 'left');
    this.right.classList.toggle('talking', side === 'right');
    if (!updateBanner) return;
    const c = CHARACTERS[who];
    this.banner.innerHTML = `${c.name}<span>${c.role}</span>`;
    this.banner.style.setProperty('--who', c.color);
    this.banner.classList.toggle('right', side === 'right');
  }

  private setPortrait(side: 'left' | 'right', who: CharacterId, mood: Mood): void {
    const img = side === 'left' ? this.left : this.right;
    const src = portraitUrl(who, mood);
    if (this.lastSrc[side] === src) return;
    this.lastSrc[side] = src;
    img.src = src;
    // A little bounce when the expression changes.
    img.classList.remove('bump');
    void img.offsetWidth;
    img.classList.add('bump');
  }

  private type(text: string): void {
    window.clearInterval(this.typing);
    this.full = text;
    this.shown = 0;
    this.text.textContent = '';
    this.typing = window.setInterval(() => {
      this.shown = Math.min(this.full.length, this.shown + 2);
      if (this.full[this.shown - 1] !== ' ') audio.play('talk');
      this.text.textContent = this.full.slice(0, this.shown);
      if (this.shown >= this.full.length) {
        window.clearInterval(this.typing);
        this.hint.classList.add('show');
      }
    }, 2000 / TYPE_SPEED);
  }
}
