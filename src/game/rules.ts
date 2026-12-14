import { computeTerritoryPerkBonuses } from './adventure';
import type {
  BiomeId,
  CreatureKind,
  CreatureSpec,
  GrowthStageId,
  GrowthStageSpec,
  SkinPatternId,
  SkinPatternSpec,
  SpeciesId,
  SpeciesSpec,
  SpinePoint,
} from './types';

export {
  PREDATION_SCALING_CONFIG,
  computeNormalizedSnakeSize,
  evaluatePredatorThreat,
  getPredatorSizeProfile,
  samplePredationDamageCurve,
  type PredatorSizeProfile,
  type PredatorThreatEvaluation,
  type PredatorThreatInput,
  type PredatorTier,
  type PredatorTierScalingRule,
  type ThreatLevelId,
} from './predation';

export const GROWTH_STAGES: GrowthStageSpec[] = [
  {
    id: 'baby',
    label: 'Hatchling',
    minLevel: 1,
    maxLevel: 5,
    segmentCount: 12,
    baseRadius: 0.105,
    headScale: 0.52,
    maxHealth: 100,
    baseDamage: 20,
    canConstrict: false,
    abilitySummary: 'Tiny newborn · Hunt insects & tiny prey to grow',
  },
  {
    id: 'young',
    label: 'Juvenile',
    minLevel: 6,
    maxLevel: 15,
    segmentCount: 22,
    baseRadius: 0.31,
    headScale: 1.15,
    maxHealth: 155,
    baseDamage: 40,
    canConstrict: false,
    abilitySummary: 'Agile turns & mid-size hunting',
  },
  {
    id: 'adult',
    label: 'Adult Serpent',
    minLevel: 16,
    maxLevel: 30,
    segmentCount: 28,
    baseRadius: 0.4,
    headScale: 1.4,
    maxHealth: 230,
    baseDamage: 65,
    canConstrict: true,
    abilitySummary: 'Constriction grip & deer/goat hunting',
  },
  {
    id: 'giant',
    label: 'Giant Serpent',
    minLevel: 31,
    maxLevel: 50,
    segmentCount: 34,
    baseRadius: 0.5,
    headScale: 1.65,
    maxHealth: 340,
    baseDamage: 95,
    canConstrict: true,
    abilitySummary: 'Ambush mastery & predator clashes',
  },
  {
    id: 'apex',
    label: 'Apex Predator',
    minLevel: 51,
    maxLevel: 99,
    segmentCount: 40,
    baseRadius: 0.6,
    headScale: 1.9,
    maxHealth: 480,
    baseDamage: 140,
    canConstrict: true,
    abilitySummary: 'Absolute territory dominance',
  },
];

