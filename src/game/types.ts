import type {
  AchievementProgressState,
  AggregateAchievementBonuses,
} from './achievements';
import type { ClimbSurfaceKind } from './climbing';
import type {
  DayPhaseId,
  GameSettings,
  SeasonId,
  WeatherId,
} from './environment';
import type { HungerTierId, StaminaFatigueTier, ThreatLevelId } from './rules';

export type BiomeId =
  | 'jungle'
  | 'riverlands'
  | 'swamp'
  | 'desert'
  | 'mountains'
  | 'bamboo_forest'
  | 'red_canyon'
  | 'volcanic_caldera'
  | 'mangrove_lagoon'
  | 'savanna';

export type GrowthStageId = 'baby' | 'young' | 'adult' | 'giant' | 'apex';

export type SpeciesId =
  | 'wild'
  | 'anaconda'
  | 'king_cobra'
  | 'python'
  | 'black_mamba'
  | 'titanoboa'
  | 'storm_viper';

export type SkinPatternId =
  | 'emerald_canopy'
  | 'sunlit_ochre'
  | 'jade_temple'
  | 'obsidian_gold'
  | 'coral_viper'
  | 'celestial_sovereign';

export type GamePhase = 'title' | 'hatching' | 'playing' | 'paused' | 'gameover';

export type CreatureKind =
  | 'beetle'
  | 'cricket'
  | 'frog'
  | 'rabbit'
  | 'lizard'
  | 'fish'
  | 'bird'
  | 'turtle'
  | 'deer'
  | 'goat'
  | 'crocodile'
  | 'eagle'
  | 'rival_snake'
  | 'rival_sibling'
  | 'boss_jaguar'
  | 'boss_caiman'
  | 'boss_titan_boa'
  | 'boss_pharaoh_cobra'
  | 'boss_golden_roc'
  | 'boss_clouded_leopard'
  | 'boss_horned_viper'
  | 'boss_magma_komodo'
  | 'boss_sea_krait'
  | 'boss_savanna_lion'
  | 'boss_leviathan';

export type AiPolicy =
  | 'prey_hop'
  | 'prey_flee'
  | 'prey_swim'
  | 'prey_graze'
  | 'predator_ambush'
  | 'predator_swoop'
  | 'rival_flank';

export interface GrowthStageSpec {
  id: GrowthStageId;
  label: string;
  minLevel: number;
  maxLevel: number;
  segmentCount: number;
  baseRadius: number;
  headScale: number;
  maxHealth: number;
  baseDamage: number;
  canConstrict: boolean;
  abilitySummary: string;
}

export interface SpeciesSpec {
  id: SpeciesId;
  name: string;
  tagline: string;
  unlockLevel: number;
  speedMult: number;
  turnMult: number;
  swimMult: number;
  strikeDamageMult: number;
  strikeRangeMult: number;
  stealthMult: number;
  healthMult: number;
  staminaRegenMult: number;
  primaryColor: string;
  secondaryColor: string;
  bellyColor: string;
  eyeColor: string;
  accentTrait: string;
}

export interface SkinPatternSpec {
  id: SkinPatternId;
  name: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  bellyColor: string;
  patternType: 'diamond' | 'bands' | 'reticulated' | 'mamba_sleek' | 'jade_scales';
  unlockHint: string;
}

export interface CreatureSpec {
  kind: CreatureKind;
  name: string;
  biomes: BiomeId[];
  isPredator: boolean;
  isBoss?: boolean;
  bossTitle?: string;
  bossBiome?: BiomeId;
  policy: AiPolicy;
  maxHp: number;
  xpReward: number;
  hungerRestore: number;
  healthRestore: number;
  speed: number;
  fleeSpeed: number;
  attackDamage: number;
  attackRange: number;
  detectRadius: number;
  scale: number;
  /** Comparable biological body size; snake must have snakeSize >= bodySize to swallow this creature */
  bodySize: number;
  aquatic: boolean;
  aerial: boolean;
  bodyColor: string;
  accentColor: string;
}

export interface SanctuarySpec {
  id: string;
  name: string;
  biome: BiomeId;
  x: number;
  z: number;
  rewardSkin: SkinPatternId;
  xpBonus: number;
}

export interface ChallengeStatus {
  id: string;
  title: string;
  current: number;
  target: number;
  completed: boolean;
}

export interface MinimapEntity {
  x: number;
  z: number;
  kind: 'prey' | 'predator' | 'rival' | 'sanctuary' | 'boss' | 'relic' | 'leviathan' | 'water_refuge';
  discovered?: boolean;
}

export interface BossHudState {
  kind: CreatureKind;
  name: string;
  title: string;
  biome: BiomeId;
  hp: number;
  maxHp: number;
  enraged: boolean;
  ascendedTier?: number;
  distance: number;
  predatorSize?: number;
  threatLevel?: ThreatLevelId;
  threatLabel?: string;
}

