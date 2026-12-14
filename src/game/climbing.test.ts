import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyClimbingSpineFromTrail,
  beginClimbFromContact,
  buildCurveClimbSurface,
  detectClimbableSurface,
  recordSpineTrailSample,
  stepClimbingMotion,
  type BoxClimbSurface,
  type ClimbPathSample,
  type ClimbableSurface,
  type CylinderClimbSurface,
  type DomeClimbSurface,
} from './climbing';
import type { SpinePoint } from './types';

function makeFlatGround(_x: number, _z: number): number {
  return 0;
}

test('detectClimbableSurface locates nearby tree trunk with outward normal and zero penetration', () => {
  const trunk: CylinderClimbSurface = {
    id: 'tree_hero_1',
    shape: 'cylinder',
    kind: 'trunk',
    label: 'Ancient Kapok Trunk',
    x: 0,
    baseY: 0,
    z: -5,
    height: 8,
    bottomRadius: 0.9,
    topRadius: 0.55,
    junctions: [],
  };

  // Snake approaching from z = -3.4 facing -Z (yaw = Math.PI)
  const contact = detectClimbableSurface(
    [trunk],
    { x: 0, y: 0.2, z: -3.4 },
    Math.PI,
    0.22,
    1.6,
  );
  assert.ok(contact, 'Should detect tree trunk directly ahead');
  assert.equal(contact.surface.id, 'tree_hero_1');
  assert.ok(contact.normal.z > 0.85, 'Normal should point outward toward approaching snake (+Z)');
  const radial = Math.hypot(contact.pos.x - trunk.x, contact.pos.z - trunk.z);
  assert.ok(radial > trunk.bottomRadius, 'Contact position must stay outside trunk radius (no clipping)');
});

test('tree trunk climbing coils helically around trunk instead of moving vertically like an elevator', () => {
  const trunk: CylinderClimbSurface = {
    id: 'trunk_1',
    shape: 'cylinder',
    kind: 'trunk',
    label: 'Jungle Trunk',
    x: 0,
    baseY: 0,
    z: 0,
    height: 9,
    bottomRadius: 0.85,
    topRadius: 0.55,
    junctions: [],
  };
  const map = new Map<string, ClimbableSurface>([[trunk.id, trunk]]);
  const contact = detectClimbableSurface([trunk], { x: 0, y: 0.2, z: 1.4 }, Math.PI, 0.2, 1.8);
  assert.ok(contact);

  const state = beginClimbFromContact(contact, Math.PI);
  const startY = state.pos.y;
  const startTheta = state.theta;

  for (let i = 0; i < 60; i++) {
    stepClimbingMotion({
      state,
      surfaceMap: map,
      forwardInput: 1,
      lateralInput: 0,
      climbSpeed: 4.5,
      isFastClimb: false,
      bodyOffset: 0.2,
      groundSampler: makeFlatGround,
      dt: 0.05,
    });
  }

  assert.ok(state.pos.y > startY + 3.0, 'Snake should gain significant height while climbing trunk');
  assert.ok(
    Math.abs(state.theta - startTheta) > 1.8,
    'Snake should helically wrap around trunk azimuth rather than going straight up like an elevator',
  );
  // Verify body remains glued outside trunk surface at current height
  const expectedR = trunk.bottomRadius + (trunk.topRadius - trunk.bottomRadius) * state.s + 0.2;
  const actualR = Math.hypot(state.pos.x - trunk.x, state.pos.z - trunk.z);
  assert.ok(Math.abs(actualR - expectedR) < 0.02, 'Snake must maintain exact bark contact radius');
});

