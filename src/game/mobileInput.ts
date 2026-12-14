export interface StickVector {
  knobX: number;
  knobY: number;
  moveX: number;
  moveY: number;
}

export interface MultiTouchState {
  stickPointerId: number | null;
  sprintPointerId: number | null;
  cameraPointerId: number | null;
  cameraDragDistance: number;
}

export function createInitialMultiTouchState(): MultiTouchState {
  return {
    stickPointerId: null,
    sprintPointerId: null,
    cameraPointerId: null,
    cameraDragDistance: 0,
  };
}

/**
 * Computes clamped virtual joystick knob coordinates and normalized [-1, 1] movement axes.
 * Applies a gentle inner deadzone so resting thumbs don't cause micro-drift.
 */
export function computeJoystickVector(
  clientX: number,
  clientY: number,
  centerX: number,
  centerY: number,
  maxRadius: number,
  deadzone = 0.08,
): StickVector {
  const safeMaxR = Math.max(1, maxRadius);
  let dx = clientX - centerX;
  let dy = clientY - centerY;
  const dist = Math.hypot(dx, dy);

  if (dist > safeMaxR) {
    dx = (dx / dist) * safeMaxR;
    dy = (dy / dist) * safeMaxR;
  }

  const normDist = Math.min(1, dist / safeMaxR);
  if (normDist < deadzone) {
    return { knobX: dx, knobY: dy, moveX: 0, moveY: 0 };
  }

  const scaled = (normDist - deadzone) / Math.max(0.001, 1 - deadzone);
  const angle = Math.atan2(dy, dx);
  return {
    knobX: dx,
    knobY: dy,
    moveX: Math.cos(angle) * scaled,
    moveY: -Math.sin(angle) * scaled,
  };
}

/**
 * Pure multi-pointer arbiter ensuring joystick, sprint/dash, strike, and camera orbit
 * pointers never steal or cancel each other during simultaneous multi-touch play.
 */
export function acquireStickPointer(
  state: MultiTouchState,
  pointerId: number,
): { state: MultiTouchState; accepted: boolean } {
  if (state.stickPointerId !== null && state.stickPointerId !== pointerId) {
    return { state, accepted: false };
  }
  return {
    state: { ...state, stickPointerId: pointerId },
    accepted: true,
  };
}

export function releaseStickPointer(
  state: MultiTouchState,
  pointerId: number,
): { state: MultiTouchState; released: boolean } {
  if (state.stickPointerId !== pointerId) {
    return { state, released: false };
  }
  return {
    state: { ...state, stickPointerId: null },
    released: true,
  };
}

export function acquireSprintPointer(
  state: MultiTouchState,
  pointerId: number,
): { state: MultiTouchState; accepted: boolean } {
  if (state.sprintPointerId !== null && state.sprintPointerId !== pointerId) {
    return { state, accepted: false };
  }
  return {
    state: { ...state, sprintPointerId: pointerId },
    accepted: true,
  };
}

export function releaseSprintPointer(
  state: MultiTouchState,
  pointerId: number,
): { state: MultiTouchState; released: boolean } {
  if (state.sprintPointerId !== pointerId) {
    return { state, released: false };
  }
  return {
    state: { ...state, sprintPointerId: null },
    released: true,
  };
}

export function acquireCameraPointer(
  state: MultiTouchState,
  pointerId: number,
): { state: MultiTouchState; accepted: boolean } {
  if (
    state.cameraPointerId !== null ||
    state.stickPointerId === pointerId ||
    state.sprintPointerId === pointerId
  ) {
    return { state, accepted: false };
  }
  return {
    state: { ...state, cameraPointerId: pointerId, cameraDragDistance: 0 },
    accepted: true,
  };
}

export function stepCameraPointerDrag(
  state: MultiTouchState,
  pointerId: number,
  dx: number,
  dy: number,
): { state: MultiTouchState; accepted: boolean } {
  if (state.cameraPointerId !== pointerId) {
    return { state, accepted: false };
  }
  return {
    state: {
      ...state,
      cameraDragDistance: state.cameraDragDistance + Math.hypot(dx, dy),
    },
    accepted: true,
  };
}

