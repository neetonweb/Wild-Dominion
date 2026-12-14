import { getRiverCenterX } from './terrain';
import type { BiomeId, SkinPatternId, SpeciesId } from './types';

export interface LoreMonolithSpec {
  id: string;
  biome: BiomeId;
  title: string;
  inscription: string;
  x: number;
  z: number;
  xpReward: number;
}

export const LORE_MONOLITHS: LoreMonolithSpec[] = [
  {
    id: 'relic_first_clutch',
    biome: 'jungle',
    title: 'Stone of the First Clutch',
    inscription:
      'Three eggs were laid beneath the mossy arch. Only one was meant to wear the valley crown—yet the others still stir.',
    x: -16,
    z: -14,
    xpReward: 45,
  },
  {
    id: 'relic_flood_pillar',
    biome: 'riverlands',
    title: 'Pillar of the Tides',
    inscription:
      'When the wardens were bound to scale and shore, the rushing river forgot the shadow of its primordial sovereign.',
    x: getRiverCenterX(-8) + 8.5,
    z: -8,
    xpReward: 55,
  },
  {
    id: 'relic_shed_skins',
    biome: 'swamp',
    title: 'Stele of Shed Skins',
    inscription:
      'The Matriarch coils where cypress roots drink black water—yet even grounded titans fear a fang falling from the boughs.',
    x: -34,
    z: 76,
    xpReward: 65,
  },
  {
    id: 'relic_crimson_eclipse',
    biome: 'desert',
    title: 'Obelisk of the Blood Moon',
    inscription:
      'Beneath the Crimson Eclipse, ancient pacts shatter. Predators turn frenzied, and only the climbed or unseen survive until dawn.',
    x: -82,
    z: -20,
    xpReward: 75,
  },
  {
    id: 'relic_sovereign_altar',
    biome: 'mountains',
    title: 'Altar of the Leviathan',
    inscription:
      'When five wild domains bow, the ancient sanctuaries shall pierce the sky—waking the Obsidian Leviathan beneath the sunken arch.',
    x: 76,
    z: -54,
    xpReward: 85,
  },
  {
    id: 'relic_bamboo_whisper',
    biome: 'bamboo_forest',
    title: 'Scrollstone of the Jade Grove',
    inscription:
      'Where hollow emerald stalks bend in the east wind, the Clouded Leopard stalks the misty terraces without a single sound.',
    x: 104,
    z: -6,
    xpReward: 90,
  },
  {
    id: 'relic_crimson_mesa',
    biome: 'red_canyon',
    title: 'Carving of the Red Mesas',
    inscription:
      'Long before the river cut the valley, horned vipers carved thrones atop the sun-baked crimson ledges.',
    x: -66,
    z: -102,
    xpReward: 95,
  },
  {
    id: 'relic_ember_crown',
    biome: 'volcanic_caldera',
    title: 'Basalt Rune of the Caldera',
    inscription:
      'Ash remembers what moss forgets: beneath the northern basalt ridges burns the forge where the first obsidian scales hardened.',
    x: -8,
    z: -118,
    xpReward: 110,
  },
  {
    id: 'relic_tidal_roots',
    biome: 'mangrove_lagoon',
    title: 'Tidestone of the Stilt Roots',
    inscription:
      'Twice each day the turquoise tide floods the labyrinth of mangrove roots, bringing banded sea serpents from the outer reef.',
    x: 74,
    z: 88,
    xpReward: 95,
  },
  {
    id: 'relic_golden_pride',
    biome: 'savanna',
    title: 'Sun-Tablet of the Amber Plains',
    inscription:
      'Under flat-topped acacias, speed is mercy. Only the serpent swift enough to outpace the Sunmane Lion claims the western horizon.',
    x: -104,
    z: 62,
    xpReward: 100,
  },
];

export const LEVIATHAN_SPAWN = {
  x: 0,
  z: -26,
} as const;

export interface AscendedBossStats {
  ascendedTier: number;
  maxHp: number;
  attackDamage: number;
  speedMult: number;
  scaleMult: number;
  xpReward: number;
  displayName: string;
}

/**
 * Escalates a Biome Apex Guardian upon rematch so defending claimed territory stays thrilling.
 */
export function computeAscendedBossStats(params: {
  baseName: string;
  baseMaxHp: number;
  baseDamage: number;
  baseXp: number;
  defeatCount: number;
}): AscendedBossStats {
  const tier = Math.max(0, Math.min(3, Math.floor(params.defeatCount)));
  if (tier === 0) {
    return {
      ascendedTier: 0,
      maxHp: params.baseMaxHp,
      attackDamage: params.baseDamage,
      speedMult: 1.0,
      scaleMult: 1.0,
      xpReward: params.baseXp,
      displayName: params.baseName,
    };
  }
  const hpMult = 1 + tier * 0.35;
  const dmgMult = 1 + tier * 0.16;
  const speedMult = 1 + tier * 0.1;
  const scaleMult = 1 + tier * 0.1;
  const xpMult = 1 + tier * 0.45;
  const prefix = tier === 1 ? 'Ascended' : tier === 2 ? 'Mythic' : 'Primordial';
  return {
    ascendedTier: tier,
    maxHp: Math.round(params.baseMaxHp * hpMult),
    attackDamage: Math.round(params.baseDamage * dmgMult),
    speedMult,
    scaleMult,
    xpReward: Math.round(params.baseXp * xpMult),
    displayName: `${prefix} ${params.baseName}`,
  };
}

