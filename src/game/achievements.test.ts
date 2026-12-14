import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACHIEVEMENT_BONUS_CAPS,
  ACHIEVEMENT_DEFINITIONS,
  computeAggregateAchievementBonuses,
  createInitialAchievementProgress,
  evaluateAchievements,
  formatActiveBonusSummary,
  getAchievementProgressSnapshot,
  getEquippedTitleLabel,
  mergeAchievementProgress,
  parseAchievementProgress,
} from './achievements';

test('achievements unlock cleanly when milestone thresholds are met and auto-equip first title', () => {
  const state = createInitialAchievementProgress();
  state.stats.preyHunted = 1;
  const eval1 = evaluateAchievements(state);

  assert.equal(eval1.newlyUnlocked.length, 1);
  assert.equal(eval1.newlyUnlocked[0].id, 'first_prey');
  assert.equal(eval1.next.equippedTitleId, 'first_prey');
  assert.equal(
    getEquippedTitleLabel(eval1.next.equippedTitleId, eval1.next.unlockedIds),
    'Moss Stalker',
  );

  // Re-evaluating with same stats should not duplicate unlocks
  const eval2 = evaluateAchievements(eval1.next);
  assert.equal(eval2.newlyUnlocked.length, 0);

  // Reaching 15 prey unlocks seasoned_hunter without overwriting user's existing equipped title
  eval2.next.stats.preyHunted = 15;
  const eval3 = evaluateAchievements(eval2.next);
  assert.equal(eval3.newlyUnlocked.length, 1);
  assert.equal(eval3.newlyUnlocked[0].id, 'seasoned_hunter');
  assert.equal(eval3.next.equippedTitleId, 'first_prey');
});

test('cumulative passive bonuses stack cleanly across unlocked achievements and respect safety caps', () => {
  const someBonuses = computeAggregateAchievementBonuses(['first_prey', 'sanctuary_pilgrim', 'drought_endurer']);
  assert.equal(someBonuses.strikeDamagePct, 0.04);
  assert.equal(someBonuses.maxHealthFlat, 10);
  assert.equal(someBonuses.hydrationDrainReductionPct, 0.1);

  const summary = formatActiveBonusSummary(someBonuses);
  assert.ok(summary.includes('+10 Max Health'));
  assert.ok(summary.includes('+4% Strike'));
  assert.ok(summary.includes('-10% Hydration Drain'));

  const allIds = ACHIEVEMENT_DEFINITIONS.map((d) => d.id);
  const allBonuses = computeAggregateAchievementBonuses(allIds);
  assert.ok(allBonuses.maxHealthFlat <= ACHIEVEMENT_BONUS_CAPS.maxHealthFlat);
  assert.ok(allBonuses.strikeDamagePct <= ACHIEVEMENT_BONUS_CAPS.strikeDamagePct);
  assert.ok(allBonuses.moveSpeedPct <= ACHIEVEMENT_BONUS_CAPS.moveSpeedPct);
  assert.ok(allBonuses.staminaRegenPct <= ACHIEVEMENT_BONUS_CAPS.staminaRegenPct);
  assert.ok(allBonuses.xpGainPct <= ACHIEVEMENT_BONUS_CAPS.xpGainPct);
  assert.ok(allBonuses.hungerDrainReductionPct <= ACHIEVEMENT_BONUS_CAPS.hungerDrainReductionPct);
  assert.ok(allBonuses.hydrationDrainReductionPct <= ACHIEVEMENT_BONUS_CAPS.hydrationDrainReductionPct);
  assert.ok(allBonuses.stealthBonusPct <= ACHIEVEMENT_BONUS_CAPS.stealthBonusPct);
  assert.ok(allBonuses.maxHealthFlat >= 30);
  assert.ok(allBonuses.strikeDamagePct >= 0.2);
});

test('achievement progress parsing, snapshots, and local-cloud merges preserve best progress safely', () => {
  const local = createInitialAchievementProgress();
  local.stats.preyHunted = 10;
  local.stats.discoveredBiomes = ['jungle', 'riverlands', 'swamp', 'desert'];
  const evalLocal = evaluateAchievements(local).next;

  const cloud = createInitialAchievementProgress();
  cloud.stats.preyHunted = 18;
  cloud.stats.bestLevel = 6;
  cloud.stats.discoveredBiomes = ['jungle', 'mountains'];
  cloud.unlockedIds = ['rapid_growth'];
  cloud.equippedTitleId = 'rapid_growth';

  const merged = mergeAchievementProgress(evalLocal, cloud);
  assert.equal(merged.stats.preyHunted, 18);
  assert.equal(merged.stats.bestLevel, 6);
  assert.equal(merged.stats.discoveredBiomes.length, 5);
  assert.ok(merged.unlockedIds.includes('first_prey'));
  assert.ok(merged.unlockedIds.includes('seasoned_hunter'));
  assert.ok(merged.unlockedIds.includes('biome_wanderer'));
  assert.ok(merged.unlockedIds.includes('rapid_growth'));
  assert.equal(merged.equippedTitleId, 'rapid_growth');

  const roundTripped = parseAchievementProgress(JSON.stringify(merged));
  assert.equal(roundTripped.unlockedIds.length, merged.unlockedIds.length);
  assert.equal(roundTripped.equippedTitleId, 'rapid_growth');

  const snapshot = getAchievementProgressSnapshot(roundTripped);
  assert.equal(snapshot.length, ACHIEVEMENT_DEFINITIONS.length);
  const wanderer = snapshot.find((s) => s.definition.id === 'biome_wanderer');
  assert.ok(wanderer && wanderer.unlocked && wanderer.ratio === 1);
});