export const SPECIES_SPECS: Record<SpeciesId, SpeciesSpec> = {
  wild: {
    id: 'wild',
    name: 'Emerald Vine Snake',
    tagline: 'Balanced jungle hunter ready to adapt',
    unlockLevel: 1,
    speedMult: 1.0,
    turnMult: 1.0,
    swimMult: 1.0,
    strikeDamageMult: 1.0,
    strikeRangeMult: 1.0,
    stealthMult: 1.0,
    healthMult: 1.0,
    staminaRegenMult: 1.0,
    primaryColor: '#3a6b35',
    secondaryColor: '#1f3d1d',
    bellyColor: '#b9c48d',
    eyeColor: '#e8b339',
    accentTrait: 'Balanced adaptability',
  },
  anaconda: {
    id: 'anaconda',
    name: 'Green Anaconda',
    tagline: 'Powerful swimmer and crushing constrictor',
    unlockLevel: 3,
    speedMult: 0.94,
    turnMult: 0.92,
    swimMult: 1.55,
    strikeDamageMult: 1.25,
    strikeRangeMult: 1.08,
    stealthMult: 1.15,
    healthMult: 1.38,
    staminaRegenMult: 1.1,
    primaryColor: '#485d2e',
    secondaryColor: '#1f2818',
    bellyColor: '#c2b66c',
    eyeColor: '#d99e32',
    accentTrait: '+55% Swim Speed · +38% Vitality · Heavy Constriction',
  },
  king_cobra: {
    id: 'king_cobra',
    name: 'King Cobra',
    tagline: 'Venomous lunge strikes and flaring hood intimidation',
    unlockLevel: 3,
    speedMult: 1.08,
    turnMult: 1.1,
    swimMult: 1.0,
    strikeDamageMult: 1.45,
    strikeRangeMult: 1.35,
    stealthMult: 0.95,
    healthMult: 1.1,
    staminaRegenMult: 1.15,
    primaryColor: '#5c4e2d',
    secondaryColor: '#261e12',
    bellyColor: '#dfc47c',
    eyeColor: '#e67e22',
    accentTrait: '+45% Strike Power · +35% Lunge Reach · Flaring Hood',
  },
  python: {
    id: 'python',
    name: 'Reticulated Python',
    tagline: 'Master of bush camouflage and devastating ambush strikes',
    unlockLevel: 3,
    speedMult: 0.98,
    turnMult: 1.05,
    swimMult: 1.15,
    strikeDamageMult: 1.35,
    strikeRangeMult: 1.15,
    stealthMult: 1.55,
    healthMult: 1.25,
    staminaRegenMult: 1.05,
    primaryColor: '#7a633b',
    secondaryColor: '#2d2317',
    bellyColor: '#d7cca8',
    eyeColor: '#f1c453',
    accentTrait: '+55% Stealth Cover · 2x Ambush Strike Damage',
  },
  black_mamba: {
    id: 'black_mamba',
    name: 'Black Mamba',
    tagline: 'Blistering speed, razor agility, and relentless pursuit',
    unlockLevel: 3,
    speedMult: 1.32,
    turnMult: 1.3,
    swimMult: 1.08,
    strikeDamageMult: 1.2,
    strikeRangeMult: 1.2,
    stealthMult: 1.1,
    healthMult: 0.95,
    staminaRegenMult: 1.45,
    primaryColor: '#363b38',
    secondaryColor: '#1a1e1c',
    bellyColor: '#8d968f',
    eyeColor: '#d9d3b8',
    accentTrait: '+32% Top Speed · +45% Stamina Recovery · Rapid Strikes',
  },
  titanoboa: {
    id: 'titanoboa',
    name: 'Primordial Titanoboa',
    tagline: 'Colossal mythic leviathan of ancient rivers and black swamps',
    unlockLevel: 12,
    speedMult: 1.04,
    turnMult: 1.0,
    swimMult: 1.65,
    strikeDamageMult: 1.5,
    strikeRangeMult: 1.25,
    stealthMult: 1.25,
    healthMult: 1.68,
    staminaRegenMult: 1.22,
    primaryColor: '#243c2c',
    secondaryColor: '#b58d3c',
    bellyColor: '#c2b98a',
    eyeColor: '#f5b841',
    accentTrait: '+68% Vitality · +65% Swim Speed · Mythic Constriction',
  },
  storm_viper: {
    id: 'storm_viper',
    name: 'Tempest Storm Viper',
    tagline: 'Mythic sky-forged striker crackling with relentless speed',
    unlockLevel: 12,
    speedMult: 1.42,
    turnMult: 1.38,
    swimMult: 1.15,
    strikeDamageMult: 1.58,
    strikeRangeMult: 1.42,
    stealthMult: 1.35,
    healthMult: 1.28,
    staminaRegenMult: 1.55,
    primaryColor: '#263645',
    secondaryColor: '#67d9c2',
    bellyColor: '#c7dce0',
    eyeColor: '#7af7e0',
    accentTrait: '+42% Speed · +58% Strike Power · +42% Lunge Reach',
  },
};

export const SKIN_PATTERNS: Record<SkinPatternId, SkinPatternSpec> = {
  emerald_canopy: {
    id: 'emerald_canopy',
    name: 'Emerald Canopy',
    description: 'Natural rainforest dappled greens for foliage blending.',
    primaryColor: '#3b6d37',
    secondaryColor: '#1b381b',
    bellyColor: '#bfc98e',
    patternType: 'diamond',
    unlockHint: 'Default',
  },
  sunlit_ochre: {
    id: 'sunlit_ochre',
    name: 'Savanna Ochre',
    description: 'Warm sandstone banding forged for sunlit dunes.',
    primaryColor: '#8c6d3f',
    secondaryColor: '#3b2b18',
    bellyColor: '#dfd1a7',
    patternType: 'bands',
    unlockHint: 'Reach Level 5',
  },
  jade_temple: {
    id: 'jade_temple',
    name: 'Jade Temple',
    description: 'Deep malachite scales mottled with moss and ancient bronze.',
    primaryColor: '#236656',
    secondaryColor: '#13312b',
    bellyColor: '#b7c7a2',
    patternType: 'jade_scales',
    unlockHint: 'Discover Sunken Temple Shrine',
  },
  obsidian_gold: {
    id: 'obsidian_gold',
    name: 'Obsidian Gold',
    description: 'Volcanic charcoal dorsal plates threaded with desert gold.',
    primaryColor: '#262522',
    secondaryColor: '#c99b3b',
    bellyColor: '#a69878',
    patternType: 'reticulated',
    unlockHint: 'Discover Golden Oasis Grotto',
  },
  coral_viper: {
    id: 'coral_viper',
    name: 'Highland Coral',
    description: 'Warning crimson and slate bands of apex mountain vipers.',
    primaryColor: '#8f3224',
    secondaryColor: '#1e1b18',
    bellyColor: '#e5cc9c',
    patternType: 'bands',
    unlockHint: 'Discover Eagle Crest Cave',
  },
  celestial_sovereign: {
    id: 'celestial_sovereign',
    name: 'Celestial Sovereign',
    description: 'Ancient obsidian dorsal armor veined with emerald sanctuary fire and gold.',
    primaryColor: '#1b1d24',
    secondaryColor: '#4be3a8',
    bellyColor: '#e2c26e',
    patternType: 'reticulated',
    unlockHint: 'Defeat the Obsidian Leviathan',
  },
};