export interface MythicUnlockContext {
  level: number;
  claimedTerritories: readonly BiomeId[];
  survivedHighlandStorm: boolean;
  survivedBloodMoon: boolean;
  leviathanDefeated: boolean;
}

export interface MythicSpeciesUnlockState {
  unlocked: boolean;
  requirementText: string;
}

/**
 * Evaluates secret Tier-2 Mythic Evolutions (Titanoboa & Storm Viper).
 */
export function evaluateMythicEvolutionUnlock(
  speciesId: SpeciesId,
  ctx: MythicUnlockContext,
): MythicSpeciesUnlockState {
  const claimed = new Set(ctx.claimedTerritories);
  if (speciesId === 'titanoboa') {
    const hasWaterDomains = claimed.has('riverlands') && claimed.has('swamp');
    const hasTwoDomains = claimed.size >= 2;
    const unlocked = ctx.level >= 12 && (hasWaterDomains || hasTwoDomains);
    return {
      unlocked,
      requirementText: 'Reach Level 12 & claim 2 Biome Territories (or Riverlands + Swamp)',
    };
  }
  if (speciesId === 'storm_viper') {
    const hasSkyCondition =
      ctx.survivedHighlandStorm ||
      ctx.survivedBloodMoon ||
      (claimed.has('mountains') && claimed.has('desert'));
    const unlocked = ctx.level >= 12 && hasSkyCondition;
    return {
      unlocked,
      requirementText:
        'Reach Level 12 & weather a Thunderstorm/Blood Moon (or claim Highlands + Dunes)',
    };
  }
  return {
    unlocked: ctx.level >= 3,
    requirementText: 'Reach Level 3',
  };
}

export function shouldAwakenLeviathan(
  claimedTerritories: readonly BiomeId[],
  alreadyAwakened: boolean,
): boolean {
  if (alreadyAwakened) return false;
  const unique = new Set(claimedTerritories);
  return unique.size >= 5;
}

export function isCelestialSkinUnlocked(
  leviathanDefeated: boolean,
  unlockedSkins: readonly SkinPatternId[],
): boolean {
  return leviathanDefeated || unlockedSkins.includes('celestial_sovereign');
}

export type EmergentEventId = 'none' | 'great_migration' | 'predator_turf_war';

export interface WorldEventState {
  activeEvent: EmergentEventId;
  label: string | null;
  remainingSec: number;
  cooldownSec: number;
}

export function createInitialWorldEventState(): WorldEventState {
  return {
    activeEvent: 'none',
    label: null,
    remainingSec: 0,
    cooldownSec: 42,
  };
}

export function stepWorldEventTimer(
  state: WorldEventState,
  dt: number,
  roll: number,
): { state: WorldEventState; triggeredEvent: EmergentEventId | null } {
  const safeDt = Math.max(0, Math.min(0.25, dt));
  if (state.activeEvent !== 'none') {
    const nextRem = state.remainingSec - safeDt;
    if (nextRem <= 0) {
      return {
        state: {
          activeEvent: 'none',
          label: null,
          remainingSec: 0,
          cooldownSec: 65,
        },
        triggeredEvent: null,
      };
    }
    return {
      state: { ...state, remainingSec: nextRem },
      triggeredEvent: null,
    };
  }

  const nextCd = state.cooldownSec - safeDt;
  if (nextCd <= 0) {
    const chosen: EmergentEventId = roll < 0.5 ? 'great_migration' : 'predator_turf_war';
    const label =
      chosen === 'great_migration'
        ? 'Great River Migration'
        : 'Predator Turf War';
    return {
      state: {
        activeEvent: chosen,
        label,
        remainingSec: 34,
        cooldownSec: 0,
      },
      triggeredEvent: chosen,
    };
  }

  return {
    state: { ...state, cooldownSec: nextCd },
    triggeredEvent: null,
  };
}

export type SiblingEggState = 'intact' | 'cracking' | 'hatched';

export interface ClutchSiblingEggsState {
  leftSibling: SiblingEggState;
  rightSibling: SiblingEggState;
}

/**
 * Synchronizes the two sibling eggs in the starting mossy clutch with real
 * hatching and story progression so no sibling egg remains intact after
 * your clutch siblings have emerged into the valley.
 */
export function computeClutchSiblingHatchStates(params: {
  phase: 'title' | 'hatching' | 'playing' | 'paused' | 'gameover';
  level: number;
  rivalSiblingSpawned: boolean;
  survivalSeconds: number;
}): ClutchSiblingEggsState {
  if (params.phase === 'title') {
    return { leftSibling: 'intact', rightSibling: 'intact' };
  }
  if (params.phase === 'hatching') {
    return { leftSibling: 'cracking', rightSibling: 'intact' };
  }
  if (params.rivalSiblingSpawned || params.level >= 4) {
    return { leftSibling: 'hatched', rightSibling: 'hatched' };
  }
  if (params.level >= 2 || params.survivalSeconds >= 20) {
    return { leftSibling: 'hatched', rightSibling: 'cracking' };
  }
  return { leftSibling: 'cracking', rightSibling: 'intact' };
}

