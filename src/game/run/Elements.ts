/**
 * The element upgrades' numbers per level (Arc, Cryo and Plasma Rounds and Warheads, levels
 * 1-5), and which enemies resist which element.
 *
 * Balance (owner, 2026-12-09): every element grows by about the same amount per level, roughly
 * 1x, 1.5x, 2.1x, 2.7x and 3.3x its level-1 strength, and each one grows in more than one way
 * (damage, how long it lasts, how far it reaches, how many enemies it hits). Levels 3 and 5 are
 * the breakpoints: they get past resistances (see RESIST), and level 3 is where each element
 * starts to spread.
 */

export type ElementName = 'arc' | 'cryo' | 'plasma';
export const MAX_ELEMENT_LEVEL = 5;

const pick = <T>(list: readonly T[], level: number): T => list[Math.max(1, Math.min(MAX_ELEMENT_LEVEL, level)) - 1];

// ---------------------------------------------------------------- Rounds (bullet hits)

/** Arc Rounds: a hit may chain lightning onward. */
export const arcRounds = (lv: number) => ({
  chance: pick([0.3, 0.33, 0.34, 0.35, 0.36], lv),
  jumps: pick([2, 2, 3, 3, 4], lv),
  damage: pick([10, 13, 13, 15, 15], lv),
  range: pick([20, 22, 24, 26, 28], lv),
});

/**
 * Cryo Rounds: hits chill (slow); enough chill freezes solid. From level 3, an enemy freezing
 * chills those around it.
 */
export const cryoRounds = (lv: number) => ({
  hitsToFreeze: pick([5, 4, 3, 3, 3], lv),
  freeze: pick([1.6, 1.8, 2.0, 2.4, 3.0], lv),
  spread: pick([0, 0, 4, 5, 6], lv),
});

/** Plasma Rounds: hits set enemies burning. From level 3 the fire catches enemies nearby. */
export const plasmaRounds = (lv: number) => ({
  dps: pick([8, 10, 11, 12, 13], lv),
  time: pick([3, 3.5, 4, 4, 4.5], lv),
  spread: pick([0, 0, 3, 4, 5], lv),
});

// ---------------------------------------------------------------- Warheads (missile blasts)

/** Arc Warheads: lightning from the blast to more enemies. */
export const arcWarheads = (lv: number) => ({
  jumps: pick([3, 4, 5, 6, 7], lv),
  damage: pick([28, 32, 36, 38, 40], lv),
  range: pick([20, 22, 24, 26, 28], lv),
});

/** Cryo Warheads: the blast freezes, out to `reach` x the blast radius. */
export const cryoWarheads = (lv: number) => ({
  freeze: pick([1.8, 2.1, 2.4, 2.7, 3.0], lv),
  reach: pick([1, 1.1, 1.2, 1.3, 1.4], lv),
});

/** Plasma Warheads: the blast sets everything burning, out to `reach` x the blast radius. */
export const plasmaWarheads = (lv: number) => ({
  dps: pick([14, 16, 18, 20, 22], lv),
  time: pick([4, 4.5, 5, 5.5, 6], lv),
  reach: pick([1, 1.1, 1.2, 1.3, 1.4], lv),
});

// ---------------------------------------------------------------- card text

const pct = (x: number) => `${Math.round(x * 100)}%`;
const s = (x: number) => `${x} s`;

/** What a card says at this level (the level you'd have after taking it). */
export const LEVEL_TEXT: Record<string, (lv: number) => string> = {
  'arc-rounds': (lv) => {
    const a = arcRounds(lv);
    return `${pct(a.chance)} of bullet hits chain lightning to ${a.jumps} enemies, ${a.damage} damage each.`;
  },
  'cryo-rounds': (lv) => {
    const c = cryoRounds(lv);
    return `Bullet hits chill. ${c.hitsToFreeze} hits freeze an enemy for ${s(c.freeze)}${c.spread ? `, chilling everything within ${c.spread}` : ''}.`;
  },
  'plasma-rounds': (lv) => {
    const p = plasmaRounds(lv);
    return `Bullet hits burn for ${p.dps}/s over ${s(p.time)}${p.spread ? `, catching enemies within ${p.spread}` : ''}.`;
  },
  'arc-warheads': (lv) => {
    const a = arcWarheads(lv);
    return `Missile blasts arc lightning to ${a.jumps} more enemies, ${a.damage} damage each.`;
  },
  'cryo-warheads': (lv) => {
    const c = cryoWarheads(lv);
    return `Missile blasts freeze for ${s(c.freeze)}${c.reach > 1 ? `, ${pct(c.reach - 1)} past the blast` : ''}.`;
  },
  'plasma-warheads': (lv) => {
    const p = plasmaWarheads(lv);
    return `Missile blasts burn for ${p.dps}/s over ${s(p.time)}${p.reach > 1 ? `, ${pct(p.reach - 1)} past the blast` : ''}.`;
  },
};

/** A note added at the resistance breakpoints. */
export function breakpointNote(lv: number): string {
  if (lv === 3) return ' Gets past resistant enemies.';
  if (lv === 5) return ' Even bosses are affected.';
  return '';
}

// ---------------------------------------------------------------- resistance

/**
 * Resistance: the element level needed before an element's status takes hold on an enemy
 * (Cryo: chill and freeze; Plasma: burning; Arc: lightning jumping to it). 1 = no resistance,
 * NEVER = immune. Hits still do their damage; only the status is resisted.
 *
 * Each planet's enemies resist its climate (ice: cold, desert: heat), its natives far more,
 * and bosses only give in to level 5 (some never to their own element).
 */
export const NEVER = 99;
export type Resist = Record<ElementName, number>;

const NONE: Resist = { arc: 1, cryo: 1, plasma: 1 };

/** Every enemy on a planet (the Swarm adapts to where it lives). */
export const PLANET_RESIST: Record<string, Partial<Resist>> = {
  ice: { cryo: 3 },
  desert: { plasma: 3 },
};

/** Per enemy (by species), and per boss (by id). */
export const SPECIES_RESIST: Record<string, Partial<Resist>> = {
  // Natives: built for their planet.
  owl: { cryo: NEVER },
  drifter: { cryo: NEVER },
  vulture: { plasma: NEVER },
  sporecap: { plasma: 3 }, // damp fungus
  // Swarm types.
  turret: { cryo: 3 }, // a hive is too big to freeze solid easily
  pulsar: { arc: 3 }, // an energy creature: lightning flows round it
  crawler: { arc: 3 }, // grounded armour
  // Bosses.
  flyer: { arc: 5, cryo: 5, plasma: 5 },
  tank: { arc: 5, cryo: 5, plasma: 5 },
  titan: { arc: 5, cryo: 5, plasma: 3 }, // a plant: catches fire sooner
  worm: { arc: 5, cryo: 5, plasma: NEVER },
  wyrm: { arc: 5, cryo: NEVER, plasma: 5 },
};

/** The resistances for an enemy of this species (or boss id) on this planet. */
export function resistFor(species: string, planet: string): Resist {
  const out = { ...NONE };
  for (const part of [PLANET_RESIST[planet], SPECIES_RESIST[species]]) {
    if (!part) continue;
    for (const k of Object.keys(part) as ElementName[]) out[k] = Math.max(out[k], part[k]!);
  }
  return out;
}
