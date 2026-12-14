import type { BiomeId } from './types';

export type AchievementCategory = 'hunting' | 'exploration' | 'survival' | 'dominion';

export type AchievementId =
  | 'first_prey'
  | 'seasoned_hunter'
  | 'apex_slayer'
  | 'canopy_assassin'
  | 'biome_wanderer'
  | 'world_roamer'
  | 'sanctuary_pilgrim'
  | 'lore_keeper'
  | 'nest_raider'
  | 'drought_endurer'
  | 'blood_moon_survivor'
  | 'storm_weathered'
  | 'rapid_growth'
  | 'titan_scale'
  | 'territory_lord'
  | 'leviathan_bane';

export interface AchievementBonusEffect {
  maxHealthFlat?: number;
  strikeDamagePct?: number;
  moveSpeedPct?: number;
  staminaRegenPct?: number;
  xpGainPct?: number;
  hungerDrainReductionPct?: number;
  hydrationDrainReductionPct?: number;
  stealthBonusPct?: number;
}

export interface AggregateAchievementBonuses {
  maxHealthFlat: number;
  strikeDamagePct: number;
  moveSpeedPct: number;
  staminaRegenPct: number;
  xpGainPct: number;
  hungerDrainReductionPct: number;
  hydrationDrainReductionPct: number;
  stealthBonusPct: number;
}

export interface AchievementStats {
  preyHunted: number;
  predatorsDefeated: number;
  dropAmbushesLanded: number;
  nestsRaided: number;
  bestLevel: number;
  droughtsSurvived: number;
  bloodMoonsSurvived: number;
  highlandStormsSurvived: number;
  leviathanDefeated: number;
  discoveredBiomes: BiomeId[];
  discoveredSanctuaries: string[];
  discoveredRelics: string[];
  claimedTerritories: BiomeId[];
}

export interface AchievementDefinition {
  id: AchievementId;
  category: AchievementCategory;
  name: string;
  description: string;
  target: number;
  titleReward: string;
  bonusLabel: string;
  bonus: AchievementBonusEffect;
  getValue: (stats: AchievementStats) => number;
}

export interface AchievementProgressState {
  v: 1;
  stats: AchievementStats;
  unlockedIds: AchievementId[];
  equippedTitleId: AchievementId | null;
}

export interface AchievementSnapshotItem {
  definition: AchievementDefinition;
  current: number;
  target: number;
  ratio: number;
  unlocked: boolean;
}

/**
 * Centralized safety caps so stacking every achievement feels rewarding
 * without trivializing survival or late-game apex encounters.
 */
export const ACHIEVEMENT_BONUS_CAPS: AggregateAchievementBonuses = {
  maxHealthFlat: 50,
  strikeDamagePct: 0.25,
  moveSpeedPct: 0.12,
  staminaRegenPct: 0.24,
  xpGainPct: 0.20,
  hungerDrainReductionPct: 0.18,
  hydrationDrainReductionPct: 0.18,
  stealthBonusPct: 0.15,
};