export interface DropAmbushHud {
  name: string;
  distance: number;
  elevation: number;
  multiplier: number;
  screenX: number;
  screenY: number;
  visible: boolean;
  isBoss: boolean;
}

export interface ScentVisionHud {
  active: boolean;
  remainingSec: number;
  maxSec: number;
  cooldownSec: number;
  maxCooldownSec: number;
  intensity: number;
}

export interface LockedTargetHud {
  name: string;
  hp: number;
  maxHp: number;
  isPredator: boolean;
  screenX: number;
  screenY: number;
  visible: boolean;
  distance: number;
  tooLarge?: boolean;
  requiredLevel?: number;
  predatorSize?: number;
  threatLevel?: ThreatLevelId;
  threatLabel?: string;
  isIntimidated?: boolean;
}

export interface WorldAlert {
  id: number;
  title: string;
  subtitle?: string;
  detail?: string;
  tone: 'discovery' | 'evolution' | 'danger' | 'hunt' | 'level';
}

export interface RunSummary {
  level: number;
  stageLabel: string;
  speciesName: string;
  preyHunted: number;
  predatorsDefeated: number;
  biomesDiscovered: number;
  sanctuariesFound: number;
  territoriesClaimed: number;
  survivalSeconds: number;
  bestLevel: number;
  causeOfDeath: string;
  equippedTitle?: string | null;
  achievementsUnlocked?: number;
}

export interface HudState {
  phase: GamePhase;
  health: number;
  maxHealth: number;
  hunger: number;
  maxHunger: number;
  hydration: number;
  maxHydration: number;
  stamina: number;
  maxStamina: number;
  effectiveMaxStamina: number;
  hungerTier: HungerTierId;
  isOverfed: boolean;
  overfedProgress: number;
  isExhausted: boolean;
  isWindedDelay: boolean;
  isSwimmingAgainstCurrent: boolean;
  staminaFatigueTier: StaminaFatigueTier;
  canSprint: boolean;
  isSprinting: boolean;
  sprintToggled: boolean;
  canStrike: boolean;
  canDropAmbush: boolean;
  staminaBlockedFlash: boolean;
  xp: number;
  xpToNext: number;
  level: number;
  stage: GrowthStageSpec;
  species: SpeciesId;
  skin: SkinPatternId;
  unlockedSkins: SkinPatternId[];
  biome: BiomeId;
  discoveredBiomes: BiomeId[];
  discoveredSanctuaries: string[];
  discoveredRelics: string[];
  claimedTerritories: BiomeId[];
  timeOfDay: number; // 0..1 legacy normalized
  worldHour: number; // 0..24 continuous clock
  dayNumber: number;
  dayPhase: DayPhaseId;
  dayPhaseLabel: string;
  season: SeasonId;
  seasonLabel: string;
  weather: WeatherId;
  weatherLabel: string;
  bloodMoonActive: boolean;
  bloodMoonIntensity: number;
  droughtActive: boolean;
  droughtIntensity: number;
  droughtOverride: boolean | null;
  inSanctuaryShade: boolean;
  nearestWaterRefugeName: string | null;
  nearestWaterRefugeDist: number;
  activeWorldEvent: string | null;
  leviathanAwakened: boolean;
  leviathanDefeated: boolean;
  survivedHighlandStorm: boolean;
  survivedBloodMoon: boolean;
  rivalSiblingActive: boolean;
  surfaceWetness: number;
  waterLevelOffset: number;
  settings: GameSettings;
  isStealth: boolean;
  isConcealed: boolean;
  isSwimming: boolean;
  isConstricting: boolean;
  isClimbing: boolean;
  isRestingOnBranch: boolean;
  climbSurfaceLabel: string | null;
  climbSurfaceKind: ClimbSurfaceKind | null;
  nearbyClimbPrompt: string | null;
  elevationAboveGround: number;
  safeFromPredatorLabel: string | null;
  nestsRaided: number;
  dropAmbushesLanded: number;
  scentVision: ScentVisionHud;
  dropAmbushTarget: DropAmbushHud | null;
  activeBoss: BossHudState | null;
  hatchProgress: number;
  hatchCaption: string | null;
  snakeSize: number;
  cameraZoomOut: boolean;
  canEvolveNew: boolean;
  interactPrompt: string | null;
  lockedTarget: LockedTargetHud | null;
  preyHunted: number;
  predatorsDefeated: number;
  survivalSeconds: number;
  bestLevel: number;
  muted: boolean;
  evolutionOpen: boolean;
  challenges: ChallengeStatus[];
  alert: WorldAlert | null;
  runSummary: RunSummary | null;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  minimapEntities: MinimapEntity[];
  achievements: AchievementProgressState;
  achievementBonuses: AggregateAchievementBonuses;
  equippedTitle: string | null;
}

export interface SpinePoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Outward surface normal (defaults to world +Y on flat ground) */
  nx?: number;
  ny?: number;
  nz?: number;
  /** Unit forward spine tangent */
  tx?: number;
  ty?: number;
  tz?: number;
}
