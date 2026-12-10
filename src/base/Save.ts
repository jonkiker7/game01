import { getPilotName } from '../content/characters';
import type { ShipDesignId } from '../game/ShipDesigns';
import type { Stats } from '../game/run/Upgrades';
import { CONTRACT_TEMPLATES, type ContractClient, contractReward, type ContractType } from '../content/contracts';

/** A job from the contract board, tied to one sector of your next sortie. */
export interface Contract {
  id: string;
  type: ContractType;
  client: ContractClient;
  title: string;
  text: string;
  goal: string;
  sector: number;
  reward: number;
}

/** Everything that persists between runs (stored in this browser's local storage). */
export interface SaveData {
  salvage: number;
  /** Permanent upgrade levels bought from the Quartermaster. */
  perks: Record<string, number>;
  ships: ShipDesignId[];
  ship: ShipDesignId;
  suits: string[];
  suit: string;
  helmets: string[];
  helmet: string;
  /** How the last sortie went (NPCs comment on it). */
  lastRun: { won: boolean; sectors: number; kills: number } | null;
  runs: number;
  wins: number;
  /** Best sortie score. */
  best: number;
  /** Whether you've been offered the flight tutorial (asked once, on your first launch). */
  tutorialAsked: boolean;
  /** The name you gave BOLT ('' = not given: you're PLAYER 1), and whether BOLT has asked. */
  pilotName: string;
  nameAsked: boolean;
  /** Beaten the last planet's boss at least once (unlocks the harder difficulty). */
  beatGame: boolean;
  /** Which run you first beat the game on (0 = not yet; saves from before this was kept have 0). */
  firstWinRun: number;
  /** Whether BOLT has offered the harder difficulty yet, and whether it's on. */
  hardOffered: boolean;
  hardMode: boolean;
  /** The station's leaderboard (top 10), you and other pilots. */
  leaderboard: LeaderEntry[];
  deaths: number;
  /** Conversations already heard (see src/content/dialogue.ts). */
  seen: string[];
  /** The contract board: offers on the board, the one you've taken, and how many you've finished. */
  contracts: {
    offers: Contract[];
    active: Contract | null;
    done: number;
    byClient: Record<string, number>;
  };
}

const KEY = 'star-rotor-save';
const OLD_SALVAGE_KEY = 'star-rotor-salvage';

export interface LeaderEntry {
  name: string;
  score: number;
  /** Your own entries (highlighted on the board). */
  you?: boolean;
}

const BOARD_SIZE = 10;

/** Other pilots already on the board, so there's something to beat. */
const SEED_LEADERBOARD: LeaderEntry[] = [
  { name: 'VEX', score: 42600 },
  { name: 'NOVA-7', score: 37300 },
  { name: 'KITE', score: 33200 },
  { name: 'ROOK JR.', score: 29800 },
  { name: 'HALCYON', score: 26000 },
  { name: 'MOTH', score: 22800 },
  { name: 'ZERO-ONE', score: 19200 },
  { name: 'SABLE', score: 16000 },
  { name: 'PIXIE', score: 12600 },
  { name: 'GRUNT', score: 9600 },
];
/** The last missions before the boss that a contract can name (warm-ups and regular missions). */
const CONTRACT_SECTORS = 7;

/** Add a sortie's score to the leaderboard; returns your rank (1-based) or 0 if it didn't place. */
export function addToLeaderboard(save: SaveData, score: number): number {
  if (score <= 0) return 0;
  const entry: LeaderEntry = { name: getPilotName(), score, you: true };
  const board = [...save.leaderboard, entry].sort((a, b) => b.score - a.score).slice(0, BOARD_SIZE);
  save.leaderboard = board;
  return board.indexOf(entry) + 1;
}

/** A brand-new save (nothing bought, no salvage). */
export function freshSave(): SaveData {
  return fresh();
}

function fresh(): SaveData {
  return {
    salvage: 0,
    perks: {},
    ships: ['b'],
    ship: 'b',
    suits: ['standard'],
    suit: 'standard',
    helmets: ['dome'],
    helmet: 'dome',
    lastRun: null,
    best: 0,
    tutorialAsked: false,
    pilotName: '',
    nameAsked: false,
    beatGame: false,
    firstWinRun: 0,
    hardOffered: false,
    hardMode: false,
    leaderboard: SEED_LEADERBOARD.map((e) => ({ ...e })),
    runs: 0,
    wins: 0,
    deaths: 0,
    seen: [],
    contracts: { offers: rollContracts(), active: null, done: 0, byClient: {} },
  };
}