export const ACHIEVEMENT_DEFINITIONS: readonly AchievementDefinition[] = [
  // HUNTING
  {
    id: 'first_prey',
    category: 'hunting',
    name: 'First Fang',
    description: 'Hunt and consume your first wild prey.',
    target: 1,
    titleReward: 'Moss Stalker',
    bonusLabel: '+4% Strike Damage',
    bonus: { strikeDamagePct: 0.04 },
    getValue: (s) => s.preyHunted,
  },
  {
    id: 'seasoned_hunter',
    category: 'hunting',
    name: 'Relentless Forager',
    description: 'Hunt 15 prey creatures across your lifetimes.',
    target: 15,
    titleReward: 'Wild Hunter',
    bonusLabel: '+6% XP Gain',
    bonus: { xpGainPct: 0.06 },
    getValue: (s) => s.preyHunted,
  },
  {
    id: 'apex_slayer',
    category: 'hunting',
    name: 'Predator’s Reckoning',
    description: 'Defeat 3 rival predators or apex beasts.',
    target: 3,
    titleReward: 'Fangbreaker',
    bonusLabel: '+6% Strike Damage',
    bonus: { strikeDamagePct: 0.06 },
    getValue: (s) => s.predatorsDefeated,
  },
  {
    id: 'canopy_assassin',
    category: 'hunting',
    name: 'Death From Above',
    description: 'Land 2 Canopy Drop-Ambushes from elevated perches.',
    target: 2,
    titleReward: 'Canopy Phantom',
    bonusLabel: '+8% Stamina Recovery',
    bonus: { staminaRegenPct: 0.08 },
    getValue: (s) => s.dropAmbushesLanded,
  },

  // EXPLORATION
  {
    id: 'biome_wanderer',
    category: 'exploration',
    name: 'Horizon Seeker',
    description: 'Explore 4 distinct biomes across the wilds.',
    target: 4,
    titleReward: 'Trailfinder',
    bonusLabel: '+4% Slither Speed',
    bonus: { moveSpeedPct: 0.04 },
    getValue: (s) => s.discoveredBiomes.length,
  },
  {
    id: 'world_roamer',
    category: 'exploration',
    name: 'Wilds Cartographer',
    description: 'Discover all 10 biomes of the open ecosystem.',
    target: 10,
    titleReward: 'World Walker',
    bonusLabel: '+5% Slither Speed',
    bonus: { moveSpeedPct: 0.05 },
    getValue: (s) => s.discoveredBiomes.length,
  },
  {
    id: 'sanctuary_pilgrim',
    category: 'exploration',
    name: 'Shrine Finder',
    description: 'Uncover 2 hidden wildlife sanctuaries.',
    target: 2,
    titleReward: 'Grove Keeper',
    bonusLabel: '+10 Max Health',
    bonus: { maxHealthFlat: 10 },
    getValue: (s) => s.discoveredSanctuaries.length,
  },
  {
    id: 'lore_keeper',
    category: 'exploration',
    name: 'Voice of the Monoliths',
    description: 'Decipher 4 Ancient Serpent Lore Monoliths.',
    target: 4,
    titleReward: 'Relic Reader',
    bonusLabel: '+8% XP Gain',
    bonus: { xpGainPct: 0.08 },
    getValue: (s) => s.discoveredRelics.length,
  },

  // SURVIVAL
  {
    id: 'nest_raider',
    category: 'survival',
    name: 'Canopy Marauder',
    description: 'Raid 2 elevated bird nests for eggs.',
    target: 2,
    titleReward: 'Nest Raider',
    bonusLabel: '-8% Hunger Drain',
    bonus: { hungerDrainReductionPct: 0.08 },
    getValue: (s) => s.nestsRaided,
  },
  {
    id: 'drought_endurer',
    category: 'survival',
    name: 'Sun-Scorched Survivor',
    description: 'Endure a Great Drought water-scarcity cycle.',
    target: 1,
    titleReward: 'Oasis Runner',
    bonusLabel: '-10% Hydration Drain',
    bonus: { hydrationDrainReductionPct: 0.1 },
    getValue: (s) => s.droughtsSurvived,
  },
  {
    id: 'blood_moon_survivor',
    category: 'survival',
    name: 'Eclipse Witness',
    description: 'Survive through a Crimson Eclipse Blood Moon.',
    target: 1,
    titleReward: 'Blood Moon Stalker',
    bonusLabel: '+8% Stealth Efficiency',
    bonus: { stealthBonusPct: 0.08 },
    getValue: (s) => s.bloodMoonsSurvived,
  },
  {
    id: 'storm_weathered',
    category: 'survival',
    name: 'Tempest Coils',
    description: 'Endure a violent Highland storm.',
    target: 1,
    titleReward: 'Stormbound',
    bonusLabel: '+6% Stamina Recovery',
    bonus: { staminaRegenPct: 0.06 },
    getValue: (s) => s.highlandStormsSurvived,
  },

  // DOMINION
  {
    id: 'rapid_growth',
    category: 'dominion',
    name: 'Shedding the Hatchling',
    description: 'Grow your serpent to Level 5.',
    target: 5,
    titleReward: 'Coiled Ascendant',
    bonusLabel: '+12 Max Health',
    bonus: { maxHealthFlat: 12 },
    getValue: (s) => s.bestLevel,
  },
  {
    id: 'titan_scale',
    category: 'dominion',
    name: 'Living Colossus',
    description: 'Reach Level 12 apex maturity.',
    target: 12,
    titleReward: 'Primeval Titan',
    bonusLabel: '+18 Max Health',
    bonus: { maxHealthFlat: 18 },
    getValue: (s) => s.bestLevel,
  },
  {
    id: 'territory_lord',
    category: 'dominion',
    name: 'Sovereign of Biomes',
    description: 'Defeat 3 Biome Apex Guardians to claim their domains.',
    target: 3,
    titleReward: 'Apex Warden',
    bonusLabel: '+6% Strike Damage',
    bonus: { strikeDamagePct: 0.06 },
    getValue: (s) => s.claimedTerritories.length,
  },
  {
    id: 'leviathan_bane',
    category: 'dominion',
    name: 'Obsidian Crown',
    description: 'Vanquish The Obsidian Leviathan at the Sunken Temple Shrine.',
    target: 1,
    titleReward: 'Wild Sovereign',
    bonusLabel: '+8% Strike & +8% Stamina Recovery',
    bonus: { strikeDamagePct: 0.08, staminaRegenPct: 0.08 },
    getValue: (s) => s.leviathanDefeated,
  },
] as const;