export const CREATURE_SPECS: Record<CreatureKind, CreatureSpec> = {
  beetle: {
    kind: 'beetle',
    name: 'Forest Beetle',
    biomes: ['jungle', 'riverlands', 'swamp', 'bamboo_forest', 'mangrove_lagoon'],
    isPredator: false,
    policy: 'prey_flee',
    maxHp: 10,
    xpReward: 22,
    hungerRestore: 14,
    healthRestore: 6,
    speed: 2.1,
    fleeSpeed: 4.1,
    attackDamage: 0,
    attackRange: 0,
    detectRadius: 7,
    scale: 0.44,
    bodySize: 0.55,
    aquatic: false,
    aerial: false,
    bodyColor: '#3f5c2d',
    accentColor: '#b3883c',
  },
  cricket: {
    kind: 'cricket',
    name: 'Jungle Cricket',
    biomes: ['jungle', 'riverlands', 'desert', 'bamboo_forest', 'savanna'],
    isPredator: false,
    policy: 'prey_hop',
    maxHp: 12,
    xpReward: 25,
    hungerRestore: 16,
    healthRestore: 7,
    speed: 2.6,
    fleeSpeed: 4.9,
    attackDamage: 0,
    attackRange: 0,
    detectRadius: 8,
    scale: 0.48,
    bodySize: 0.72,
    aquatic: false,
    aerial: false,
    bodyColor: '#5c7a30',
    accentColor: '#9eb856',
  },
  frog: {
    kind: 'frog',
    name: 'Marsh Frog',
    biomes: ['swamp', 'riverlands', 'jungle', 'bamboo_forest', 'mangrove_lagoon'],
    isPredator: false,
    policy: 'prey_hop',
    maxHp: 20,
    xpReward: 28,
    hungerRestore: 19,
    healthRestore: 8,
    speed: 3.1,
    fleeSpeed: 5.8,
    attackDamage: 0,
    attackRange: 0,
    detectRadius: 9,
    scale: 0.72,
    bodySize: 1.15,
    aquatic: false,
    aerial: false,
    bodyColor: '#4c7c32',
    accentColor: '#d9a438',
  },
  rabbit: {
    kind: 'rabbit',
    name: 'Jungle Hare',
    biomes: ['jungle', 'riverlands', 'bamboo_forest', 'savanna'],
    isPredator: false,
    policy: 'prey_flee',
    maxHp: 28,
    xpReward: 36,
    hungerRestore: 24,
    healthRestore: 11,
    speed: 4.0,
    fleeSpeed: 8.6,
    attackDamage: 0,
    attackRange: 0,
    detectRadius: 12,
    scale: 0.88,
    bodySize: 2.2,
    aquatic: false,
    aerial: false,
    bodyColor: '#9b8164',
    accentColor: '#dfd3be',
  },
  lizard: {
    kind: 'lizard',
    name: 'Sand Skink',
    biomes: ['desert', 'mountains', 'red_canyon', 'volcanic_caldera', 'savanna'],
    isPredator: false,
    policy: 'prey_flee',
    maxHp: 24,
    xpReward: 32,
    hungerRestore: 20,
    healthRestore: 10,
    speed: 4.5,
    fleeSpeed: 8.8,
    attackDamage: 0,
    attackRange: 0,
    detectRadius: 11,
    scale: 0.85,
    bodySize: 1.45,
    aquatic: false,
    aerial: false,
    bodyColor: '#b58d52',
    accentColor: '#754e28',
  },
  fish: {
    kind: 'fish',
    name: 'River Carp',
    biomes: ['riverlands', 'swamp', 'mangrove_lagoon'],
    isPredator: false,
    policy: 'prey_swim',
    maxHp: 22,
    xpReward: 32,
    hungerRestore: 22,
    healthRestore: 12,
    speed: 3.8,
    fleeSpeed: 7.4,
    attackDamage: 0,
    attackRange: 0,
    detectRadius: 10,
    scale: 0.82,
    bodySize: 1.55,
    aquatic: true,
    aerial: false,
    bodyColor: '#6d98a3',
    accentColor: '#d27c44',
  },
  bird: {
    kind: 'bird',
    name: 'Canopy Toucan',
    biomes: ['jungle', 'riverlands', 'bamboo_forest', 'mangrove_lagoon', 'savanna'],
    isPredator: false,
    policy: 'prey_hop',
    maxHp: 24,
    xpReward: 36,
    hungerRestore: 22,
    healthRestore: 10,
    speed: 3.6,
    fleeSpeed: 9.2,
    attackDamage: 0,
    attackRange: 0,
    detectRadius: 11,
    scale: 0.84,
    bodySize: 1.85,
    aquatic: false,
    aerial: false,
    bodyColor: '#25282c',
    accentColor: '#e6942a',
  },
  turtle: {
    kind: 'turtle',
    name: 'River Terrapin',
    biomes: ['riverlands', 'swamp', 'mangrove_lagoon'],
    isPredator: false,
    policy: 'prey_graze',
    maxHp: 58,
    xpReward: 55,
    hungerRestore: 34,
    healthRestore: 16,
    speed: 1.9,
    fleeSpeed: 3.4,
    attackDamage: 0,
    attackRange: 0,
    detectRadius: 8,
    scale: 1.05,
    bodySize: 2.75,
    aquatic: false,
    aerial: false,
    bodyColor: '#4c5c38',
    accentColor: '#7e6c44',
  },
  deer: {
    kind: 'deer',
    name: 'Forest Stag',
    biomes: ['jungle', 'riverlands', 'bamboo_forest', 'savanna'],
    isPredator: false,
    policy: 'prey_graze',
    maxHp: 95,
    xpReward: 88,
    hungerRestore: 48,
    healthRestore: 24,
    speed: 3.8,
    fleeSpeed: 10.6,
    attackDamage: 0,
    attackRange: 0,
    detectRadius: 15,
    scale: 1.35,
    bodySize: 5.8,
    aquatic: false,
    aerial: false,
    bodyColor: '#8d6440',
    accentColor: '#dfd2ba',
  },
  goat: {
    kind: 'goat',
    name: 'Crag Ibex',
    biomes: ['mountains', 'red_canyon', 'volcanic_caldera'],
    isPredator: false,
    policy: 'prey_graze',
    maxHp: 105,
    xpReward: 95,
    hungerRestore: 50,
    healthRestore: 26,
    speed: 3.6,
    fleeSpeed: 9.8,
    attackDamage: 0,
    attackRange: 0,
    detectRadius: 14,
    scale: 1.25,
    bodySize: 5.2,
    aquatic: false,
    aerial: false,
    bodyColor: '#8c867a',
    accentColor: '#3a342c',
  },
  crocodile: {
    kind: 'crocodile',
    name: 'Swamp Crocodile',
    biomes: ['swamp', 'riverlands', 'mangrove_lagoon'],
    isPredator: true,
    policy: 'predator_ambush',
    maxHp: 185,
    xpReward: 160,
    hungerRestore: 65,
    healthRestore: 30,
    speed: 3.2,
    fleeSpeed: 8.6,
    attackDamage: 24,
    attackRange: 3.6,
    detectRadius: 17,
    scale: 1.55,
    bodySize: 8.2,
    aquatic: false,
    aerial: false,
    bodyColor: '#465436',
    accentColor: '#28301e',
  },
  eagle: {
    kind: 'eagle',
    name: 'Highland Eagle',
    biomes: ['mountains', 'desert', 'jungle', 'red_canyon', 'volcanic_caldera', 'savanna'],
    isPredator: true,
    policy: 'predator_swoop',
    maxHp: 120,
    xpReward: 135,
    hungerRestore: 45,
    healthRestore: 22,
    speed: 7.5,
    fleeSpeed: 13.5,
    attackDamage: 18,
    attackRange: 3.0,
    detectRadius: 21,
    scale: 1.2,
    bodySize: 4.1,
    aquatic: false,
    aerial: true,
    bodyColor: '#4f3a27',
    accentColor: '#d9c698',
  },
  rival_snake: {
    kind: 'rival_snake',
    name: 'Rival Viper',
    biomes: [
      'jungle',
      'desert',
      'swamp',
      'mountains',
      'bamboo_forest',
      'red_canyon',
      'volcanic_caldera',
      'savanna',
    ],
    isPredator: true,
    policy: 'rival_flank',
    maxHp: 135,
    xpReward: 145,
    hungerRestore: 55,
    healthRestore: 25,
    speed: 5.2,
    fleeSpeed: 8.4,
    attackDamage: 20,
    attackRange: 3.2,
    detectRadius: 16,
    scale: 1.15,
    bodySize: 3.5,
    aquatic: false,
    aerial: false,
    bodyColor: '#7a3b2a',
    accentColor: '#291712',
  },
  boss_jaguar: {
    kind: 'boss_jaguar',
    name: 'Shadow Jaguar',
    biomes: ['jungle'],
    isPredator: true,
    isBoss: true,
    bossTitle: 'Emerald Jungle Guardian',
    bossBiome: 'jungle',
    policy: 'rival_flank',
    maxHp: 320,
    xpReward: 280,
    hungerRestore: 90,
    healthRestore: 55,
    speed: 6.1,
    fleeSpeed: 11.2,
    attackDamage: 24,
    attackRange: 4.0,
    detectRadius: 21,
    scale: 1.55,
    bodySize: 1.0,
    aquatic: false,
    aerial: false,
    bodyColor: '#1f1e22',
    accentColor: '#c99b3b',
  },
  boss_caiman: {
    kind: 'boss_caiman',
    name: 'Ancient River Caiman',
    biomes: ['riverlands'],
    isPredator: true,
    isBoss: true,
    bossTitle: 'Riverlands Sovereign',
    bossBiome: 'riverlands',
    policy: 'predator_ambush',
    maxHp: 380,
    xpReward: 320,
    hungerRestore: 95,
    healthRestore: 60,
    speed: 4.2,
    fleeSpeed: 9.8,
    attackDamage: 28,
    attackRange: 4.4,
    detectRadius: 21,
    scale: 2.05,
    bodySize: 1.0,
    aquatic: false,
    aerial: false,
    bodyColor: '#36442c',
    accentColor: '#c59c4a',
  },
  boss_titan_boa: {
    kind: 'boss_titan_boa',
    name: 'Swamp Titan Boa',
    biomes: ['swamp'],
    isPredator: true,
    isBoss: true,
    bossTitle: 'Murky Swamp Matriarch',
    bossBiome: 'swamp',
    policy: 'rival_flank',
    maxHp: 420,
    xpReward: 350,
    hungerRestore: 100,
    healthRestore: 65,
    speed: 5.4,
    fleeSpeed: 9.2,
    attackDamage: 26,
    attackRange: 4.2,
    detectRadius: 20,
    scale: 1.9,
    bodySize: 1.0,
    aquatic: false,
    aerial: false,
    bodyColor: '#2c4833',
    accentColor: '#d4a648',
  },
  boss_pharaoh_cobra: {
    kind: 'boss_pharaoh_cobra',
    name: 'Dune Pharaoh Cobra',
    biomes: ['desert'],
    isPredator: true,
    isBoss: true,
    bossTitle: 'Sunscorched Desert Warden',
    bossBiome: 'desert',
    policy: 'rival_flank',
    maxHp: 360,
    xpReward: 340,
    hungerRestore: 90,
    healthRestore: 55,
    speed: 6.0,
    fleeSpeed: 10.6,
    attackDamage: 30,
    attackRange: 4.3,
    detectRadius: 22,
    scale: 1.75,
    bodySize: 1.0,
    aquatic: false,
    aerial: false,
    bodyColor: '#2a241b',
    accentColor: '#dca93a',
  },
  boss_golden_roc: {
    kind: 'boss_golden_roc',
    name: 'Golden Canyon Hawk',
    biomes: ['mountains'],
    isPredator: true,
    isBoss: true,
    bossTitle: 'Highland Cliffs Apex',
    bossBiome: 'mountains',
    policy: 'predator_swoop',
    maxHp: 340,
    xpReward: 360,
    hungerRestore: 90,
    healthRestore: 60,
    speed: 8.6,
    fleeSpeed: 15.0,
    attackDamage: 26,
    attackRange: 3.8,
    detectRadius: 26,
    scale: 1.85,
    bodySize: 1.0,
    aquatic: false,
    aerial: true,
    bodyColor: '#5c411e',
    accentColor: '#e6be58',
  },
  boss_clouded_leopard: {
    kind: 'boss_clouded_leopard',
    name: 'Jade Clouded Leopard',
    biomes: ['bamboo_forest'],
    isPredator: true,
    isBoss: true,
    bossTitle: 'Bamboo Grove Stalker',
    bossBiome: 'bamboo_forest',
    policy: 'rival_flank',
    maxHp: 370,
    xpReward: 340,
    hungerRestore: 95,
    healthRestore: 60,
    speed: 6.6,
    fleeSpeed: 11.8,
    attackDamage: 27,
    attackRange: 4.1,
    detectRadius: 23,
    scale: 1.62,
    bodySize: 1.0,
    aquatic: false,
    aerial: false,
    bodyColor: '#8d8152',
    accentColor: '#2c3d29',
  },
  boss_horned_viper: {
    kind: 'boss_horned_viper',
    name: 'Crimson Horned Viper',
    biomes: ['red_canyon'],
    isPredator: true,
    isBoss: true,
    bossTitle: 'Badlands Mesa Sovereign',
    bossBiome: 'red_canyon',
    policy: 'rival_flank',
    maxHp: 390,
    xpReward: 360,
    hungerRestore: 95,
    healthRestore: 60,
    speed: 6.2,
    fleeSpeed: 11.0,
    attackDamage: 32,
    attackRange: 4.5,
    detectRadius: 23,
    scale: 1.82,
    bodySize: 1.0,
    aquatic: false,
    aerial: false,
    bodyColor: '#993e28',
    accentColor: '#e0a958',
  },
  boss_magma_komodo: {
    kind: 'boss_magma_komodo',
    name: 'Obsidian Magma Monitor',
    biomes: ['volcanic_caldera'],
    isPredator: true,
    isBoss: true,
    bossTitle: 'Caldera Ember Titan',
    bossBiome: 'volcanic_caldera',
    policy: 'predator_ambush',
    maxHp: 490,
    xpReward: 420,
    hungerRestore: 100,
    healthRestore: 75,
    speed: 4.9,
    fleeSpeed: 9.8,
    attackDamage: 34,
    attackRange: 4.6,
    detectRadius: 24,
    scale: 2.15,
    bodySize: 1.0,
    aquatic: false,
    aerial: false,
    bodyColor: '#242024',
    accentColor: '#e85d28',
  },
  boss_sea_krait: {
    kind: 'boss_sea_krait',
    name: 'Tidal Reef Krait',
    biomes: ['mangrove_lagoon'],
    isPredator: true,
    isBoss: true,
    bossTitle: 'Mangrove Lagoon Sovereign',
    bossBiome: 'mangrove_lagoon',
    policy: 'rival_flank',
    maxHp: 400,
    xpReward: 370,
    hungerRestore: 95,
    healthRestore: 65,
    speed: 6.0,
    fleeSpeed: 11.4,
    attackDamage: 29,
    attackRange: 4.4,
    detectRadius: 23,
    scale: 1.88,
    bodySize: 1.0,
    aquatic: false,
    aerial: false,
    bodyColor: '#1f4f5c',
    accentColor: '#5ee2d2',
  },
  boss_savanna_lion: {
    kind: 'boss_savanna_lion',
    name: 'Sunmane Savanna Lion',
    biomes: ['savanna'],
    isPredator: true,
    isBoss: true,
    bossTitle: 'Golden Savanna Apex',
    bossBiome: 'savanna',
    policy: 'rival_flank',
    maxHp: 440,
    xpReward: 390,
    hungerRestore: 100,
    healthRestore: 68,
    speed: 6.8,
    fleeSpeed: 12.0,
    attackDamage: 31,
    attackRange: 4.4,
    detectRadius: 25,
    scale: 1.78,
    bodySize: 1.0,
    aquatic: false,
    aerial: false,
    bodyColor: '#c29244',
    accentColor: '#5c3416',
  },
  rival_sibling: {
    kind: 'rival_sibling',
    name: 'Clutch Rival',
    biomes: [
      'jungle',
      'riverlands',
      'swamp',
      'desert',
      'mountains',
      'bamboo_forest',
      'red_canyon',
      'volcanic_caldera',
      'mangrove_lagoon',
      'savanna',
    ],
    isPredator: true,
    policy: 'rival_flank',
    maxHp: 175,
    xpReward: 185,
    hungerRestore: 65,
    healthRestore: 35,
    speed: 5.9,
    fleeSpeed: 9.8,
    attackDamage: 22,
    attackRange: 3.5,
    detectRadius: 19,
    scale: 1.32,
    bodySize: 1.0,
    aquatic: false,
    aerial: false,
    bodyColor: '#8c4b24',
    accentColor: '#e5b84b',
  },
  boss_leviathan: {
    kind: 'boss_leviathan',
    name: 'Obsidian Leviathan',
    biomes: ['jungle'],
    isPredator: true,
    isBoss: true,
    bossTitle: 'Primordial Broodmother',
    bossBiome: 'jungle',
    policy: 'rival_flank',
    maxHp: 750,
    xpReward: 620,
    hungerRestore: 100,
    healthRestore: 100,
    speed: 6.4,
    fleeSpeed: 12.2,
    attackDamage: 36,
    attackRange: 4.8,
    detectRadius: 28,
    scale: 2.35,
    bodySize: 1.0,
    aquatic: false,
    aerial: false,
    bodyColor: '#181a21',
    accentColor: '#4be3a8',
  },
};

