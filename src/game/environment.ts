import { computeDroughtWaterOffset, shouldTriggerNaturalDrought } from './drought';
import type { SprintMode } from './input';

export type { SprintMode };
export type SeasonId = 'monsoon' | 'transitional' | 'dry';

export type DayPhaseId =
  | 'sunrise'
  | 'morning'
  | 'afternoon'
  | 'golden_hour'
  | 'sunset'
  | 'twilight'
  | 'night'
  | 'midnight';

export type WeatherId =
  | 'clear'
  | 'partly_cloudy'
  | 'overcast'
  | 'morning_mist'
  | 'dense_fog'
  | 'light_rain'
  | 'heavy_rain'
  | 'thunderstorm'
  | 'windstorm';

export type GraphicsPresetId = 'low' | 'medium' | 'high' | 'ultra';

export interface GameSettings {
  graphicsPreset: GraphicsPresetId;
  shadowsEnabled: boolean;
  weatherEffects: boolean;
  drawDistance: number; // 160..300
  audioVolume: number; // 0..1
  cameraSensitivity: number; // 0.4..2.0
  timeScale: number; // 1, 4, 12, 30
  weatherLock: WeatherId | 'auto';
  sprintMode: SprintMode;
}

export interface WeatherSpec {
  id: WeatherId;
  label: string;
  rainIntensity: number; // 0..1
  fogDensity: number; // exponential fog base
  cloudCover: number; // 0..1
  windStrength: number; // 0..1
  visibilityMult: number; // 0.35..1.0 (affects wildlife detection)
  sunDampen: number; // 0.25..1.0
  wetRate: number; // wetness gain per second
  lightningChancePerSec: number;
}

export interface SeasonSpec {
  id: SeasonId;
  label: string;
  description: string;
  baseWaterOffset: number; // meters relative to WATER_LEVEL
  foliageHueShift: number;
  foliageSatShift: number;
  foliageLightShift: number;
  hydrationDrainMult: number;
  weatherWeights: Record<WeatherId, number>;
}

export interface EnvironmentState {
  dayNumber: number;
  worldHour: number; // 0..24 continuous
  dayPhase: DayPhaseId;
  dayPhaseLabel: string;
  season: SeasonId;
  seasonLabel: string;
  weather: WeatherId;
  weatherLabel: string;
  nextWeatherTimer: number;
  // Smooth interpolated physical values
  rainIntensity: number;
  fogDensity: number;
  cloudCover: number;
  windStrength: number;
  visibilityMult: number;
  surfaceWetness: number; // 0..1
  waterLevelOffset: number; // -0.15 .. +0.55 meters
  lightningFlash: number; // 0..1 rapid spike & decay
  thunderPendingDelay: number; // seconds until thunder boom
  thunderJustStruck: boolean;
  nocturnalFactor: number; // 0 (full day) .. 1 (full night)
  fireflyFactor: number; // 0..1
  starVisibility: number; // 0..1
  sunElevation: number; // -1..1
  sunAzimuth: number; // radians
  bloodMoonActive: boolean;
  bloodMoonIntensity: number; // 0..1 smooth transition
  bloodMoonOverride: boolean | null; // null = natural every 3rd night, true/false = manual
  droughtActive: boolean;
  droughtIntensity: number; // 0..1 smooth transition
  droughtOverride: boolean | null; // null = natural during Dry Season (Day 2+ or Lv 3+), true/false = manual
}

export const DAY_PHASE_LABELS: Record<DayPhaseId, string> = {
  sunrise: 'Sunrise',
  morning: 'Morning',
  afternoon: 'Afternoon',
  golden_hour: 'Golden Hour',
  sunset: 'Sunset',
  twilight: 'Twilight',
  night: 'Night',
  midnight: 'Midnight',
};