test('trunk-to-branch junction transfers smoothly onto curved branch and supports resting & safe tip clamp', () => {
  const branch = buildCurveClimbSurface(
    'branch_1',
    'branch',
    'Curved Canopy Branch',
    [
      { x: 0.65, y: 4.5, z: 0 },
      { x: 3.2, y: 5.1, z: 0.8 },
      { x: 5.8, y: 4.8, z: 1.5 },
    ],
    0.34,
    0.16,
    6,
    false,
    false,
    [{ atS: 0, targetId: 'trunk_hero', targetT: 0.5, targetTheta: 0 }],
  );
  const trunk: CylinderClimbSurface = {
    id: 'trunk_hero',
    shape: 'cylinder',
    kind: 'trunk',
    label: 'Giant Kapok',
    x: 0,
    baseY: 0,
    z: 0,
    height: 9,
    bottomRadius: 0.85,
    topRadius: 0.55,
    junctions: [{ atS: 0.5, atTheta: 0, targetId: 'branch_1', targetT: 0.05, targetTheta: 0 }],
  };
  const map = new Map<string, ClimbableSurface>([
    [trunk.id, trunk],
    [branch.id, branch],
  ]);

  const contact = detectClimbableSurface([trunk], { x: 1.3, y: 4.4, z: 0 }, -Math.PI / 2, 0.18, 1.5);
  assert.ok(contact);
  const state = beginClimbFromContact(contact, -Math.PI / 2);
  state.transferCooldown = 0;

  // Climb across junction
  let transferred = false;
  for (let i = 0; i < 40; i++) {
    const res = stepClimbingMotion({
      state,
      surfaceMap: map,
      forwardInput: 1,
      lateralInput: 0,
      climbSpeed: 4.2,
      isFastClimb: false,
      bodyOffset: 0.18,
      groundSampler: makeFlatGround,
      dt: 0.05,
    });
    if (res.transferredTo === 'branch_1') {
      transferred = true;
      break;
    }
  }
  assert.equal(transferred, true, 'Snake should smoothly transfer from trunk onto branch at junction');
  assert.equal(state.surfaceId, 'branch_1');

  // Crawl all the way to the branch tip -> clamps cleanly without floating off
  for (let i = 0; i < 80; i++) {
    stepClimbingMotion({
      state,
      surfaceMap: map,
      forwardInput: 1,
      lateralInput: 0,
      climbSpeed: 4.2,
      isFastClimb: false,
      bodyOffset: 0.18,
      groundSampler: makeFlatGround,
      dt: 0.05,
    });
  }
  assert.ok(state.s <= 0.985 && state.s >= 0.95, 'Snake should stop safely near branch tip');

  // Stop moving -> rests perched on branch
  stepClimbingMotion({
    state,
    surfaceMap: map,
    forwardInput: 0,
    lateralInput: 0,
    climbSpeed: 4.2,
    isFastClimb: false,
    bodyOffset: 0.18,
    groundSampler: makeFlatGround,
    dt: 0.05,
  });
  assert.equal(state.isResting, true, 'Snake can stop and rest on an elevated branch');
});

test('box stone ruin wall climbing wraps over the top lip onto roof without clipping inside', () => {
  const wall: BoxClimbSurface = {
    id: 'ruin_wall_1',
    shape: 'box',
    kind: 'ruin',
    label: 'Ancient Stone Wall',
    cx: 0,
    cy: 2.0,
    cz: 0,
    hx: 3.0,
    hy: 2.0,
    hz: 0.7,
    rotY: 0,
    junctions: [],
  };
  const map = new Map<string, ClimbableSurface>([[wall.id, wall]]);
  const contact = detectClimbableSurface([wall], { x: 0, y: 0.5, z: 1.4 }, Math.PI, 0.2, 1.5);
  assert.ok(contact);
  const state = beginClimbFromContact(contact, Math.PI);

  // Climb straight up the 4m stone face (~4.1m travel) and crest onto the top roof
  for (let i = 0; i < 22; i++) {
    stepClimbingMotion({
      state,
      surfaceMap: map,
      forwardInput: 1,
      lateralInput: 0,
      climbSpeed: 3.8,
      isFastClimb: false,
      bodyOffset: 0.2,
      groundSampler: makeFlatGround,
      dt: 0.05,
    });
  }

  assert.ok(state.pos.y >= 4.0, `Snake should crest onto the top of the 4m stone wall (y=${state.pos.y.toFixed(2)})`);
  assert.ok(state.normal.y > 0.75, `Normal should smoothly wrap to upward-facing roof normal (ny=${state.normal.y.toFixed(2)})`);

  // Continue across roof and verify it wraps over the far 90-degree corner onto the -Z wall
  for (let i = 0; i < 20; i++) {
    stepClimbingMotion({
      state,
      surfaceMap: map,
      forwardInput: 1,
      lateralInput: 0,
      climbSpeed: 3.8,
      isFastClimb: false,
      bodyOffset: 0.2,
      groundSampler: makeFlatGround,
      dt: 0.05,
    });
  }
  assert.ok(state.normal.z < -0.5, `Snake should wrap cleanly around the far corner onto the -Z face (nz=${state.normal.z.toFixed(2)})`);
});