export function getXpForNextLevel(level: number): number {
  const clamped = Math.max(1, Math.floor(level));
  return Math.round(50 + (clamped - 1) * 28 + Math.pow(clamped - 1, 1.35) * 8);
}

export function getGrowthStageForLevel(level: number): GrowthStageSpec {
  const lvl = Math.max(1, Math.floor(level));
  for (let i = GROWTH_STAGES.length - 1; i >= 0; i--) {
    if (lvl >= GROWTH_STAGES[i].minLevel) {
      return GROWTH_STAGES[i];
    }
  }
  return GROWTH_STAGES[0];
}

export function getGrowthStageIndex(stageId: GrowthStageId): number {
  return GROWTH_STAGES.findIndex((s) => s.id === stageId);
}

/**
 * Biological size score for the player serpent at a given level (plus optional fractional XP progress 0..1).
 * A brand-new Level 1 hatchling starts at 1.0 and can only swallow prey with bodySize <= snakeSize.
 */
export function getSnakeSizeScore(
  level: number,
  speciesId: SpeciesId,
  xpFraction = 0,
): number {
  const effectiveLvl = Math.max(1, level) + Math.max(0, Math.min(0.99, xpFraction));
  const speciesMult = speciesId === 'anaconda' ? 1.1 : speciesId === 'python' ? 1.05 : 1.0;
  // Lvl 1.0 -> 1.00, Lvl 2 -> 1.35, Lvl 3 -> 1.70, Lvl 5 -> 2.40, Lvl 6 -> 2.75, Lvl 16 -> 6.25, Lvl 31 -> 11.5
  const base = 1.0 + (effectiveLvl - 1) * 0.35;
  return Math.round(base * speciesMult * 100) / 100;
}

