import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applySprintTogglePress,
  computePlayerMovementAxes,
  createInitialSprintToggleState,
  resolveMovementAction,
  stepSprintToggleState,
} from './input';

test('Toggle Sprint allows full 2-key left steering with W+A and Up+Left with zero 3-key ghosting', () => {
  // Tap Shift/Space once -> Sprint toggles ON
  const initial = createInitialSprintToggleState();
  const armed = applySprintTogglePress(initial, true, false);
  assert.equal(armed.blocked, false);
  assert.equal(armed.next.active, true);

  // Grace window allows tapping Shift before pressing W+A (0.5s pause does not cancel)
  const stillArmed = stepSprintToggleState(armed.next, {
    canSprint: true,
    stealthActive: false,
    forwardInput: 0,
    turnInput: 0,
    dt: 0.5,
  });
  assert.equal(stillArmed.active, true, 'Armed Toggle Sprint stays ready while player reaches for W+A');

  // 1. Only 2 keys held: W + A (never ghosts on any keyboard!)
  const waLeft = computePlayerMovementAxes({
    heldCodes: new Set(['KeyW', 'KeyA']),
    virtualMoveX: 0,
    virtualMoveY: 0,
    virtualSprint: false,
    sprintMode: 'toggle',
    sprintToggled: stillArmed.active,
    stealthToggled: false,
    canSprint: true,
  });
  assert.equal(waLeft.wantsSprint, true);
  assert.equal(waLeft.turnInput, 1, 'KeyA must steer left (+1) during Toggle Sprint');
  assert.equal(waLeft.effectiveForwardDrive, 1);

  // 2. Only 2 keys held: ArrowUp + ArrowLeft
  const arrowLeft = computePlayerMovementAxes({
    heldCodes: new Set(['ArrowUp', 'ArrowLeft']),
    virtualMoveX: 0,
    virtualMoveY: 0,
    virtualSprint: false,
    sprintMode: 'toggle',
    sprintToggled: stillArmed.active,
    stealthToggled: false,
    canSprint: true,
  });
  assert.equal(arrowLeft.wantsSprint, true);
  assert.equal(arrowLeft.turnInput, 1, 'ArrowLeft must steer left (+1) during Toggle Sprint');

  // 3. Even pressing ONLY A or ArrowLeft while Toggle Sprint is active curves smoothly forward-left
  const leftOnly = computePlayerMovementAxes({
    heldCodes: new Set(['ArrowLeft']),
    virtualMoveX: 0,
    virtualMoveY: 0,
    virtualSprint: false,
    sprintMode: 'toggle',
    sprintToggled: stillArmed.active,
    stealthToggled: false,
    canSprint: true,
  });
  assert.equal(leftOnly.wantsSprint, true);
  assert.equal(leftOnly.turnInput, 1);
  assert.ok(leftOnly.effectiveForwardDrive >= 0.8);

  // 4. Tapping Shift/Space again toggles Sprint cleanly OFF
  const toggledOff = applySprintTogglePress(stillArmed, true, false);
  assert.equal(toggledOff.next.active, false);
});

test('Toggle Sprint auto-disengages cleanly on stop, reverse, stealth, or stamina lockout', () => {
  let state = applySprintTogglePress(createInitialSprintToggleState(), true, false).next;

  // Move forward so hasMoved becomes true
  state = stepSprintToggleState(state, {
    canSprint: true,
    stealthActive: false,
    forwardInput: 1,
    turnInput: 0,
    dt: 0.2,
  });
  assert.equal(state.active, true);
  assert.equal(state.hasMoved, true);

  // Stopping briefly (0.3s) preserves sprint during quick direction taps
  state = stepSprintToggleState(state, {
    canSprint: true,
    stealthActive: false,
    forwardInput: 0,
    turnInput: 0,
    dt: 0.3,
  });
  assert.equal(state.active, true);

  // Remaining stationary past 0.65s auto-disengages cleanly
  state = stepSprintToggleState(state, {
    canSprint: true,
    stealthActive: false,
    forwardInput: 0,
    turnInput: 0,
    dt: 0.4,
  });
  assert.equal(state.active, false);

  // Stealth or stamina lockout immediately disengages
  const armedAgain = applySprintTogglePress(createInitialSprintToggleState(), true, false).next;
  assert.equal(
    stepSprintToggleState(armedAgain, {
      canSprint: false,
      stealthActive: false,
      forwardInput: 1,
      turnInput: 0,
      dt: 0.016,
    }).active,
    false,
  );
  assert.equal(
    stepSprintToggleState(armedAgain, {
      canSprint: true,
      stealthActive: true,
      forwardInput: 1,
      turnInput: 0,
      dt: 0.016,
    }).active,
    false,
  );
});

test('Hold Sprint mode supports Shift/Space held with KeyA and ArrowLeft and resolves shifted keys', () => {
  const shiftWA = computePlayerMovementAxes({
    heldCodes: new Set(['ShiftLeft', 'KeyW', 'KeyA']),
    virtualMoveX: 0,
    virtualMoveY: 0,
    virtualSprint: false,
    sprintMode: 'hold',
    sprintToggled: false,
    stealthToggled: false,
    canSprint: true,
  });
  assert.equal(shiftWA.wantsSprint, true);
  assert.equal(shiftWA.turnInput, 1);

  const shiftArrowLeft = computePlayerMovementAxes({
    heldCodes: new Set(['ShiftRight', 'ArrowUp', 'ArrowLeft']),
    virtualMoveX: 0,
    virtualMoveY: 0,
    virtualSprint: false,
    sprintMode: 'hold',
    sprintToggled: false,
    stealthToggled: false,
    canSprint: true,
  });
  assert.equal(shiftArrowLeft.wantsSprint, true);
  assert.equal(shiftArrowLeft.turnInput, 1);

  const released = computePlayerMovementAxes({
    heldCodes: new Set(['KeyW', 'KeyA']),
    virtualMoveX: 0,
    virtualMoveY: 0,
    virtualSprint: false,
    sprintMode: 'hold',
    sprintToggled: false,
    stealthToggled: false,
    canSprint: true,
  });
  assert.equal(released.wantsSprint, false);
  assert.equal(released.turnInput, 1);

  assert.equal(resolveMovementAction('KeyA', 'A'), 'left');
  assert.equal(resolveMovementAction('ArrowLeft', 'ArrowLeft'), 'left');
  assert.equal(resolveMovementAction('', 'A'), 'left');
  assert.equal(resolveMovementAction('ShiftLeft', 'Shift'), 'sprint');
  assert.equal(resolveMovementAction('Space', ' '), 'sprint');
});