export function releaseCameraPointer(
  state: MultiTouchState,
  pointerId: number,
): { state: MultiTouchState; released: boolean; wasTap: boolean } {
  if (state.cameraPointerId !== pointerId) {
    return { state, released: false, wasTap: false };
  }
  const wasTap = state.cameraDragDistance <= 10;
  return {
    state: { ...state, cameraPointerId: null },
    released: true,
    wasTap,
  };
}

export const MOBILE_CAMERA_CONFIG = {
  minDistance: 4.2,
  maxDistance: 16.5,
  /** Distance multiplier applied when the player toggles "Zoom Out" / Wide View ON */
  zoomOutDistanceMult: 1.62,
  /** Extra overhead pitch (radians) in Zoom Out mode so flanking threats are easier to spot */
  zoomOutExtraPitch: 0.14,
  /** Extra vertical FOV (degrees) in Zoom Out mode */
  zoomOutFovBonus: 7,
  /** Automatic FOV compensation on narrow portrait screens (aspect < 0.85) so edges aren't cropped */
  portraitAspectThreshold: 0.85,
  portraitMaxFovBonus: 8,
  /** Pinch-to-zoom sensitivity (camera distance units per pixel of two-finger span change) */
  pinchSensitivity: 0.026,
} as const;

export interface CameraViewProfileInput {
  aspect: number;
  baseFov: number;
  baseDistance: number;
  basePitch: number;
  zoomOut: boolean;
  isClimbing: boolean;
}

export interface CameraViewProfile {
  targetFov: number;
  targetDistance: number;
  targetPitch: number;
}

/**
 * Computes responsive camera FOV, distance, and pitch combining portrait-screen compensation
 * and the user-toggleable "Zoom Out" wide view.
 */
export function computeCameraViewProfile(input: CameraViewProfileInput): CameraViewProfile {
  const cfg = MOBILE_CAMERA_CONFIG;
  const safeAspect = Math.max(0.35, input.aspect);
  const portraitT =
    safeAspect < cfg.portraitAspectThreshold
      ? Math.min(1, (cfg.portraitAspectThreshold - safeAspect) / (cfg.portraitAspectThreshold - 0.45))
      : 0;
  const portraitFovBonus = portraitT * cfg.portraitMaxFovBonus;
  const zoomFovBonus = input.zoomOut ? cfg.zoomOutFovBonus : 0;
  const targetFov = Math.min(80, input.baseFov + portraitFovBonus + zoomFovBonus);

  const distMult = input.zoomOut ? cfg.zoomOutDistanceMult : 1.0;
  // Slightly more breathing room on narrow portrait screens even at default zoom
  const portraitDistBonus = portraitT * 1.15;
  const targetDistance = Math.min(
    cfg.maxDistance + 4.5,
    (input.baseDistance + portraitDistBonus) * distMult,
  );

  const minPitch = input.isClimbing ? -0.45 : 0.14;
  const maxPitch = input.isClimbing ? 1.24 : 0.96;
  const rawPitch = input.basePitch + (input.zoomOut ? cfg.zoomOutExtraPitch : 0);
  const targetPitch = Math.max(minPitch, Math.min(maxPitch, rawPitch));

  return { targetFov, targetDistance, targetPitch };
}

/**
 * Computes updated clamped camera distance from a two-finger pinch gesture on the canvas.
 * Pinching fingers closer together zooms OUT (increases distance); spreading fingers zooms IN.
 */
export function computePinchZoomDistance(
  currentDistance: number,
  prevSpanPx: number,
  nextSpanPx: number,
): number {
  const cfg = MOBILE_CAMERA_CONFIG;
  if (!Number.isFinite(prevSpanPx) || !Number.isFinite(nextSpanPx) || prevSpanPx <= 0) {
    return Math.max(cfg.minDistance, Math.min(cfg.maxDistance, currentDistance));
  }
  const deltaPx = prevSpanPx - nextSpanPx; // positive when pinching inward -> zoom out
  const next = currentDistance + deltaPx * cfg.pinchSensitivity;
  return Math.max(cfg.minDistance, Math.min(cfg.maxDistance, Math.round(next * 100) / 100));
}