export interface PreySizeCheck {
  canEat: boolean;
  snakeSize: number;
  preySize: number;
  requiredLevel: number;
}

export function canSnakeEatCreature(
  level: number,
  speciesId: SpeciesId,
  kind: CreatureKind,
  xpFraction = 0,
): PreySizeCheck {
  const spec = CREATURE_SPECS[kind];
  const snakeSize = getSnakeSizeScore(level, speciesId, xpFraction);
  const canEat = snakeSize >= spec.bodySize;
  const speciesMult = speciesId === 'anaconda' ? 1.1 : speciesId === 'python' ? 1.05 : 1.0;
  const requiredLevel = Math.max(
    1,
    Math.ceil((spec.bodySize / speciesMult - 1.0) / 0.35 + 1 - 1e-6),
  );
  return {
    canEat,
    snakeSize,
    preySize: spec.bodySize,
    requiredLevel,
  };
}

export function computeEffectiveStats(
  level: number,
  speciesId: SpeciesId,
  xpFraction = 0,
  claimedTerritories: readonly BiomeId[] = [],
) {
  const stage = getGrowthStageForLevel(level);
  const species = SPECIES_SPECS[speciesId];
  const perks = computeTerritoryPerkBonuses(claimedTerritories);
  const smoothLevel = Math.max(1, level) + Math.max(0, Math.min(0.99, xpFraction));
  const levelProgress = Math.min(60, Math.max(0, smoothLevel - 1));
  const scaleFactor = 1 + levelProgress * 0.018;

  const maxHealth = Math.round(
    (stage.maxHealth + Math.floor(levelProgress) * 6) * species.healthMult + perks.bonusMaxHealth,
  );
  const strikeDamage = Math.round(
    (stage.baseDamage + Math.floor(levelProgress) * 2.5) *
      species.strikeDamageMult *
      perks.strikeDamageMult,
  );
  // Tiny hatchling moves agilely; grows faster & stronger as it matures
  const baseSpeed =
    6.9 * species.speedMult * perks.moveSpeedMult * (1 + Math.min(0.24, levelProgress * 0.008));
  const sprintSpeed = baseSpeed * 1.62;
  const stealthSpeed = baseSpeed * 0.56;
  const swimSpeed = baseSpeed * 0.88 * species.swimMult * perks.swimSpeedMult;
  const turnSpeed = 3.05 * species.turnMult * perks.turnSpeedMult;

  // Continuous, clearly visible growth from tiny Lvl 1 hatchling (radius ~0.10, head ~0.50) up through Apex!
  let bodyRadius: number;
  let headScale: number;
  if (smoothLevel < 6) {
    // Smooth visible baby growth from Lvl 1 (tiny) -> Lvl 6 (juvenile)
    const babyT = (smoothLevel - 1) / 5;
    bodyRadius = 0.10 + babyT * (0.30 - 0.10);
    headScale = 0.50 + babyT * (1.12 - 0.50);
  } else {
    bodyRadius = stage.baseRadius * (0.94 + Math.min(0.32, (smoothLevel - stage.minLevel) * 0.016));
    headScale = stage.headScale * (0.96 + Math.min(0.18, (smoothLevel - stage.minLevel) * 0.01));
  }

  const strikeRange = (2.15 + headScale * 1.05) * species.strikeRangeMult * perks.strikeRangeMult;
  const segmentCount = Math.min(44, stage.segmentCount + Math.floor((level - stage.minLevel) * 1.4));
  const segmentSpacing = Math.max(0.20, bodyRadius * 1.72);
  const snakeSize = getSnakeSizeScore(level, speciesId, xpFraction);

  return {
    stage,
    species,
    perks,
    scaleFactor,
    snakeSize,
    maxHealth,
    strikeDamage,
    baseSpeed,
    sprintSpeed,
    stealthSpeed,
    swimSpeed,
    turnSpeed,
    strikeRange,
    segmentCount,
    bodyRadius,
    headScale,
    segmentSpacing,
    staminaRegen: 22 * species.staminaRegenMult * perks.staminaRegenMult,
    stealthDetectionMult: 1 / species.stealthMult,
  };
}

