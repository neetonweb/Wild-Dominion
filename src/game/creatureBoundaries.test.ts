import test from 'node:test';
import assert from 'node:assert/strict';
import type { BoxClimbSurface } from './climbing';
import {
  CREATURE_BOUNDARIES,
  enforceCreatureMovementBoundaries,
  evaluateCreatureAttackReachability,
} from './creatureBoundaries';
import { CREATURE_SPECS } from './rules';
import { WATER_LEVEL, getRiverCenterX } from './terrain';
import type { CreatureKind } from './types';

test('every creature in CREATURE_SPECS has an explicit boundary definition', () => {
  const allKinds = Object.keys(CREATURE_SPECS) as CreatureKind[];
  assert.ok(allKinds.length >= 18);
  for (const kind of allKinds) {
    const boundary = CREATURE_BOUNDARIES[kind];
    assert.ok(boundary, `Missing boundary definition for ${kind}`);
    assert.ok(boundary.collisionRadius > 0, `Expected positive collisionRadius for ${kind}`);
    assert.ok(boundary.maxRoamRadius >= 15, `Expected sensible roam radius for ${kind}`);
    assert.ok(boundary.summary.length > 5, `Expected boundary summary for ${kind}`);
  }
});

test('Ancient River Caiman and Swamp Crocodile cannot attack a snake that climbed a tree or wall', () => {
  const wall: BoxClimbSurface = {
    id: 'test-wall',
    shape: 'box',
    kind: 'wall',
    label: 'Stone Wall',
    cx: 10,
    cy: 2.0,
    cz: 10,
    hx: 2.5,
    hy: 2.0,
    hz: 0.6,
    rotY: 0,
    junctions: [],
  };

  for (const kind of ['boss_caiman', 'crocodile'] as const) {
    // Snake climbed onto a tree trunk (even 1.2m up)
    const onTree = evaluateCreatureAttackReachability({
      creatureKind: kind,
      creatureX: 0,
      creatureY: 0,
      creatureZ: 0,
      attackRange: 4.4,
      targetX: 1.5,
      targetY: 1.3,
      targetZ: 0,
      targetIsClimbing: true,
      targetClimbSurfaceKind: 'trunk',
      targetElevationAboveGround: 1.3,
    });
    assert.equal(onTree.canReachPerch, false, `${kind} should NOT reach snake on tree trunk`);
    assert.equal(onTree.canAttackNow, false);
    assert.equal(onTree.reason, 'cannot_climb_surface');

    // Snake climbed onto a stone wall (even 0.7m up!)
    const onWall = evaluateCreatureAttackReachability({
      creatureKind: kind,
      creatureX: 10,
      creatureY: 0,
      creatureZ: 8.2,
      attackRange: 4.4,
      targetX: 10,
      targetY: 0.7,
      targetZ: 9.4,
      targetIsClimbing: true,
      targetClimbSurfaceKind: 'wall',
      targetElevationAboveGround: 0.7,
      climbables: [wall],
    });
    assert.equal(onWall.canReachPerch, false, `${kind} should NOT reach snake on stone wall`);
    assert.equal(onWall.canAttackNow, false);
    assert.equal(onWall.reason, 'cannot_climb_surface');

    // Snake on open ground right next to caiman -> CAN attack!
    const onGround = evaluateCreatureAttackReachability({
      creatureKind: kind,
      creatureX: 0,
      creatureY: 0,
      creatureZ: 0,
      attackRange: 4.4,
      targetX: 2.2,
      targetY: 0.15,
      targetZ: 0,
      targetIsClimbing: false,
      targetClimbSurfaceKind: null,
      targetElevationAboveGround: 0,
    });
    assert.equal(onGround.canReachPerch, true);
    assert.equal(onGround.canAttackNow, true);
  }
});

test('solid stone wall blocks ground predator from biting through the wall', () => {
  const wall: BoxClimbSurface = {
    id: 'ruin-wall',
    shape: 'box',
    kind: 'ruin',
    label: 'Ruin Wall',
    cx: 0,
    cy: 1.6,
    cz: 0,
    hx: 3.0,
    hy: 1.6,
    hz: 0.5,
    rotY: 0,
    junctions: [],
  };

  // Caiman is on z = -1.6, snake is on the other side of the wall at z = +1.4 (only 3m apart!)
  const blocked = evaluateCreatureAttackReachability({
    creatureKind: 'boss_caiman',
    creatureX: 0,
    creatureY: 0,
    creatureZ: -1.6,
    attackRange: 4.4,
    targetX: 0,
    targetY: 0.15,
    targetZ: 1.4,
    targetIsClimbing: false,
    targetClimbSurfaceKind: null,
    targetElevationAboveGround: 0,
    climbables: [wall],
  });
  assert.equal(blocked.canAttackNow, false);
  assert.equal(blocked.reason, 'blocked_by_wall');
});