export const WEATHER_SPECS: Record<WeatherId, WeatherSpec> = {
  clear: {
    id: 'clear',
    label: 'Clear Skies',
    rainIntensity: 0,
    fogDensity: 0.0068,
    cloudCover: 0.14,
    windStrength: 0.15,
    visibilityMult: 1.0,
    sunDampen: 1.0,
    wetRate: -0.025,
    lightningChancePerSec: 0,
  },
  partly_cloudy: {
    id: 'partly_cloudy',
    label: 'Partly Cloudy',
    rainIntensity: 0,
    fogDensity: 0.0076,
    cloudCover: 0.45,
    windStrength: 0.25,
    visibilityMult: 0.96,
    sunDampen: 0.88,
    wetRate: -0.018,
    lightningChancePerSec: 0,
  },
  overcast: {
    id: 'overcast',
    label: 'Overcast',
    rainIntensity: 0,
    fogDensity: 0.0094,
    cloudCover: 0.82,
    windStrength: 0.35,
    visibilityMult: 0.86,
    sunDampen: 0.62,
    wetRate: -0.008,
    lightningChancePerSec: 0,
  },
  morning_mist: {
    id: 'morning_mist',
    label: 'Morning Mist',
    rainIntensity: 0,
    fogDensity: 0.0145,
    cloudCover: 0.38,
    windStrength: 0.1,
    visibilityMult: 0.68,
    sunDampen: 0.82,
    wetRate: 0.004,
    lightningChancePerSec: 0,
  },
  dense_fog: {
    id: 'dense_fog',
    label: 'Dense Jungle Fog',
    rainIntensity: 0,
    fogDensity: 0.023,
    cloudCover: 0.72,
    windStrength: 0.08,
    visibilityMult: 0.48,
    sunDampen: 0.56,
    wetRate: 0.008,
    lightningChancePerSec: 0,
  },
  light_rain: {
    id: 'light_rain',
    label: 'Light Rain',
    rainIntensity: 0.42,
    fogDensity: 0.0125,
    cloudCover: 0.8,
    windStrength: 0.42,
    visibilityMult: 0.76,
    sunDampen: 0.55,
    wetRate: 0.045,
    lightningChancePerSec: 0,
  },
  heavy_rain: {
    id: 'heavy_rain',
    label: 'Heavy Rain',
    rainIntensity: 0.82,
    fogDensity: 0.0168,
    cloudCover: 0.94,
    windStrength: 0.68,
    visibilityMult: 0.6,
    sunDampen: 0.42,
    wetRate: 0.085,
    lightningChancePerSec: 0.015,
  },
  thunderstorm: {
    id: 'thunderstorm',
    label: 'Thunderstorm',
    rainIntensity: 1.0,
    fogDensity: 0.0195,
    cloudCover: 1.0,
    windStrength: 0.92,
    visibilityMult: 0.52,
    sunDampen: 0.32,
    wetRate: 0.11,
    lightningChancePerSec: 0.14,
  },
  windstorm: {
    id: 'windstorm',
    label: 'Tropical Windstorm',
    rainIntensity: 0.18,
    fogDensity: 0.0115,
    cloudCover: 0.76,
    windStrength: 1.0,
    visibilityMult: 0.74,
    sunDampen: 0.66,
    wetRate: 0.012,
    lightningChancePerSec: 0.02,
  },
};

export const SEASON_SPECS: Record<SeasonId, SeasonSpec> = {
  monsoon: {
    id: 'monsoon',
    label: 'Monsoon Season',
    description: 'Frequent downpours, thunderstorms, swollen rivers, and lush emerald growth.',
    baseWaterOffset: 0.18,
    foliageHueShift: 0.012,
    foliageSatShift: 0.08,
    foliageLightShift: -0.02,
    hydrationDrainMult: 0.7,
    weatherWeights: {
      clear: 1,
      partly_cloudy: 2,
      overcast: 3,
      morning_mist: 3,
      dense_fog: 2,
      light_rain: 5,
      heavy_rain: 5,
      thunderstorm: 4,
      windstorm: 2,
    },
  },
  transitional: {
    id: 'transitional',
    label: 'Transitional Season',
    description: 'Warm sunlit afternoons, morning river mists, and passing tropical showers.',
    baseWaterOffset: 0.0,
    foliageHueShift: 0,
    foliageSatShift: 0,
    foliageLightShift: 0,
    hydrationDrainMult: 1.0,
    weatherWeights: {
      clear: 4,
      partly_cloudy: 5,
      overcast: 2,
      morning_mist: 4,
      dense_fog: 2,
      light_rain: 3,
      heavy_rain: 1,
      thunderstorm: 1,
      windstorm: 2,
    },
  },
  dry: {
    id: 'dry',
    label: 'Dry Season',
    description: 'Bright skies, receding riverbanks, warm golden foliage, and dry tropical gusts.',
    baseWaterOffset: -0.14,
    foliageHueShift: -0.032,
    foliageSatShift: -0.08,
    foliageLightShift: 0.03,
    hydrationDrainMult: 1.45,
    weatherWeights: {
      clear: 7,
      partly_cloudy: 5,
      overcast: 1,
      morning_mist: 1,
      dense_fog: 0.4,
      light_rain: 0.6,
      heavy_rain: 0.2,
      thunderstorm: 0.3,
      windstorm: 3.5,
    },
  },
};

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  graphicsPreset: 'high',
  shadowsEnabled: true,
  weatherEffects: true,
  drawDistance: 260,
  audioVolume: 0.75,
  cameraSensitivity: 1.0,
  timeScale: 1,
  weatherLock: 'auto',
  sprintMode: 'toggle',
};