export interface XpGainResult {
  previousLevel: number;
  level: number;
  xp: number;
  xpToNext: number;
  leveledUp: boolean;
  stageChanged: boolean;
  newStage: GrowthStageSpec;
}

export function applyXpGain(
  currentLevel: number,
  currentXp: number,
  amount: number,
): XpGainResult {
  const previousLevel = Math.max(1, currentLevel);
  let level = previousLevel;
  let xp = Math.max(0, currentXp) + Math.max(0, amount);
  const prevStage = getGrowthStageForLevel(level);
  let leveledUp = false;

  let xpToNext = getXpForNextLevel(level);
  while (xp >= xpToNext && level < 99) {
    xp -= xpToNext;
    level += 1;
    leveledUp = true;
    xpToNext = getXpForNextLevel(level);
  }

  const newStage = getGrowthStageForLevel(level);
  return {
    previousLevel,
    level,
    xp,
    xpToNext,
    leveledUp,
    stageChanged: newStage.id !== prevStage.id,
    newStage,
  };
}

export interface LevelCompletionAlertContent {
  title: string;
  subtitle: string;
  detail: string;
  tone: 'level';
}

export function buildLevelCompletionAlert(params: {
  previousLevel: number;
  newLevel: number;
  xpToNext: number;
  stageChanged: boolean;
  newStage: GrowthStageSpec;
  species: SpeciesId;
}): LevelCompletionAlertContent {
  const { previousLevel, newLevel, xpToNext, stageChanged, newStage, species } = params;
  const levelsCompleted = Math.max(1, newLevel - previousLevel);
  const title =
    levelsCompleted === 1
      ? `Level ${previousLevel} Complete!`
      : `Levels ${previousLevel}–${newLevel - 1} Complete!`;

  const subtitle =
    newLevel >= 99
      ? `Max Level 99 Reached · ${newStage.label}`
      : `Next Level: Level ${newLevel} · ${newStage.label}`;

  const evolutionUnlocked = previousLevel < 3 && newLevel >= 3 && species === 'wild';
  let detail: string;
  if (evolutionUnlocked) {
    detail = 'Evolution unlocked! Press Tab to choose your apex species';
  } else if (stageChanged) {
    detail = `New Growth Stage · ${newStage.abilitySummary}`;
  } else if (newLevel >= 99) {
    detail = 'Absolute wild dominion achieved across all biomes';
  } else {
    detail = `Larger body & bigger prey unlocked · ${Math.round(xpToNext)} XP to complete Level ${newLevel}`;
  }

  return {
    title,
    subtitle,
    detail,
    tone: 'level',
  };
}

