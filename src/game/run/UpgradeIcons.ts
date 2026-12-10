import { type Element, roundsElement, type Stats, warheadsElement } from './Upgrades';

/**
 * Little SVG icons for the sortie's power-ups: one per slot (primary weapon, secondary weapon,
 * boost, armor, nova, other) for the loadout column on the left of the screen, and one per
 * power-up for the pause menu. Each is a base shape (a bullet, a missile, a shield...) in its
 * colour, often with a small badge in the corner saying what kind of upgrade it is (faster,
 * bigger, +1...). Element upgrades take their element's colour: Cryo Rounds is a blue bullet,
 * Cryo Warheads a blue missile.
 */

export type Slot = 'primary' | 'secondary' | 'boost' | 'armor' | 'nova' | 'other';

export const SLOT_NAMES: Record<Slot, string> = {
  primary: 'Primary weapon',
  secondary: 'Secondary weapon',
  boost: 'Boost',
  armor: 'Armor',
  nova: 'Nova',
  other: 'Other',
};

/** The slots in the order they're listed (the left column and the pause menu). */
export const SLOTS: Slot[] = ['primary', 'secondary', 'boost', 'armor', 'nova', 'other'];
/** Always shown in the left column, even with nothing taken yet; 'other' only once it has something. */
export const CORE_SLOTS: Slot[] = ['primary', 'secondary', 'boost', 'armor', 'nova'];

const GOLD = '#f2c46d';
const BOOST_BLUE = '#6fb4ff';
const ARMOR_GREEN = '#7fe0a0';
const NOVA_PURPLE = '#c48cff';
const SALVAGE_CYAN = '#6ff7ff';
export const ELEMENT_COLORS: Record<Element, string> = { arc: '#ffe45c', cryo: '#7fd6ff', plasma: '#ff8a3d' };

// ---------------------------------------------------------------- shapes (24 x 24)

type Shape =
  | 'bullet'
  | 'triple'
  | 'missile'
  | 'bomb'
  | 'cluster'
  | 'swarm'
  | 'scatter'
  | 'rail'
  | 'boost'
  | 'ring'
  | 'shield'
  | 'shield2'
  | 'nova'
  | 'bolt'
  | 'snow'
  | 'flame'
  | 'hex'
  | 'star';