test('aerial predators (Eagle & Golden Canyon Hawk) can still reach a snake perched on trees or walls', () => {
  for (const kind of ['eagle', 'boss_golden_roc'] as const) {
    const perched = evaluateCreatureAttackReachability({
      creatureKind: kind,
      creatureX: 4,
      creatureY: 5.8,
      creatureZ: 4,
      attackRange: 3.4,
      targetX: 5,
      targetY: 5.0,
      targetZ: 4,
      targetIsClimbing: true,
      targetClimbSurfaceKind: 'branch',
      targetElevationAboveGround: 5.0,
    });
    assert.equal(perched.canReachPerch, true, `${kind} should be able to target exposed tree branch`);
    assert.equal(perched.canAttackNow, true, `${kind} should land swoop attack when close in 3D`);
  }
});

test('Shadow Jaguar can leap onto low rock/fallen log but cannot reach high canopy branch', () => {
  const lowRock = evaluateCreatureAttackReachability({
    creatureKind: 'boss_jaguar',
    creatureX: 0,
    creatureY: 0,
    creatureZ: 0,
    attackRange: 4.0,
    targetX: 2.0,
    targetY: 1.4,
    targetZ: 0,
    targetIsClimbing: true,
    targetClimbSurfaceKind: 'rock',
    targetElevationAboveGround: 1.4,
  });
  assert.equal(lowRock.canAttackNow, true);

  const highBranch = evaluateCreatureAttackReachability({
    creatureKind: 'boss_jaguar',
    creatureX: 0,
    creatureY: 0,
    creatureZ: 0,
    attackRange: 4.0,
    targetX: 1.2,
    targetY: 4.5,
    targetZ: 0,
    targetIsClimbing: true,
    targetClimbSurfaceKind: 'branch',
    targetElevationAboveGround: 4.5,
  });
  assert.equal(highBranch.canReachPerch, false);
  assert.equal(highBranch.canAttackNow, false);
});

test('movement boundaries push creatures out of tree trunks & walls and keep aquatic/terrestrial habitats respected', () => {
  const wall: BoxClimbSurface = {
    id: 'wall-1',
    shape: 'box',
    kind: 'wall',
    label: 'Stone Wall',
    cx: 20,
    cy: 1.5,
    cz: 20,
    hx: 2.0,
    hy: 1.5,
    hz: 0.6,
    rotY: 0,
    junctions: [],
  };

  // Caiman attempting to walk straight into the wall gets pushed outside collision radius
  const afterWall = enforceCreatureMovementBoundaries({
    creatureKind: 'boss_caiman',
    prevX: 20,
    prevZ: 17.5,
    x: 20,
    z: 19.6,
    yaw: 0,
    homeX: 20,
    homeZ: 18,
    waterLevel: WATER_LEVEL,
    obstacles: [],
    climbables: [wall],
  });
  assert.equal(afterWall.hitBoundary, true);
  assert.ok(
    Math.abs(afterWall.z - wall.cz) >= wall.hz + CREATURE_BOUNDARIES.boss_caiman.collisionRadius - 0.05,
    `Expected caiman pushed outside wall, got z=${afterWall.z}`,
  );

  // Fish attempting to swim onto dry land stays strictly inside river channel
  const riverX = getRiverCenterX(0);
  const afterFish = enforceCreatureMovementBoundaries({
    creatureKind: 'fish',
    prevX: riverX,
    prevZ: 0,
    x: riverX + 18,
    z: 0,
    yaw: Math.PI / 2,
    homeX: riverX,
    homeZ: 0,
    waterLevel: WATER_LEVEL,
    obstacles: [],
    climbables: [],
  });
  assert.equal(afterFish.hitBoundary, true);
  assert.ok(Math.abs(afterFish.x - riverX) <= 5.25);

  // Dry-land rabbit attempting to enter deep river water is turned back to shore
  const afterRabbit = enforceCreatureMovementBoundaries({
    creatureKind: 'rabbit',
    prevX: 0,
    prevZ: 6,
    x: riverX,
    z: 0,
    yaw: 0,
    homeX: 0,
    homeZ: 6,
    waterLevel: WATER_LEVEL,
    obstacles: [],
    climbables: [],
  });
  assert.equal(afterRabbit.hitBoundary, true);
  assert.equal(afterRabbit.x, 0);
  assert.equal(afterRabbit.z, 6);
});
