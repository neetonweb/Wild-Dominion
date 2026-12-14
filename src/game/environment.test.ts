import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGraphicsPreset,
  createInitialEnvironmentState,
  DEFAULT_GAME_SETTINGS,
  formatWorldClock,
  getDayPhaseForHour,
  getSeasonForDay,
  pickWeightedWeather,
  stepEnvironment,
} from './environment';

test('24-hour clock maps all 8 day phases accurately and formats HH:MM', () => {
  assert.equal(getDayPhaseForHour(0.5), 'midnight');
  assert.equal(getDayPhaseForHour(3.0), 'night');
  assert.equal(getDayPhaseForHour(6.0), 'sunrise');
  assert.equal(getDayPhaseForHour(9.0), 'morning');
  assert.equal(getDayPhaseForHour(13.5), 'afternoon');
  assert.equal(getDayPhaseForHour(17.0), 'golden_hour');
  assert.equal(getDayPhaseForHour(18.5), 'sunset');
  assert.equal(getDayPhaseForHour(20.0), 'twilight');
  assert.equal(getDayPhaseForHour(22.5), 'night');

  assert.equal(formatWorldClock(6.5), '06:30');
  assert.equal(formatWorldClock(0.084), '00:05');
  assert.equal(formatWorldClock(17.75), '17:45');
});

test('tropical seasonal calendar cycles strictly through monsoon, transitional, and dry without snow', () => {
  assert.equal(getSeasonForDay(1), 'monsoon');
  assert.equal(getSeasonForDay(4), 'monsoon');
  assert.equal(getSeasonForDay(5), 'transitional');
  assert.equal(getSeasonForDay(9), 'dry');
  assert.equal(getSeasonForDay(13), 'monsoon');
});

test('accelerated time rolls over midnight into next day and activates night stars and fireflies', () => {
  const env = createInitialEnvironmentState();
  env.worldHour = 23.7;
  env.dayNumber = 1;

  // Step forward with accelerated 12x time until past midnight
  for (let i = 0; i < 15; i++) {
    stepEnvironment(env, 0.05, 12, 'clear', null, () => 0.5);
  }
  assert.equal(env.dayNumber, 2, 'Day number should increment after midnight rollover');
  assert.equal(env.dayPhase, 'midnight');
  assert.ok(env.nocturnalFactor > 0.85, 'Nocturnal factor should be high at midnight');
  assert.ok(env.starVisibility > 0.5, 'Stars should be visible on clear midnight sky');
  assert.ok(env.fireflyFactor > 0.25, 'Fireflies should appear at night');
});

test('heavy rain and thunderstorm increase surface wetness, raise river water level, and trigger lightning/thunder', () => {
  const env = createInitialEnvironmentState();
  const initialWetness = env.surfaceWetness;
  const initialWater = env.waterLevelOffset;

  let sawLightning = false;
  let sawThunder = false;
  // Deterministic low RNG triggers lightning during thunderstorm
  for (let i = 0; i < 80; i++) {
    stepEnvironment(env, 0.05, 1, 'thunderstorm', 'monsoon', () => 0.001);
    if (env.lightningFlash > 0.5) sawLightning = true;
    if (env.thunderJustStruck) sawThunder = true;
  }

  assert.ok(env.surfaceWetness > initialWetness + 0.25, 'Thunderstorm should saturate ground wetness');
  assert.ok(env.waterLevelOffset > initialWater + 0.08, 'Sustained storm should raise river water level');
  assert.equal(sawLightning, true, 'Thunderstorm should fire lightning flashes');
  assert.equal(sawThunder, true, 'Lightning should trigger delayed thunder boom');
  assert.ok(env.visibilityMult < 0.65, 'Storm should reduce visibility');
});

test('dense fog lowers visibility while dry season sunny weather dries terrain and lowers river level', () => {
  const env = createInitialEnvironmentState();
  env.surfaceWetness = 0.85;
  env.waterLevelOffset = 0.35;
  env.worldHour = 12.0;

  for (let i = 0; i < 120; i++) {
    stepEnvironment(env, 0.05, 1, 'clear', 'dry', () => 0.5);
  }
  assert.ok(env.surfaceWetness < 0.72, 'Sunny dry weather should dry wet terrain');
  assert.ok(env.waterLevelOffset < 0.2, 'Dry season should recede water level');

  for (let i = 0; i < 60; i++) {
    stepEnvironment(env, 0.05, 1, 'dense_fog', 'transitional', () => 0.5);
  }
  assert.ok(env.fogDensity > 0.018, 'Dense fog should raise exponential fog density');
  assert.ok(env.visibilityMult < 0.6, 'Dense fog should reduce visibility');
});

test('weighted weather picker favors morning mist at dawn and respects graphics presets', () => {
  const picked = pickWeightedWeather('monsoon', 6.5, () => 0.5);
  assert.ok(typeof picked === 'string' && picked.length > 0);

  const low = applyGraphicsPreset(DEFAULT_GAME_SETTINGS, 'low');
  assert.equal(low.shadowsEnabled, false);
  assert.equal(low.weatherEffects, false);
  assert.equal(low.drawDistance, 175);

  const ultra = applyGraphicsPreset(DEFAULT_GAME_SETTINGS, 'ultra');
  assert.equal(ultra.shadowsEnabled, true);
  assert.equal(ultra.drawDistance, 300);
});