/** Three fresh offers for the contract board: one from each crew member, different kinds. */
export function rollContracts(): Contract[] {
  const clients: ContractClient[] = ['rook', 'juno', 'pip'];
  const types: ContractType[] = ['retrieve', 'hunt', 'uplink'].sort(() => Math.random() - 0.5) as ContractType[];
  return clients.map((client, i) => {
    const options = CONTRACT_TEMPLATES.filter((t) => t.client === client && t.type === types[i]);
    const t = options[Math.floor(Math.random() * options.length)];
    const sector = 1 + Math.floor(Math.random() * CONTRACT_SECTORS); // any mission before the boss
    return {
      id: `${t.type}-${client}-${Date.now().toString(36)}-${i}`,
      type: t.type,
      client,
      title: t.title,
      text: t.text.replaceAll('{sector}', String(sector)),
      goal: t.goal,
      sector,
      reward: contractReward(t.type, sector),
    };
  });
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const loaded = { ...fresh(), ...JSON.parse(raw) } as SaveData;
      // Keep contracts within the missions before the boss.
      if (!loaded.contracts.offers?.length || loaded.contracts.offers.some((o) => o.sector > CONTRACT_SECTORS)) loaded.contracts.offers = rollContracts();
      const a = loaded.contracts.active;
      if (a && a.sector > CONTRACT_SECTORS) {
        a.sector = CONTRACT_SECTORS;
        a.text = a.text.replace(/sector \d+/, `sector ${CONTRACT_SECTORS}`);
      }
      // Sorties got longer (warm-ups, then 4 missions, then the boss): rival scores grow to match.
      if (loaded.leaderboard.some((e) => e.name === 'VEX' && (e.score === 18420 || e.score === 31300))) {
        const you = loaded.leaderboard.filter((e) => e.you);
        loaded.leaderboard = [...SEED_LEADERBOARD.map((e) => ({ ...e })), ...you].sort((x, y) => y.score - x.score).slice(0, BOARD_SIZE);
      }
      return loaded;
    }
    // Carry over salvage banked before home base existed.
    const old = Number(localStorage.getItem(OLD_SALVAGE_KEY) ?? 0) || 0;
    return { ...fresh(), salvage: old };
  } catch {
    return fresh();
  }
}

export function writeSave(s: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode: progress just isn't saved */
  }
}

// ---------------------------------------------------------------- Quartermaster perks

export interface Perk {
  id: string;
  name: string;
  text: string;
  costs: number[]; // one cost per level
  apply(stats: Stats, level: number): void;
}

/**
 * Each level costs about `growth` times the last, rounded to a tidy number (10s, or 50s past
 * 1,000), so the first levels are cheap and the last ones are a real saving-up goal.
 */
function levelCosts(base: number, levels: number, growth = 1.8): number[] {
  return Array.from({ length: levels }, (_, i) => {
    const c = base * Math.pow(growth, i);
    const step = c >= 1000 ? 50 : 10;
    return Math.round(c / step) * step;
  });
}

/** Selling upgrades back to the Quartermaster returns this share of what they cost. */
export const PERK_REFUND = 0.75;

/** What selling every upgrade back returns: PERK_REFUND of the salvage spent on them, rounded down. */
export function perkRefund(perks: Record<string, number>): number {
  let spent = 0;
  for (const p of PERKS) {
    const n = Math.min(perks[p.id] ?? 0, p.costs.length);
    for (let i = 0; i < n; i++) spent += p.costs[i];
  }
  return Math.floor(spent * PERK_REFUND);
}