export function getDayPhaseForHour(hour: number): DayPhaseId {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5.5 && h < 7.0) return 'sunrise';
  if (h >= 7.0 && h < 11.5) return 'morning';
  if (h >= 11.5 && h < 16.0) return 'afternoon';
  if (h >= 16.0 && h < 18.0) return 'golden_hour';
  if (h >= 18.0 && h < 19.5) return 'sunset';
  if (h >= 19.5 && h < 21.0) return 'twilight';
  if (h >= 0.0 && h < 1.5) return 'midnight';
  return 'night';
}

export function getSeasonForDay(dayNumber: number): SeasonId {
  const cycleDay = ((Math.max(1, Math.floor(dayNumber)) - 1) % 12);
  if (cycleDay < 4) return 'monsoon';
  if (cycleDay < 8) return 'transitional';
  return 'dry';
}

export function formatWorldClock(worldHour: number): string {
  const normalized = ((worldHour % 24) + 24) % 24;
  const hrs = Math.floor(normalized);
  const mins = Math.floor((normalized - hrs) * 60);
  return `${hrs < 10 ? '0' : ''}${hrs}:${mins < 10 ? '0' : ''}${mins}`;
}

export function pickWeightedWeather(
  season: SeasonId,
  worldHour: number,
  rng: () => number = Math.random,
): WeatherId {
  const weights = { ...SEASON_SPECS[season].weatherWeights };
  const h = ((worldHour % 24) + 24) % 24;
  // Morning mist is much likelier around dawn/early morning
  if (h >= 5.0 && h <= 8.5) {
    weights.morning_mist *= 2.4;
  } else {
    weights.morning_mist *= 0.25;
  }
  const entries = Object.entries(weights) as Array<[WeatherId, number]>;
  const total = entries.reduce((sum, [, w]) => sum + Math.max(0, w), 0);
  let r = rng() * total;
  for (const [id, w] of entries) {
    r -= Math.max(0, w);
    if (r <= 0) return id;
  }
  return 'clear';
}

export function createInitialEnvironmentState(): EnvironmentState {
  // Starts on Day 1, 08:15 Morning, Transitional sunlit jungle with subtle morning clarity
  const startHour = 8.25;
  const startDay = 1;
  const startSeason: SeasonId = 'monsoon';
  const startWeather: WeatherId = 'partly_cloudy';
  const ws = WEATHER_SPECS[startWeather];
  const phase = getDayPhaseForHour(startHour);
  const sunAngle = ((startHour - 6) / 24) * Math.PI * 2;

  return {
    dayNumber: startDay,
    worldHour: startHour,
    dayPhase: phase,
    dayPhaseLabel: DAY_PHASE_LABELS[phase],
    season: startSeason,
    seasonLabel: SEASON_SPECS[startSeason].label,
    weather: startWeather,
    weatherLabel: ws.label,
    nextWeatherTimer: 65,
    rainIntensity: ws.rainIntensity,
    fogDensity: ws.fogDensity,
    cloudCover: ws.cloudCover,
    windStrength: ws.windStrength,
    visibilityMult: ws.visibilityMult,
    surfaceWetness: 0.12,
    waterLevelOffset: SEASON_SPECS[startSeason].baseWaterOffset * 0.5,
    lightningFlash: 0,
    thunderPendingDelay: 0,
    thunderJustStruck: false,
    nocturnalFactor: 0,
    fireflyFactor: 0,
    starVisibility: 0,
    sunElevation: Math.sin(sunAngle),
    sunAzimuth: Math.cos(sunAngle),
    bloodMoonActive: false,
    bloodMoonIntensity: 0,
    bloodMoonOverride: null,
    droughtActive: false,
    droughtIntensity: 0,
    droughtOverride: null,
  };
}