test('dome boulder climbing keeps surface contact and descending trunk dismounts safely to ground', () => {
  const rock: DomeClimbSurface = {
    id: 'boulder_1',
    shape: 'dome',
    kind: 'rock',
    label: 'Mossy Boulder',
    cx: 5,
    cy: 0.5,
    cz: 0,
    rx: 2.0,
    ry: 1.6,
    rz: 2.0,
    junctions: [],
  };
  const map = new Map<string, ClimbableSurface>([[rock.id, rock]]);
  const contact = detectClimbableSurface([rock], { x: 5, y: 0.3, z: 2.6 }, Math.PI, 0.2, 1.5);
  assert.ok(contact);
  const state = beginClimbFromContact(contact, Math.PI);

  for (let i = 0; i < 20; i++) {
    stepClimbingMotion({
      state,
      surfaceMap: map,
      forwardInput: 1,
      lateralInput: 0.2,
      climbSpeed: 3.5,
      isFastClimb: false,
      bodyOffset: 0.2,
      groundSampler: makeFlatGround,
      dt: 0.05,
    });
  }
  assert.ok(state.pos.y > 1.2, 'Snake should climb smoothly up onto boulder');

  // Climb back down until safe ground dismount
  let dismounted = false;
  for (let i = 0; i < 60; i++) {
    const res = stepClimbingMotion({
      state,
      surfaceMap: map,
      forwardInput: -1,
      lateralInput: 0,
      climbSpeed: 3.5,
      isFastClimb: false,
      bodyOffset: 0.2,
      groundSampler: makeFlatGround,
      dt: 0.05,
    });
    if (res.dismounted) {
      dismounted = true;
      break;
    }
  }
  assert.equal(dismounted, true, 'Descending to ground level must safely dismount');
});

test('3D climbing spine follows exact head path from ground up helical trunk with preserved spacing', () => {
  const trail: ClimbPathSample[] = [];
  // Approach along flat ground toward (0, 0, -1)
  for (let i = 0; i < 25; i++) {
    recordSpineTrailSample(
      trail,
      { x: 0, y: 0.15, z: 4 - i * 0.2 },
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 0, z: -1 },
    );
  }
  // Coil upward around trunk centered at (0, y, -2) radius 1
  for (let i = 1; i <= 35; i++) {
    const angle = Math.PI * 0.5 + i * 0.14;
    const x = Math.cos(angle) * 1.0;
    const z = -2 + Math.sin(angle) * 1.0;
    const y = 0.2 + i * 0.14;
    recordSpineTrailSample(
      trail,
      { x, y, z },
      { x: Math.cos(angle), y: 0, z: Math.sin(angle) },
      { x: -Math.sin(angle) * 0.7, y: 0.7, z: Math.cos(angle) * 0.7 },
    );
  }

  const segments: SpinePoint[] = Array.from({ length: 16 }, () => ({
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
  }));
  const spacing = 0.42;
  applyClimbingSpineFromTrail(segments, trail, spacing, 0, 0);

  // Head is elevated high on trunk, tail is still trailing near the ground!
  assert.ok(segments[0].y > 4.5, 'Head should be high on the trunk');
  assert.ok(segments[15].y < 0.8, 'Tail should still be trailing near the ground base');

  // Verify adjacent segment 3D distances stay tight around exact spacing
  for (let i = 1; i < segments.length; i++) {
    const d = Math.hypot(
      segments[i].x - segments[i - 1].x,
      segments[i].y - segments[i - 1].y,
      segments[i].z - segments[i - 1].z,
    );
    assert.ok(
      Math.abs(d - spacing) < 0.08,
      `Segment ${i} spacing ${d.toFixed(3)} should remain close to ${spacing}`,
    );
  }
});