export {
  SURVIVAL_CONFIG,
  applyEmergencyRegurgitate,
  computeActionEnergyCost,
  computeFeedingHunger,
  computeHungerStaminaModifiers,
  computeStaminaFatigueModifiers,
  isSwimmingAgainstRiverCurrent,
  shouldAutoRegurgitateOnHit,
  stepVitals,
  updateSprintLock,
  type HungerStaminaModifiers,
  type HungerTierId,
  type StaminaFatigueInput,
  type StaminaFatigueModifiers,
  type StaminaFatigueTier,
  type VitalsInput,
  type VitalsOutput,
} from './survival';

/**
 * Pure spine-chain kinematics: maintains exact `spacing` between consecutive
 * snake body segments while following the head trajectory smoothly over 3D terrain.
 */
export function advanceSpineSegments(
  segments: SpinePoint[],
  headX: number,
  headY: number,
  headZ: number,
  headYaw: number,
  spacing: number,
  heightSampler: (x: number, z: number) => number,
  lateralWavePhase: number,
  lateralWaveAmp: number,
): void {
  if (segments.length === 0) return;

  segments[0].x = headX;
  segments[0].y = headY;
  segments[0].z = headZ;
  segments[0].yaw = headYaw;

  for (let i = 1; i < segments.length; i++) {
    const prev = segments[i - 1];
    const curr = segments[i];
    let dx = curr.x - prev.x;
    let dz = curr.z - prev.z;
    let dist = Math.hypot(dx, dz);

    if (dist < 1e-5) {
      dx = -Math.sin(prev.yaw);
      dz = -Math.cos(prev.yaw);
      dist = 1;
    }

    const dirX = dx / dist;
    const dirZ = dz / dist;

    // Pull segment to exact arc-length spacing behind previous segment
    let nx = prev.x + dirX * spacing;
    let nz = prev.z + dirZ * spacing;

    // Subtle biological S-curve lateral slither ripple perpendicular to spine direction
    if (lateralWaveAmp > 0.0001) {
      const wave =
        Math.sin(lateralWavePhase - i * 0.58) *
        lateralWaveAmp *
        Math.min(1, i * 0.22);
      const perpX = -dirZ;
      const perpZ = dirX;
      nx += perpX * wave;
      nz += perpZ * wave;

      // Re-project to exact spacing so body never stretches
      const rdx = nx - prev.x;
      const rdz = nz - prev.z;
      const rDist = Math.hypot(rdx, rdz) || 1;
      nx = prev.x + (rdx / rDist) * spacing;
      nz = prev.z + (rdz / rDist) * spacing;
    }

    curr.x = nx;
    curr.z = nz;
    curr.y = heightSampler(nx, nz);
    curr.yaw = Math.atan2(prev.x - curr.x, prev.z - curr.z);
  }
}

export function getSegmentRadiusProfile(
  index: number,
  total: number,
  baseRadius: number,
  species: SpeciesId,
): number {
  const t = index / Math.max(1, total - 1);
  // Slight neck pinch, fuller muscular torso, graceful tapered tail
  let profile: number;
  if (t < 0.08) {
    profile = 0.82 + (t / 0.08) * 0.22;
  } else if (t < 0.55) {
    profile = 1.04 - ((t - 0.08) / 0.47) * 0.14;
  } else {
    const tailT = (t - 0.55) / 0.45;
    profile = 0.9 * Math.pow(1 - tailT, 0.72) + 0.12;
  }
  if (species === 'titanoboa') {
    profile *= 1.32;
  } else if (species === 'anaconda') {
    profile *= 1.18;
  } else if (species === 'black_mamba') {
    profile *= 0.86;
  } else if (species === 'storm_viper') {
    profile *= 0.92;
  }
  return baseRadius * profile;
}