/** Permanent upgrades: bought with salvage, applied at the start of every sortie. */
export const PERKS: Perk[] = [
  // ---- Hull: staying alive
  {
    id: 'plating',
    name: 'Hull Plating',
    text: '+15 max armor per level.',
    costs: levelCosts(100, 5),
    apply: (s, n) => (s.maxArmor += 15 * n),
  },
  {
    id: 'reactive',
    name: 'Reactive Armor',
    text: 'Take 5% less damage per level.',
    costs: levelCosts(200, 4),
    apply: (s, n) => (s.damageTakenMul *= 1 - 0.05 * n),
  },
  {
    id: 'repairs',
    name: 'Field Repairs',
    text: 'Repair 6% of your max armor per level after every mission you clear.',
    costs: levelCosts(150, 3),
    apply: (s, n) => (s.fieldRepair += 0.06 * n),
  },
  {
    id: 'secondwind',
    name: 'Second Wind',
    text: 'Once per sortie per level, when you would be shot down, come back with 40% armor instead.',
    costs: levelCosts(600, 3, 2.5),
    apply: (s, n) => (s.secondWinds += n),
  },
  // ---- Weapons
  {
    id: 'calibration',
    name: 'Gun Calibration',
    text: '+8% gun damage per level.',
    costs: levelCosts(100, 5),
    apply: (s, n) => (s.gunDamage *= 1 + 0.08 * n),
  },
  {
    id: 'firststrike',
    name: 'First Strike',
    text: '+15% damage per level to enemies you haven\'t hit yet.',
    costs: levelCosts(180, 3),
    apply: (s, n) => (s.firstStrike += 0.15 * n),
  },
  {
    id: 'rack',
    name: 'Expanded Rack',
    text: 'Carry +1 missile (or bomb) per level.',
    costs: levelCosts(400, 2),
    apply: (s, n) => (s.missileMax += n),
  },
  {
    id: 'capacitor',
    name: 'Nova Capacitor',
    text: 'Nova charges 15% faster per level.',
    costs: levelCosts(150, 3),
    apply: (s, n) => (s.specialChargeMul *= 1 + 0.15 * n),
  },
  // ---- Flight
  {
    id: 'thrusters',
    name: 'Tuned Thrusters',
    text: 'Boost recharges 10% faster per level.',
    costs: levelCosts(140, 3),
    apply: (s, n) => (s.boostCooldown *= Math.pow(0.9, n)),
  },
  {
    id: 'twin',
    name: 'Twin Thrusters',
    text: 'Hold +1 boost charge per level, to boost again straight away.',
    costs: levelCosts(500, 2, 2.5),
    apply: (s, n) => (s.boostCharges += n),
  },
  // ---- Salvage and luck
  {
    id: 'scavenger',
    name: 'Scavenger Protocol',
    text: '+15% salvage earned per level.',
    costs: levelCosts(200, 3),
    apply: (s, n) => (s.salvageMul *= 1 + 0.15 * n),
  },
  {
    id: 'tractor',
    name: 'Tractor Beam',
    text: 'Healing orbs fly to you from 50% farther away per level.',
    costs: levelCosts(120, 2),
    apply: (s, n) => (s.magnetMul *= 1 + 0.5 * n),
  },
  {
    id: 'requisition',
    name: 'Requisition',
    text: 'Reroll a power-up offer once per sortie per level.',
    costs: levelCosts(250, 3),
    apply: (s, n) => (s.rerolls += n),
  },
];

export function applyPerks(stats: Stats, save: SaveData): void {
  for (const p of PERKS) {
    const n = save.perks[p.id] ?? 0;
    if (n > 0) p.apply(stats, n);
  }
}

// ---------------------------------------------------------------- Mechanic: ships

export const SHIP_PRICES: Record<ShipDesignId, number> = { b: 0, a: 400, c: 600, d: 800 };

// ---------------------------------------------------------------- Outfitter: suits & helmets

export interface SuitStyle {
  id: string;
  name: string;
  price: number;
  suit: string; // main fabric
  armor: string; // plates
  accent: string; // stripes, lights
  dark: string; // joints, boots, gloves
}

export const SUITS: SuitStyle[] = [
  { id: 'standard', name: 'Standard Issue', price: 0, suit: '#ece4d4', armor: '#e2733a', accent: '#6ff7ff', dark: '#3a3448' },
  { id: 'arctic', name: 'Arctic Ops', price: 180, suit: '#f2f6fb', armor: '#3d7fd8', accent: '#bff4ff', dark: '#2b3a52' },
  { id: 'jungle', name: 'Jungle Ranger', price: 200, suit: '#8d9a5c', armor: '#5a6b3a', accent: '#d8ff7a', dark: '#2f3524' },
  { id: 'crimson', name: 'Crimson Vanguard', price: 260, suit: '#3b2a33', armor: '#b8233a', accent: '#ffd36b', dark: '#1d1520' },
  { id: 'midnight', name: 'Midnight Spectre', price: 300, suit: '#2a3150', armor: '#1b2036', accent: '#ff5fd2', dark: '#11131f' },
];

export interface HelmetStyle {
  id: string;
  name: string;
  price: number;
}

export const HELMETS: HelmetStyle[] = [
  { id: 'dome', name: 'Classic Dome', price: 0 },
  { id: 'tactical', name: 'Tactical Visor', price: 220 },
  { id: 'fishbowl', name: 'Fishbowl', price: 260 },
];
