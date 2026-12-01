import type { Biome } from './World';

/**
 * Each planet's art direction: lighting, shadows, glow, vignette and canyon fog. The game
 * switches to a planet's look when it arrives there; the ?dev panel edits the look of the
 * planet you're on. (Performance settings, like the shadow mode and glow quality, are the
 * same everywhere and live elsewhere.)
 */
export interface PlanetLook {
  sunIntensity: number;
  sunColor: string;
  /** Compass direction the sunlight comes from, in degrees. */
  sunAngle: number;
  /** Degrees above the horizon (lower = longer shadows). */
  sunHeight: number;
  /** The cool back light that outlines things. */
  rimLight: number;
  rimColor: string;
  /** 0..1 */
  shadowDarkness: number;
  glowStrength: number;
  glowSpread: number;
  /** Only things brighter than this glow. */
  glowThreshold: number;
  /** Glow strength in halos mode (LOW quality). */
  haloStrength: number;
  vignette: number;
  /** % of the screen's middle the vignette leaves clear. */
  vignetteSize: number;
  fogColor: string;
  /** Opacity of each fog layer (they stack). */
  fogDensity: number;
  /** How far up the canyons the fog reaches (0 = floor, 1 = rim). */
  fogHeight: number;
}

const BASE: PlanetLook = {
  sunIntensity: 4.25,
  sunColor: '#ffffff',
  sunAngle: 79,
  sunHeight: 31,
  rimLight: 2.8,
  rimColor: '#5fd8ff',
  shadowDarkness: 1,
  glowStrength: 0.35,
  glowSpread: 0.4,
  glowThreshold: 1.2,
  haloStrength: 0.8,
  vignette: 0.9,
  vignetteSize: 62,
  fogColor: '#e856ed',
  fogDensity: 0.23,
  fogHeight: 0.8,
};

/** The game's defaults for each planet. */
export const PLANET_LOOK_DEFAULTS: Record<Biome, PlanetLook> = {
  jungle: { ...BASE },
  // A softer sun, a violet rim light and a pink-lilac haze.
  desert: { ...BASE, sunIntensity: 2.5, rimColor: '#be74ff', fogColor: '#e89bff', fogDensity: 0.28 },
  // The sunlit snow is so bright it would glow at 1.2 and wash the screen out.
  ice: { ...BASE, fogColor: '#8fdcff', glowThreshold: 2 },
  // Night: a dim blue moon, a magenta rim light, deep violet murk in the streets, and lower glow
  // threshold so the neon blooms.
  city: { ...BASE, sunIntensity: 1.3, sunColor: '#8fa0ff', rimLight: 2.6, rimColor: '#ff3fd8', shadowDarkness: 0.5, glowStrength: 0.6, glowThreshold: 1, fogColor: '#2b0b4f', fogDensity: 0.2, fogHeight: 0.75, vignette: 0.95 },
};

/** The looks in use (the dev panel changes these). */
export const PLANET_LOOKS: Record<Biome, PlanetLook> = {
  jungle: { ...PLANET_LOOK_DEFAULTS.jungle },
  desert: { ...PLANET_LOOK_DEFAULTS.desert },
  ice: { ...PLANET_LOOK_DEFAULTS.ice },
  city: { ...PLANET_LOOK_DEFAULTS.city },
};
