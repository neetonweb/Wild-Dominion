import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PREDATION_SCALING_CONFIG,
  computeNormalizedSnakeSize,
  evaluatePredatorThreat,
  getPredatorSizeProfile,
} from './predation';

test('snakeSize scales smoothly from 1.0 hatchling up to 10.0 cap with species bulk', () => {
  const hatchling = computeNormalizedSnakeSize(1, 'wild', 0);
  const hatchlingMidXp = computeNormalizedSnakeSize(1, 'wild', 0.5);
  const juvenile = computeNormalizedSnakeSize(6, 'wild', 0);
  const adultAnaconda = computeNormalizedSnakeSize(14, 'anaconda', 0);
  const adultWild = computeNormalizedSnakeSize(14, 'wild', 0);
  const titanMax = computeNormalizedSnakeSize(30, 'titanoboa', 0.5);

  assert.equal(hatchling, 1.0);
  assert.ok(hatchlingMidXp > hatchling && hatchlingMidXp < 1.35);
  assert.ok(juvenile > 2.5 && juvenile < 3.5);
  assert.ok(adultAnaconda > adultWild, 'Anaconda bulk should produce larger snakeSize than wild');
  assert.equal(titanMax, PREDATION_SCALING_CONFIG.snakeSize.max);
});

test('small and mid predators scale down gradually as snake grows, lose takedowns, and become intimidated', () => {
  const vsHatchling = evaluatePredatorThreat({
    kind: 'rival_snake',
    baseAttackDamage: 20,
    snakeSize: 1.0,
  });
  const vsJuvenile = evaluatePredatorThreat({
    kind: 'rival_snake',
    baseAttackDamage: 20,
    snakeSize: 3.4,
  });
  const vsGiant = evaluatePredatorThreat({
    kind: 'rival_snake',
    baseAttackDamage: 20,
    snakeSize: 6.5,
  });
  const vsTitan = evaluatePredatorThreat({
    kind: 'rival_snake',
    baseAttackDamage: 20,
    snakeSize: 10.0,
  });

  // Hatchling faces boosted damage + full takedown capability (capped against unfair one-shots)
  assert.ok(vsHatchling.damageMultiplier > 1.35 && vsHatchling.damageMultiplier <= 1.55);
  assert.equal(vsHatchling.canExecuteTakedown, true);
  assert.ok(vsHatchling.takedownDamage > vsHatchling.scaledDamage);
  assert.equal(vsHatchling.isIntimidated, false);
  assert.equal(vsHatchling.threatLevel, 'apex_threat');

  // Even match at 3.4 vs 3.4
  assert.equal(vsJuvenile.damageMultiplier, 1.0);
  assert.equal(vsJuvenile.scaledDamage, 20);
  assert.equal(vsJuvenile.canExecuteTakedown, false);
  assert.equal(vsJuvenile.threatLevel, 'rival');

  // Giant snake outclasses Rival Viper -> heavily reduced damage, no takedowns, intimidated
  assert.ok(vsGiant.damageMultiplier < 0.35);
  assert.equal(vsGiant.canExecuteTakedown, false);
  assert.equal(vsGiant.isIntimidated, true);
  assert.equal(vsGiant.threatLevel, 'outclassed');

  // At max 10.0 size, small Rival Viper (3.4) hits 0 damage floor
  assert.equal(vsTitan.scaledDamage, 0);
  assert.equal(vsTitan.isIntimidated, true);

  // Mid predator (Highland Eagle) keeps minimal chip floor (8%) when fully outgrown
  const eagleVsTitan = evaluatePredatorThreat({
    kind: 'eagle',
    baseAttackDamage: 18,
    snakeSize: 10.0,
  });
  assert.ok(eagleVsTitan.damageMultiplier >= 0.08 && eagleVsTitan.damageMultiplier <= 0.15);
  assert.ok(eagleVsTitan.scaledDamage >= 1 && eagleVsTitan.scaledDamage <= 3);
  assert.equal(eagleVsTitan.canExecuteTakedown, false);
  assert.equal(eagleVsTitan.isIntimidated, true);
});

test('apex predators like Ancient River Caiman and Obsidian Leviathan remain threatening at full growth', () => {
  const caimanVsHatchling = evaluatePredatorThreat({
    kind: 'boss_caiman',
    baseAttackDamage: 28,
    snakeSize: 1.0,
    isBoss: true,
  });
  const caimanVsMaxSnake = evaluatePredatorThreat({
    kind: 'boss_caiman',
    baseAttackDamage: 28,
    snakeSize: 10.0,
    isBoss: true,
  });
  const leviathanVsMaxSnake = evaluatePredatorThreat({
    kind: 'boss_leviathan',
    baseAttackDamage: 36,
    snakeSize: 10.0,
    isBoss: true,
  });

  // Hatchling cap prevents unfair 100-HP instant one-shot while staying terrifying
  assert.ok(caimanVsHatchling.damageMultiplier <= 1.85);
  assert.equal(caimanVsHatchling.canExecuteTakedown, true);
  assert.ok(caimanVsHatchling.takedownDamage < 90, 'Capped so hatchlings still have escape counterplay');

  // At full 10.0 growth, Ancient River Caiman still hits hard (never intimidated, floor >= 0.62)
  assert.ok(caimanVsMaxSnake.damageMultiplier >= 0.85);
  assert.ok(caimanVsMaxSnake.scaledDamage >= 24);
  assert.equal(caimanVsMaxSnake.isIntimidated, false);
  assert.equal(caimanVsMaxSnake.threatLevel, 'dangerous');

  // Obsidian Leviathan is a full 10.0 match against a max-size serpent
  assert.equal(leviathanVsMaxSnake.predatorSize, 10.0);
  assert.equal(leviathanVsMaxSnake.damageMultiplier, 1.0);
  assert.equal(leviathanVsMaxSnake.scaledDamage, 36);
  assert.equal(leviathanVsMaxSnake.isIntimidated, false);

  // Ascended bosses gain bonus predatorSize up to 10.0
  const ascCaiman = getPredatorSizeProfile('boss_caiman', 2, 1.0, true);
  assert.ok(ascCaiman.predatorSize > 9.2 && ascCaiman.predatorSize <= 10.0);
});

test('Blood Moon frenzy and player provocation override intimidation while preserving size-scaled damage', () => {
  const calm = evaluatePredatorThreat({
    kind: 'eagle',
    baseAttackDamage: 18,
    snakeSize: 7.5,
  });
  const provoked = evaluatePredatorThreat({
    kind: 'eagle',
    baseAttackDamage: 18,
    snakeSize: 7.5,
    isProvoked: true,
  });
  const bloodMoon = evaluatePredatorThreat({
    kind: 'eagle',
    baseAttackDamage: 18,
    snakeSize: 7.5,
    bloodMoonActive: true,
  });

  assert.equal(calm.isIntimidated, true);
  assert.equal(calm.canPerformFullAttack, false);
  assert.equal(provoked.isIntimidated, false);
  assert.equal(provoked.canPerformFullAttack, true);
  assert.equal(bloodMoon.isIntimidated, false);
  assert.equal(bloodMoon.canPerformFullAttack, true);
  assert.equal(provoked.damageMultiplier, calm.damageMultiplier);
});