export const ACHIEVEMENT_BY_ID: Record<AchievementId, AchievementDefinition> =
  ACHIEVEMENT_DEFINITIONS.reduce(
    (acc, def) => {
      acc[def.id] = def;
      return acc;
    },
    {} as Record<AchievementId, AchievementDefinition>,
  );

export function createInitialAchievementProgress(): AchievementProgressState {
  return {
    v: 1,
    stats: {
      preyHunted: 0,
      predatorsDefeated: 0,
      dropAmbushesLanded: 0,
      nestsRaided: 0,
      bestLevel: 1,
      droughtsSurvived: 0,
      bloodMoonsSurvived: 0,
      highlandStormsSurvived: 0,
      leviathanDefeated: 0,
      discoveredBiomes: ['jungle'],
      discoveredSanctuaries: [],
      discoveredRelics: [],
      claimedTerritories: [],
    },
    unlockedIds: [],
    equippedTitleId: null,
  };
}

export function getEquippedTitleLabel(
  equippedTitleId: AchievementId | null,
  unlockedIds: readonly AchievementId[],
): string | null {
  if (!equippedTitleId) return null;
  if (!unlockedIds.includes(equippedTitleId)) return null;
  return ACHIEVEMENT_BY_ID[equippedTitleId]?.titleReward ?? null;
}

export function evaluateAchievements(progress: AchievementProgressState): {
  next: AchievementProgressState;
  newlyUnlocked: AchievementDefinition[];
} {
  const unlockedSet = new Set<AchievementId>(progress.unlockedIds);
  const newlyUnlocked: AchievementDefinition[] = [];

  for (const def of ACHIEVEMENT_DEFINITIONS) {
    if (unlockedSet.has(def.id)) continue;
    if (def.getValue(progress.stats) >= def.target) {
      unlockedSet.add(def.id);
      newlyUnlocked.push(def);
    }
  }

  let equippedTitleId = progress.equippedTitleId;
  if (equippedTitleId && !unlockedSet.has(equippedTitleId)) {
    equippedTitleId = null;
  }
  // Automatically bestow the very first earned title if none is equipped yet
  if (!equippedTitleId && newlyUnlocked.length > 0 && progress.unlockedIds.length === 0) {
    equippedTitleId = newlyUnlocked[0].id;
  }

  return {
    next: {
      ...progress,
      unlockedIds: Array.from(unlockedSet),
      equippedTitleId,
    },
    newlyUnlocked,
  };
}

