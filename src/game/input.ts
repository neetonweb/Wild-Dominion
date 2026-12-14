export type MovementKeyAction =
  | 'forward'
  | 'backward'
  | 'left'
  | 'right'
  | 'sprint'
  | 'stealth';

export type SprintMode = 'toggle' | 'hold';

/**
 * Resolves a DOM KeyboardEvent's `code` + `key` into a canonical movement/stance action.
 * Supports both physical `e.code` (WASD + Arrows + Shift/Space/Ctrl) and normalized lowercase `e.key`
 * fallbacks so modifier shifts ('A' vs 'a') or alternate layouts never drop Left/A steering.
 */
export function resolveMovementAction(code: string, key = ''): MovementKeyAction | null {
  switch (code) {
    case 'KeyW':
    case 'ArrowUp':
      return 'forward';
    case 'KeyS':
    case 'ArrowDown':
      return 'backward';
    case 'KeyA':
    case 'ArrowLeft':
      return 'left';
    case 'KeyD':
    case 'ArrowRight':
      return 'right';
    case 'ShiftLeft':
    case 'ShiftRight':
    case 'Space':
      return 'sprint';
    case 'ControlLeft':
    case 'ControlRight':
      return 'stealth';
    default:
      break;
  }

  const lower = key.toLowerCase();
  if (lower === 'arrowup' || lower === 'w') return 'forward';
  if (lower === 'arrowdown' || lower === 's') return 'backward';
  if (lower === 'arrowleft' || lower === 'a') return 'left';
  if (lower === 'arrowright' || lower === 'd') return 'right';
  if (lower === 'shift' || lower === ' ') return 'sprint';
  if (lower === 'control') return 'stealth';
  return null;
}

export interface SprintToggleState {
  active: boolean;
  /** True once player has actually moved while this toggle engagement is active */
  hasMoved: boolean;
  /** Seconds spent stationary since movement stopped (or since armed while standing still) */
  idleTimer: number;
}

export function createInitialSprintToggleState(): SprintToggleState {
  return { active: false, hasMoved: false, idleTimer: 0 };
}

/**
 * Toggles Sprint ON/OFF when Shift or Space is pressed in Toggle Sprint mode.
 * Returns the next state and whether the press was rejected due to stamina lockout.
 */
export function applySprintTogglePress(
  state: SprintToggleState,
  canSprint: boolean,
  stealthActive: boolean,
): { next: SprintToggleState; blocked: boolean } {
  if (state.active) {
    return {
      next: { active: false, hasMoved: false, idleTimer: 0 },
      blocked: false,
    };
  }
  if (!canSprint) {
    return { next: state, blocked: true };
  }
  if (stealthActive) {
    return { next: state, blocked: false };
  }
  return {
    next: { active: true, hasMoved: false, idleTimer: 0 },
    blocked: false,
  };
}

/**
 * Updates Toggle Sprint auto-disengage timing each frame:
 * - Disengages immediately if stamina locks, stealth activates, or player reverses (S / Down).
 * - If player armed Sprint while stationary, gives a generous 3.5s grace window to start moving
 *   (so tapping Shift/Space before pressing W + A works seamlessly).
 * - Once the player has been sprinting and comes to a full stop, auto-disengages after 0.65s
 *   so the next movement starts naturally without feeling stuck.
 */
export function stepSprintToggleState(
  state: SprintToggleState,
  params: {
    canSprint: boolean;
    stealthActive: boolean;
    forwardInput: number;
    turnInput: number;
    dt: number;
  },
): SprintToggleState {
  if (!state.active) return state;

  const { canSprint, stealthActive, forwardInput, turnInput, dt } = params;
  if (!canSprint || stealthActive || forwardInput < -0.05) {
    return { active: false, hasMoved: false, idleTimer: 0 };
  }

  const isSteeringOrForward = forwardInput > 0.05 || Math.abs(turnInput) > 0.05;
  if (isSteeringOrForward) {
    return { active: true, hasMoved: true, idleTimer: 0 };
  }

  const nextIdle = state.idleTimer + Math.max(0, dt);
  const timeout = state.hasMoved ? 0.65 : 3.5;
  if (nextIdle >= timeout) {
    return { active: false, hasMoved: false, idleTimer: 0 };
  }
  return { active: true, hasMoved: state.hasMoved, idleTimer: nextIdle };
}