/** Filled parts take the colour; `line` parts are strokes in the colour. */
const SHAPES: Record<Shape, { fill?: string; line?: string; accent?: string }> = {
  bullet: { fill: 'M8.5 21V11.5C8.5 7.5 12 3 12 3s3.5 4.5 3.5 8.5V21z', line: 'M8.5 17.5h7' },
  triple: {
    fill: 'M10 21v-8c0-3 2-6 2-6s2 3 2 6v8zM3.5 20.5l1.4-7.3c.6-2.9 3.1-5.3 3.1-5.3s1.2 3.2.6 6.1l-1.4 7.3zM20.5 20.5l-1.4-7.3c-.6-2.9-3.1-5.3-3.1-5.3s-1.2 3.2-.6 6.1l1.4 7.3z',
  },
  missile: { fill: 'M10 18V8.5L12 3l2 5.5V18zM10 13.5 6.5 18v3l3.5-2.2zM14 13.5l3.5 4.5v3L14 18.8z', line: 'M12 19v3' },
  bomb: { fill: 'M12 22a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM10 9.5V6h4v3.5z', line: 'M12 6V3.5' },
  cluster: { fill: 'M12 15a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM5 21.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM12 22.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM19 21.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' },
  swarm: {
    fill: 'M4 20v-7l2-4 2 4v7zM10 18V9l2-5 2 5v9zM16 20v-7l2-4 2 4v7z',
    line: 'M6 21v2M12 19v2.5M18 21v2',
  },
  scatter: {
    fill: 'M12 9.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM3.5 5.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM20.5 5.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM12 4a1.8 1.8 0 1 0 0-3.6A1.8 1.8 0 0 0 12 4zM9.5 22h5l-1-8h-3z',
  },
  rail: { fill: 'M10.6 22.5V6L12 1l1.4 5v16.5z', accent: 'M7.5 9.5h9M7.5 14h9M7.5 18.5h9' },
  boost: { line: 'M5 12.5 12 5.5l7 7M5 19.5l7-7 7 7' },
  ring: { line: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 1.5v2.5M12 20v2.5M1.5 12H4M20 12h2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8' },
  shield: { fill: 'M12 2.5l7.5 3v6.2c0 4.7-3.2 8.2-7.5 9.8-4.3-1.6-7.5-5.1-7.5-9.8V5.5z', line: 'M12 6v11' },
  // A shield inside a second shield's outline (Reinforced Hull).
  shield2: {
    accent: 'M12 1l9 3.5v7.3c0 5.5-3.8 9.6-9 11.4-5.2-1.8-9-5.9-9-11.4V4.5z',
    fill: 'M12 5.2l5.3 2.1v4.3c0 3.3-2.2 5.8-5.3 6.9-3.1-1.1-5.3-3.6-5.3-6.9V7.3z',
  },
  nova: { fill: 'M12 1.5l2.4 7.1 7.1 2.4-7.1 2.4L12 20.5l-2.4-7.1L2.5 11l7.1-2.4z', line: 'M5.5 4.5l2.5 2.5M18.5 4.5 16 7M5.5 17.5 8 15M18.5 17.5 16 15' },
  bolt: { fill: 'M14 1.5 4.5 13.5H11L9.5 22.5l10-13H13z' },
  snow: { line: 'M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5' },
  flame: { fill: 'M12 1.5c1 4.5 7 6.5 7 13a7 7 0 0 1-14 0c0-3.5 2.2-5.7 3.5-7.7.2 2.2 1.3 3.4 2.6 3.7-.4-3.4.1-6.2.9-9z' },
  hex: { fill: 'M12 2l8.5 5v10L12 22l-8.5-5V7z', line: 'M12 7.5l4 2.3v4.4L12 16.5l-4-2.3V9.8z' },
  star: { fill: 'M12 2l2.9 6.3 6.8.7-5.1 4.6 1.5 6.7L12 16.9l-6.1 3.4 1.5-6.7L2.3 9l6.8-.7z' },
};

/** Small corner badges: what kind of upgrade it is. */
type Badge = 'plus' | 'fast' | 'up' | 'big' | 'clock' | 'heal' | 'bolt' | 'snow' | 'flame';
const BADGES: Record<Badge, { fill?: string; line?: string }> = {
  plus: { line: 'M18.5 15v7M15 18.5h7' },
  fast: { line: 'M15.5 15.5l2.5 3-2.5 3M19 15.5l2.5 3-2.5 3' },
  up: { line: 'M18.5 22v-6.5M15.5 18l3-3 3 3' },
  big: { line: 'M18.5 14.5v8M14.5 18.5h8M15.7 15.7l5.6 5.6M21.3 15.7l-5.6 5.6' },
  clock: { line: 'M18.5 22a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM18.5 16.7v1.8l1.3 1' },
  heal: { line: 'M18.5 15v7M15 18.5h7' },
  bolt: { fill: 'M19.5 14l-4 5h2.5l-.8 4 4.3-5.5h-2.6z' },
  snow: { line: 'M18.5 14.5v8M15 16.5l7 4M15 20.5l7-4' },
  flame: { fill: 'M18.5 14c.4 1.8 3 2.7 3 5.3a3 3 0 0 1-6 0c0-1.5 1-2.4 1.5-3.2.1.9.6 1.4 1.1 1.5-.2-1.4 0-2.6.4-3.6z' },
};
const BADGE_COLORS: Partial<Record<Badge, string>> = { heal: '#7fe0a0', bolt: ELEMENT_COLORS.arc, snow: ELEMENT_COLORS.cryo, flame: ELEMENT_COLORS.plasma };

function drawPart(part: { fill?: string; line?: string; accent?: string }, color: string, width = 2): string {
  let out = '';
  // Accents: coloured strokes drawn first, under the filled body (the Rail Lance's coils).
  if (part.accent) {
    out += `<path d="${part.accent}" fill="none" stroke="#140812" stroke-width="4.2" stroke-linecap="round"/>`;
    out += `<path d="${part.accent}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`;
  }
  // A dark outline under every part, so the icons read over any background.
  if (part.fill) out += `<path d="${part.fill}" fill="${color}" stroke="#140812" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke"/>`;
  if (part.line) {
    out += `<path d="${part.line}" fill="none" stroke="#140812" stroke-width="${width + 2.4}" stroke-linecap="round" stroke-linejoin="round"/>`;
    out += `<path d="${part.line}" fill="none" stroke="${part.fill ? '#140812' : color}" stroke-width="${part.fill ? 1.4 : width}" stroke-linecap="round" stroke-linejoin="round"${part.fill ? ' opacity="0.55"' : ''}/>`;
  }
  return out;
}

/** An icon as an SVG string: a shape in a colour, with an optional corner badge. */
export function icon(shape: Shape, color: string, badge?: Badge): string {
  let body = drawPart(SHAPES[shape], color);
  if (badge) {
    const b = BADGES[badge];
    body += `<circle cx="18.5" cy="18.5" r="5.6" fill="#140812"/>`;
    body += drawPart(b, BADGE_COLORS[badge] ?? '#fff6dc', 1.8);
  }
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}

// ---------------------------------------------------------------- which slot, which icon

const ELEMENT_BADGE: Record<Element, Badge> = { arc: 'bolt', cryo: 'snow', plasma: 'flame' };
const ELEMENT_OF = (id: string): Element | null => (['arc', 'cryo', 'plasma'] as Element[]).find((e) => id.startsWith(`${e}-`)) ?? null;
const BURST_ELEMENT: Record<string, Element> = { frost: 'cryo', flame: 'plasma', arc: 'arc' };

/** Which slot a power-up belongs to. */
export function slotOf(id: string): Slot {
  if (/^(hot-barrels|heavy-rounds|split-shot)$/.test(id) || /-rounds$/.test(id) || /^w-(scatter|rail)/.test(id)) return 'primary';
  if (/^(extra-rack|quick-loader|big-bang)$/.test(id) || /-warheads$/.test(id) || /^w-(cluster|swarm)/.test(id)) return 'secondary';
  if (/^(afterburner|ramjet|overdrive)$/.test(id) || /^b-/.test(id)) return 'boost';
  if (/^(reinforced-hull|nano-repair)$/.test(id)) return 'armor';
  if (/^(capacitor|overload)$/.test(id)) return 'nova';
  return 'other';
}

/** The icon for one power-up. */
export function upgradeIcon(id: string): string {
  const plus = id.endsWith('-plus') ? 'plus' : undefined;
  const el = ELEMENT_OF(id);
  if (el && id.endsWith('-rounds')) return icon('bullet', ELEMENT_COLORS[el], ELEMENT_BADGE[el]);
  if (el && id.endsWith('-warheads')) return icon('missile', ELEMENT_COLORS[el], ELEMENT_BADGE[el]);
  const burst = /^b-(frost|flame|arc)/.exec(id);
  if (burst) return icon('ring', ELEMENT_COLORS[BURST_ELEMENT[burst[1]]], plus);
  switch (id.replace(/-plus$/, '')) {
    case 'hot-barrels':
      return icon('bullet', GOLD, 'fast');
    case 'heavy-rounds':
      return icon('bullet', GOLD, 'up');
    case 'split-shot':
      return icon('triple', GOLD);
    case 'extra-rack':
      return icon('missile', GOLD, 'plus');
    case 'quick-loader':
      return icon('missile', GOLD, 'clock');
    case 'big-bang':
      return icon('missile', GOLD, 'big');
    case 'reinforced-hull':
      return icon('shield2', ARMOR_GREEN);
    case 'nano-repair':
      return icon('shield', ARMOR_GREEN, 'heal');
    case 'salvager':
      return icon('hex', SALVAGE_CYAN, 'up');
    case 'afterburner':
      return icon('boost', BOOST_BLUE, 'clock');
    case 'ramjet':
      return icon('boost', BOOST_BLUE, 'big');
    case 'overdrive':
      return icon('boost', BOOST_BLUE, 'fast');
    case 'capacitor':
      return icon('nova', NOVA_PURPLE, 'clock');
    case 'overload':
      return icon('nova', NOVA_PURPLE, 'big');
    case 'static-field':
      return icon('bolt', ELEMENT_COLORS.arc, 'clock');
    case 'frostbite':
      return icon('snow', ELEMENT_COLORS.cryo, 'up');
    case 'meltdown':
      return icon('flame', ELEMENT_COLORS.plasma, 'big');
    case 'superconductor':
      return icon('bolt', ELEMENT_COLORS.cryo, 'snow');
    case 'thermal-shock':
      return icon('flame', ELEMENT_COLORS.plasma, 'snow');
    case 'w-scatter':
      return icon('scatter', GOLD, plus);
    case 'w-rail':
      return icon('rail', GOLD, plus);
    case 'w-cluster':
      return icon('cluster', GOLD, plus);
    case 'w-swarm':
      return icon('swarm', GOLD, plus);
  }
  return icon('star', GOLD);
}

/** The icon for a slot, showing what's fitted now (its weapon, and its element's colour). */
export function slotIcon(slot: Slot, s: Stats): string {
  switch (slot) {
    case 'primary': {
      const el = roundsElement(s);
      const shape: Shape = s.primary === 'scatter' ? 'scatter' : s.primary === 'rail' ? 'rail' : 'bullet';
      return icon(shape, el ? ELEMENT_COLORS[el] : GOLD);
    }
    case 'secondary': {
      const el = warheadsElement(s);
      const shape: Shape = s.secondary === 'cluster' ? 'cluster' : s.secondary === 'swarm' ? 'swarm' : s.secondary === 'bomb' ? 'bomb' : 'missile';
      return icon(shape, el ? ELEMENT_COLORS[el] : GOLD);
    }
    case 'boost':
      return icon('boost', s.boostCharge !== 'none' ? ELEMENT_COLORS[BURST_ELEMENT[s.boostCharge]] : BOOST_BLUE);
    case 'armor':
      return icon('shield', ARMOR_GREEN);
    case 'nova':
      return icon('nova', NOVA_PURPLE);
    case 'other':
      return icon('star', GOLD);
  }
}

/** Power-ups taken, grouped by slot, in the order they're listed. */
export function bySlot(levels: Map<string, number>): Map<Slot, [string, number][]> {
  const out = new Map<Slot, [string, number][]>(SLOTS.map((s) => [s, []]));
  for (const [id, n] of levels) if (n > 0) out.get(slotOf(id))!.push([id, n]);
  return out;
}