export function computeAggregateAchievementBonuses(
  unlockedIds: readonly AchievementId[],
): AggregateAchievementBonuses {
  const totals: AggregateAchievementBonuses = {
    maxHealthFlat: 0,
    strikeDamagePct: 0,
    moveSpeedPct: 0,
    staminaRegenPct: 0,
    xpGainPct: 0,
    hungerDrainReductionPct: 0,
    hydrationDrainReductionPct: 0,
    stealthBonusPct: 0,
  };

  const uniqueIds = new Set(unlockedIds);
  for (const id of uniqueIds) {
    const def = ACHIEVEMENT_BY_ID[id];
    if (!def) continue;
    const b = def.bonus;
    if (b.maxHealthFlat) totals.maxHealthFlat += b.maxHealthFlat;
    if (b.strikeDamagePct) totals.strikeDamagePct += b.strikeDamagePct;
    if (b.moveSpeedPct) totals.moveSpeedPct += b.moveSpeedPct;
    if (b.staminaRegenPct) totals.staminaRegenPct += b.staminaRegenPct;
    if (b.xpGainPct) totals.xpGainPct += b.xpGainPct;
    if (b.hungerDrainReductionPct) totals.hungerDrainReductionPct += b.hungerDrainReductionPct;
    if (b.hydrationDrainReductionPct) totals.hydrationDrainReductionPct += b.hydrationDrainReductionPct;
    if (b.stealthBonusPct) totals.stealthBonusPct += b.stealthBonusPct;
  }

  return {
    maxHealthFlat: Math.min(ACHIEVEMENT_BONUS_CAPS.maxHealthFlat, Math.round(totals.maxHealthFlat)),
    strikeDamagePct: Math.min(ACHIEVEMENT_BONUS_CAPS.strikeDamagePct, totals.strikeDamagePct),
    moveSpeedPct: Math.min(ACHIEVEMENT_BONUS_CAPS.moveSpeedPct, totals.moveSpeedPct),
    staminaRegenPct: Math.min(ACHIEVEMENT_BONUS_CAPS.staminaRegenPct, totals.staminaRegenPct),
    xpGainPct: Math.min(ACHIEVEMENT_BONUS_CAPS.xpGainPct, totals.xpGainPct),
    hungerDrainReductionPct: Math.min(
      ACHIEVEMENT_BONUS_CAPS.hungerDrainReductionPct,
      totals.hungerDrainReductionPct,
    ),
    hydrationDrainReductionPct: Math.min(
      ACHIEVEMENT_BONUS_CAPS.hydrationDrainReductionPct,
      totals.hydrationDrainReductionPct,
    ),
    stealthBonusPct: Math.min(ACHIEVEMENT_BONUS_CAPS.stealthBonusPct, totals.stealthBonusPct),
  };
}

export function formatActiveBonusSummary(bonuses: AggregateAchievementBonuses): string[] {
  const parts: string[] = [];
  if (bonuses.maxHealthFlat > 0) parts.push(`+${bonuses.maxHealthFlat} Max Health`);
  if (bonuses.strikeDamagePct > 0) parts.push(`+${Math.round(bonuses.strikeDamagePct * 100)}% Strike`);
  if (bonuses.moveSpeedPct > 0) parts.push(`+${Math.round(bonuses.moveSpeedPct * 100)}% Speed`);
  if (bonuses.staminaRegenPct > 0) parts.push(`+${Math.round(bonuses.staminaRegenPct * 100)}% Stamina Recovery`);
  if (bonuses.xpGainPct > 0) parts.push(`+${Math.round(bonuses.xpGainPct * 100)}% XP`);
  if (bonuses.hungerDrainReductionPct > 0)
    parts.push(`-${Math.round(bonuses.hungerDrainReductionPct * 100)}% Hunger Drain`);
  if (bonuses.hydrationDrainReductionPct > 0)
    parts.push(`-${Math.round(bonuses.hydrationDrainReductionPct * 100)}% Hydration Drain`);
  if (bonuses.stealthBonusPct > 0) parts.push(`+${Math.round(bonuses.stealthBonusPct * 100)}% Stealth`);
  return parts;
}

export function getAchievementProgressSnapshot(
  progress: AchievementProgressState,
): AchievementSnapshotItem[] {
  const unlockedSet = new Set(progress.unlockedIds);
  return ACHIEVEMENT_DEFINITIONS.map((definition) => {
    const unlocked = unlockedSet.has(definition.id);
    const rawCurrent = Math.max(0, Math.floor(definition.getValue(progress.stats)));
    const current = unlocked ? Math.max(definition.target, rawCurrent) : Math.min(definition.target, rawCurrent);
    return {
      definition,
      current,
      target: definition.target,
      ratio: Math.max(0, Math.min(1, current / Math.max(1, definition.target))),
      unlocked,
    };
  });
}

function clampNonNegInt(v: unknown, min = 0): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.floor(n));
}

function sanitizeStringList<T extends string>(v: unknown): T[] {
  if (!Array.isArray(v)) return [];
  return Array.from(new Set(v.filter((item): item is T => typeof item === 'string' && item.length > 0)));
}