/**
 * Advances the continuous 24-hour clock, weather transitions, rainfall wetness,
 * flood water levels, lightning/thunder events, and nocturnal/diurnal curves.
 * Base rate at timeScale=1: 1 full 24h day every ~4 minutes (0.10 hours per real second).
 */
export function stepEnvironment(
  env: EnvironmentState,
  dt: number,
  timeScale: number,
  weatherLock: WeatherId | 'auto',
  seasonOverride: SeasonId | null = null,
  rng: () => number = Math.random,
  playerLevel = 1,
): void {
  const clampedDt = Math.max(0, Math.min(0.05, dt));
  env.thunderJustStruck = false;

  // 1. Advance 24-hour world clock
  const hoursDelta = clampedDt * 0.1 * Math.max(0.25, timeScale);
  env.worldHour += hoursDelta;
  while (env.worldHour >= 24) {
    env.worldHour -= 24;
    env.dayNumber += 1;
  }

  // 2. Update Day Phase & Tropical Season
  env.dayPhase = getDayPhaseForHour(env.worldHour);
  env.dayPhaseLabel = DAY_PHASE_LABELS[env.dayPhase];
  env.season = seasonOverride ?? getSeasonForDay(env.dayNumber);
  env.seasonLabel = SEASON_SPECS[env.season].label;

  // 3. Celestial Solar Position & Night Curves
  const sunAngle = ((env.worldHour - 6) / 24) * Math.PI * 2;
  env.sunElevation = Math.sin(sunAngle);
  env.sunAzimuth = Math.cos(sunAngle);

  // Smooth nocturnal factor (0 during full sun, 1 during deep night)
  const nightRaw = Math.max(0, Math.min(1, (-env.sunElevation + 0.08) / 0.42));
  env.nocturnalFactor = nightRaw;
  env.starVisibility = Math.max(0, Math.min(1, (-env.sunElevation - 0.04) / 0.35)) * (1 - env.cloudCover * 0.72);
  // Fireflies glow brightest at twilight, night, and midnight when not in heavy storm
  const isFireflyHours = env.worldHour >= 19.2 || env.worldHour <= 5.6;
  const targetFirefly = isFireflyHours ? (1 - env.rainIntensity * 0.75) * Math.max(0.35, env.nocturnalFactor) : 0;
  env.fireflyFactor += (targetFirefly - env.fireflyFactor) * (1 - Math.exp(-2.2 * clampedDt));

  // Crimson Eclipse / Blood Moon: occurs naturally on every 3rd night (or when manually summoned!)
  const isNightPhase = env.dayPhase === 'twilight' || env.dayPhase === 'night' || env.dayPhase === 'midnight';
  const naturalBloodMoon = env.dayNumber % 3 === 0 && isNightPhase;
  env.bloodMoonActive =
    env.bloodMoonOverride !== null ? env.bloodMoonOverride : naturalBloodMoon;
  const targetBlood = env.bloodMoonActive ? Math.max(0.72, env.nocturnalFactor) : 0;
  env.bloodMoonIntensity += (targetBlood - env.bloodMoonIntensity) * (1 - Math.exp(-1.8 * clampedDt));

  // Great Drought: naturally strikes during Dry Season (Day 2+ or Level 3+), or via manual toggle
  const naturalDrought = shouldTriggerNaturalDrought(env.season, env.dayNumber, playerLevel);
  env.droughtActive = env.droughtOverride !== null ? env.droughtOverride : naturalDrought;
  const targetDrought = env.droughtActive ? 1 : 0;
  env.droughtIntensity += (targetDrought - env.droughtIntensity) * (1 - Math.exp(-0.65 * clampedDt));

  // 4. Weather State Selection & Smooth Blending
  if (weatherLock !== 'auto') {
    if (env.weather !== weatherLock) {
      env.weather = weatherLock;
      env.weatherLabel = WEATHER_SPECS[weatherLock].label;
    }
  } else {
    env.nextWeatherTimer -= clampedDt;
    if (env.nextWeatherTimer <= 0) {
      env.weather = pickWeightedWeather(env.droughtActive ? 'dry' : env.season, env.worldHour, rng);
      env.weatherLabel = WEATHER_SPECS[env.weather].label;
      env.nextWeatherTimer = 48 + rng() * 52;
    }
    // Suppress rainstorms while the Great Drought grips the region
    if (
      env.droughtActive &&
      (env.weather === 'light_rain' ||
        env.weather === 'heavy_rain' ||
        env.weather === 'thunderstorm' ||
        env.weather === 'dense_fog')
    ) {
      env.weather = rng() < 0.72 ? 'clear' : 'windstorm';
      env.weatherLabel = WEATHER_SPECS[env.weather].label;
    }
  }

  const targetSpec = WEATHER_SPECS[env.weather];
  const blend = 1 - Math.exp(-1.15 * clampedDt);
  env.rainIntensity += (targetSpec.rainIntensity - env.rainIntensity) * blend;
  env.fogDensity += (targetSpec.fogDensity - env.fogDensity) * blend;
  env.cloudCover += (targetSpec.cloudCover - env.cloudCover) * blend;
  env.windStrength += (targetSpec.windStrength - env.windStrength) * blend;
  env.visibilityMult += (targetSpec.visibilityMult - env.visibilityMult) * blend;

  // 5. Surface Wetness & Dynamic River / Flood / Drought Water Level
  const dryBonus = env.sunElevation > 0.25 && targetSpec.wetRate < 0 ? 1.5 : 1.0;
  const droughtEvap = env.droughtIntensity > 0.05 ? -0.14 * env.droughtIntensity : 0;
  env.surfaceWetness = Math.max(
    0,
    Math.min(1, env.surfaceWetness + (targetSpec.wetRate * dryBonus + droughtEvap) * clampedDt),
  );

  // River level rises gradually from sustained rain and drops steeply during Great Drought
  const rawSeasonBase = SEASON_SPECS[env.season].baseWaterOffset;
  const effectiveSeasonBase =
    rawSeasonBase * (1 - env.droughtIntensity) +
    SEASON_SPECS.dry.baseWaterOffset * env.droughtIntensity;
  const rainFloodContribution = env.surfaceWetness * 0.26 + env.rainIntensity * 0.14;
  const droughtDrop = computeDroughtWaterOffset(env.droughtIntensity);
  const targetWaterOffset = Math.max(
    -0.66,
    Math.min(0.54, effectiveSeasonBase + rainFloodContribution + droughtDrop),
  );
  env.waterLevelOffset += (targetWaterOffset - env.waterLevelOffset) * (1 - Math.exp(-0.42 * clampedDt));

  // 6. Lightning & Delayed Thunder
  env.lightningFlash = Math.max(0, env.lightningFlash - clampedDt * 3.8);
  if (env.thunderPendingDelay > 0) {
    env.thunderPendingDelay -= clampedDt;
    if (env.thunderPendingDelay <= 0) {
      env.thunderPendingDelay = 0;
      env.thunderJustStruck = true;
    }
  } else if (targetSpec.lightningChancePerSec > 0 && env.lightningFlash <= 0.02) {
    if (rng() < targetSpec.lightningChancePerSec * clampedDt) {
      env.lightningFlash = 1.0;
      env.thunderPendingDelay = 0.28 + rng() * 0.65;
    }
  }
}

export function applyGraphicsPreset(
  current: GameSettings,
  preset: GraphicsPresetId,
): GameSettings {
  if (preset === 'low') {
    return {
      ...current,
      graphicsPreset: 'low',
      shadowsEnabled: false,
      weatherEffects: false,
      drawDistance: 175,
    };
  }
  if (preset === 'medium') {
    return {
      ...current,
      graphicsPreset: 'medium',
      shadowsEnabled: true,
      weatherEffects: true,
      drawDistance: 215,
    };
  }
  if (preset === 'ultra') {
    return {
      ...current,
      graphicsPreset: 'ultra',
      shadowsEnabled: true,
      weatherEffects: true,
      drawDistance: 300,
    };
  }
  return {
    ...current,
    graphicsPreset: 'high',
    shadowsEnabled: true,
    weatherEffects: true,
    drawDistance: 260,
  };
}