export interface MovementVectorInput {
  heldCodes: ReadonlySet<string>;
  virtualMoveX: number;
  virtualMoveY: number;
  virtualSprint: boolean;
  sprintMode: SprintMode;
  sprintToggled: boolean;
  stealthToggled: boolean;
  canSprint: boolean;
}

export interface MovementVectorResult {
  /** Raw forward/backward input (-1 .. 1) */
  forwardInput: number;
  /** Effective forward drive when sprinting + steering left/right so snake curves smoothly instead of stalling */
  effectiveForwardDrive: number;
  /** Turn input: +1 = left (A / ArrowLeft), -1 = right (D / ArrowRight) */
  turnInput: number;
  sprintKeyHeld: boolean;
  stealthActive: boolean;
  wantsSprint: boolean;
}

/**
 * Computes consistent forward/turn/sprint/stealth axes from held keys + virtual touch controls.
 *
 * Ghosting-proof design:
 * - Default `sprintMode: 'toggle'` lets the player tap Shift or Space once (or double-tap W/Up)
 *   to arm Sprint, then steer freely with ONLY 2 keys (`W + A` or `ArrowUp + ArrowLeft`) —
 *   100% immune to 2KRO / 3KRO hardware keyboard matrix ghosting on every laptop & membrane keyboard.
 * - Optional `sprintMode: 'hold'` supports traditional hold-Shift / hold-Space sprinting for
 *   NKRO gaming keyboards.
 * - Steering Left/Right while sprinting without Forward still drives a smooth forward-curving
 *   sprint arc rather than stalling in place.
 */
export function computePlayerMovementAxes(input: MovementVectorInput): MovementVectorResult {
  const {
    heldCodes,
    virtualMoveX,
    virtualMoveY,
    virtualSprint,
    sprintMode,
    sprintToggled,
    stealthToggled,
    canSprint,
  } = input;

  let hasForward = false;
  let hasBackward = false;
  let hasLeft = false;
  let hasRight = false;
  let sprintKeyHeld = false;
  let stealthKeyHeld = false;

  for (const code of heldCodes) {
    const action = resolveMovementAction(code);
    if (action === 'forward') hasForward = true;
    else if (action === 'backward') hasBackward = true;
    else if (action === 'left') hasLeft = true;
    else if (action === 'right') hasRight = true;
    else if (action === 'sprint') sprintKeyHeld = true;
    else if (action === 'stealth') stealthKeyHeld = true;
  }

  const forwardInput = (hasForward ? 1 : 0) - (hasBackward ? 1 : 0) + virtualMoveY;
  const turnInput = (hasLeft ? 1 : 0) - (hasRight ? 1 : 0) - virtualMoveX;

  const stealthActive = stealthKeyHeld || stealthToggled;
  const sprintIntent =
    sprintMode === 'toggle'
      ? sprintToggled || virtualSprint
      : sprintKeyHeld || virtualSprint || sprintToggled;

  const steeringWhileSprintIntent =
    sprintIntent && canSprint && !stealthActive && !hasBackward && Math.abs(turnInput) > 0.05;

  const effectiveForwardDrive =
    forwardInput > 0.05
      ? forwardInput
      : steeringWhileSprintIntent
        ? 0.85
        : forwardInput;

  const wantsSprint =
    sprintIntent && canSprint && !stealthActive && effectiveForwardDrive > 0.1;

  return {
    forwardInput,
    effectiveForwardDrive,
    turnInput,
    sprintKeyHeld,
    stealthActive,
    wantsSprint,
  };
}