export function parseAchievementProgress(raw: unknown): AchievementProgressState {
  const base = createInitialAchievementProgress();
  if (!raw) return base;

  let parsed: Partial<AchievementProgressState> | null = null;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw) as Partial<AchievementProgressState> | null;
    } catch {
      return base;
    }
  } else if (typeof raw === 'object') {
    parsed = raw as Partial<AchievementProgressState>;
  }

  if (!parsed || typeof parsed !== 'object') return base;
  const s = (parsed.stats ?? {}) as Partial<AchievementStats>;
  const biomes = sanitizeStringList<BiomeId>(s.discoveredBiomes);
  if (!biomes.includes('jungle')) biomes.unshift('jungle');

  const stats: AchievementStats = {
    preyHunted: clampNonNegInt(s.preyHunted),
    predatorsDefeated: clampNonNegInt(s.predatorsDefeated),
    dropAmbushesLanded: clampNonNegInt(s.dropAmbushesLanded),
    nestsRaided: clampNonNegInt(s.nestsRaided),
    bestLevel: clampNonNegInt(s.bestLevel, 1),
    droughtsSurvived: clampNonNegInt(s.droughtsSurvived),
    bloodMoonsSurvived: clampNonNegInt(s.bloodMoonsSurvived),
    highlandStormsSurvived: clampNonNegInt(s.highlandStormsSurvived),
    leviathanDefeated: clampNonNegInt(s.leviathanDefeated),
    discoveredBiomes: biomes,
    discoveredSanctuaries: sanitizeStringList<string>(s.discoveredSanctuaries),
    discoveredRelics: sanitizeStringList<string>(s.discoveredRelics),
    claimedTerritories: sanitizeStringList<BiomeId>(s.claimedTerritories),
  };

  const validUnlocked = sanitizeStringList<AchievementId>(parsed.unlockedIds).filter(
    (id): id is AchievementId => id in ACHIEVEMENT_BY_ID,
  );
  const equippedCandidate =
    typeof parsed.equippedTitleId === 'string' && parsed.equippedTitleId in ACHIEVEMENT_BY_ID
      ? (parsed.equippedTitleId as AchievementId)
      : null;

  const hydrated: AchievementProgressState = {
    v: 1,
    stats,
    unlockedIds: validUnlocked,
    equippedTitleId: equippedCandidate && validUnlocked.includes(equippedCandidate) ? equippedCandidate : null,
  };

  return evaluateAchievements(hydrated).next;
}

export function mergeAchievementProgress(
  local: AchievementProgressState,
  cloud: AchievementProgressState,
): AchievementProgressState {
  const mergedBiomes = Array.from(
    new Set<BiomeId>([...local.stats.discoveredBiomes, ...cloud.stats.discoveredBiomes, 'jungle']),
  );
  const merged: AchievementProgressState = {
    v: 1,
    stats: {
      preyHunted: Math.max(local.stats.preyHunted, cloud.stats.preyHunted),
      predatorsDefeated: Math.max(local.stats.predatorsDefeated, cloud.stats.predatorsDefeated),
      dropAmbushesLanded: Math.max(local.stats.dropAmbushesLanded, cloud.stats.dropAmbushesLanded),
      nestsRaided: Math.max(local.stats.nestsRaided, cloud.stats.nestsRaided),
      bestLevel: Math.max(local.stats.bestLevel, cloud.stats.bestLevel),
      droughtsSurvived: Math.max(local.stats.droughtsSurvived, cloud.stats.droughtsSurvived),
      bloodMoonsSurvived: Math.max(local.stats.bloodMoonsSurvived, cloud.stats.bloodMoonsSurvived),
      highlandStormsSurvived: Math.max(
        local.stats.highlandStormsSurvived,
        cloud.stats.highlandStormsSurvived,
      ),
      leviathanDefeated: Math.max(local.stats.leviathanDefeated, cloud.stats.leviathanDefeated),
      discoveredBiomes: mergedBiomes,
      discoveredSanctuaries: Array.from(
        new Set([...local.stats.discoveredSanctuaries, ...cloud.stats.discoveredSanctuaries]),
      ),
      discoveredRelics: Array.from(
        new Set([...local.stats.discoveredRelics, ...cloud.stats.discoveredRelics]),
      ),
      claimedTerritories: Array.from(
        new Set<BiomeId>([...local.stats.claimedTerritories, ...cloud.stats.claimedTerritories]),
      ),
    },
    unlockedIds: Array.from(new Set<AchievementId>([...local.unlockedIds, ...cloud.unlockedIds])),
    equippedTitleId: cloud.equippedTitleId ?? local.equippedTitleId,
  };

  return evaluateAchievements(merged).next;
}
