import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acquireCameraPointer,
  acquireSprintPointer,
  acquireStickPointer,
  computeJoystickVector,
  createInitialMultiTouchState,
  releaseCameraPointer,
  releaseSprintPointer,
  releaseStickPointer,
  stepCameraPointerDrag,
} from './mobileInput';

test('computeJoystickVector maps upward drag to forward movement (+moveY) and clamps radius', () => {
  const up = computeJoystickVector(100, 40, 100, 100, 40);
  assert.ok(up.moveY > 0.99, `expected moveY ~1, got ${up.moveY}`);
  assert.ok(Math.abs(up.moveX) < 0.01);
  assert.equal(up.knobY, -40);

  const right = computeJoystickVector(160, 100, 100, 100, 40);
  assert.ok(right.moveX > 0.99);
  assert.ok(Math.abs(right.moveY) < 0.01);
  assert.equal(right.knobX, 40);
});

test('computeJoystickVector applies deadzone for micro thumb resting offsets', () => {
  const tiny = computeJoystickVector(101, 99, 100, 100, 40);
  assert.equal(tiny.moveX, 0);
  assert.equal(tiny.moveY, 0);
});

test('multi-touch state isolates stick, sprint, strike, and camera pointers simultaneously', () => {
  let st = createInitialMultiTouchState();

  // Thumb 1 grabs movement joystick
  const stickDown = acquireStickPointer(st, 101);
  assert.equal(stickDown.accepted, true);
  st = stickDown.state;

  // Thumb 2 presses Dash simultaneously -> accepted without affecting stick
  const sprintDown = acquireSprintPointer(st, 102);
  assert.equal(sprintDown.accepted, true);
  st = sprintDown.state;
  assert.equal(st.stickPointerId, 101);
  assert.equal(st.sprintPointerId, 102);

  // Releasing a Strike pointer (103) or Dash pointer (102) MUST NOT release the joystick (101)
  const wrongStickRelease = releaseStickPointer(st, 103);
  assert.equal(wrongStickRelease.released, false);
  assert.equal(wrongStickRelease.state.stickPointerId, 101);

  const sprintUp = releaseSprintPointer(st, 102);
  assert.equal(sprintUp.released, true);
  st = sprintUp.state;
  assert.equal(st.stickPointerId, 101);
  assert.equal(st.sprintPointerId, null);

  // Finger 3 drags camera while Thumb 1 stays on joystick
  const camDown = acquireCameraPointer(st, 104);
  assert.equal(camDown.accepted, true);
  st = camDown.state;

  // Joystick pointer move (101) must be ignored by camera drag
  const ignoredMove = stepCameraPointerDrag(st, 101, 50, 20);
  assert.equal(ignoredMove.accepted, false);
  assert.equal(ignoredMove.state.cameraDragDistance, 0);

  // Actual camera pointer move (104) accumulates drag distance
  const camMove = stepCameraPointerDrag(st, 104, 24, 6);
  assert.equal(camMove.accepted, true);
  st = camMove.state;
  assert.ok(st.cameraDragDistance > 20);

  // Releasing camera pointer reports wasTap=false so drag does not misfire Strike
  const camUp = releaseCameraPointer(st, 104);
  assert.equal(camUp.released, true);
  assert.equal(camUp.wasTap, false);
  st = camUp.state;
  assert.equal(st.stickPointerId, 101);
});

test('computeCameraViewProfile expands distance, pitch, and FOV when Zoom Out or portrait aspect is active', async () => {
  const { computeCameraViewProfile, computePinchZoomDistance, MOBILE_CAMERA_CONFIG } = await import('./mobileInput');

  const desktopNormal = computeCameraViewProfile({
    aspect: 16 / 9,
    baseFov: 56,
    baseDistance: 5.8,
    basePitch: 0.34,
    zoomOut: false,
    isClimbing: false,
  });
  const portraitNormal = computeCameraViewProfile({
    aspect: 390 / 844,
    baseFov: 56,
    baseDistance: 5.8,
    basePitch: 0.34,
    zoomOut: false,
    isClimbing: false,
  });
  const portraitZoomedOut = computeCameraViewProfile({
    aspect: 390 / 844,
    baseFov: 56,
    baseDistance: 5.8,
    basePitch: 0.34,
    zoomOut: true,
    isClimbing: false,
  });

  // Desktop normal stays exact
  assert.equal(desktopNormal.targetFov, 56);
  assert.equal(desktopNormal.targetDistance, 5.8);

  // Portrait gets automatic horizontal breathing room even before toggling Zoom Out
  assert.ok(portraitNormal.targetFov > desktopNormal.targetFov);
  assert.ok(portraitNormal.targetDistance > desktopNormal.targetDistance);

  // Toggling Zoom Out pulls camera meaningfully farther back, higher, and wider
  assert.ok(portraitZoomedOut.targetDistance > portraitNormal.targetDistance * 1.5);
  assert.ok(portraitZoomedOut.targetFov > portraitNormal.targetFov);
  assert.ok(portraitZoomedOut.targetPitch > portraitNormal.targetPitch);

  // Pinching fingers inward increases camera distance (zooms out); spreading zooms in & clamps cleanly
  const pinchedOut = computePinchZoomDistance(6.0, 200, 120);
  const spreadIn = computePinchZoomDistance(8.0, 120, 240);
  const clampedMin = computePinchZoomDistance(4.5, 100, 900);
  const clampedMax = computePinchZoomDistance(15.5, 900, 100);
  assert.ok(pinchedOut > 6.0);
  assert.ok(spreadIn < 8.0);
  assert.equal(clampedMin, MOBILE_CAMERA_CONFIG.minDistance);
  assert.equal(clampedMax, MOBILE_CAMERA_CONFIG.maxDistance);
});

