import React, { useEffect, useRef, useState } from 'react';
import { computeJoystickVector } from '../game/mobileInput';

interface MobileControlsProps {
  isStealth: boolean;
  isClimbing: boolean;
  canClimb: boolean;
  hasInteract: boolean;
  scentActive: boolean;
  canSprint: boolean;
  canStrike: boolean;
  isOverfed: boolean;
  onMove: (dx: number, dy: number) => void;
  onStrike: () => void;
  onSprintChange: (active: boolean) => void;
  onToggleStealth: () => void;
  onTriggerScent: () => void;
  onInteract: () => void;
  onClimbAction: () => void;
  onRegurgitate: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  isStealth,
  isClimbing,
  canClimb,
  hasInteract,
  scentActive,
  canSprint,
  canStrike,
  isOverfed,
  onMove,
  onStrike,
  onSprintChange,
  onToggleStealth,
  onTriggerScent,
  onInteract,
  onClimbAction,
  onRegurgitate,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const sprintPointerId = useRef<number | null>(null);
  const strikePulseTimer = useRef<number | null>(null);

  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [stickEngaged, setStickEngaged] = useState(false);
  const [sprintHeld, setSprintHeld] = useState(false);
  const [strikePressed, setStrikePressed] = useState(false);

  // Release held virtual controls safely on unmount
  useEffect(() => {
    return () => {
      if (strikePulseTimer.current !== null) {
        window.clearTimeout(strikePulseTimer.current);
      }
      onMove(0, 0);
      onSprintChange(false);
    };
  }, []);

  const updateStick = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const vec = computeJoystickVector(clientX, clientY, cx, cy, maxR);
    setKnob({ x: vec.knobX, y: vec.knobY });
    onMove(vec.moveX, vec.moveY);
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (stickPointerId.current !== null && stickPointerId.current !== e.pointerId) {
      return;
    }
    stickPointerId.current = e.pointerId;
    setStickEngaged(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic PointerEvents in tests may not register an active browser pointer
    }
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    stickPointerId.current = null;
    setStickEngaged(false);
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const handleSprintDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (sprintPointerId.current !== null && sprintPointerId.current !== e.pointerId) {
      return;
    }
    sprintPointerId.current = e.pointerId;
    setSprintHeld(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer registration
    }
    onSprintChange(true);
  };

  const handleSprintEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (sprintPointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    sprintPointerId.current = null;
    setSprintHeld(false);
    onSprintChange(false);
  };

  const fireStrike = () => {
    setStrikePressed(true);
    if (strikePulseTimer.current !== null) {
      window.clearTimeout(strikePulseTimer.current);
    }
    strikePulseTimer.current = window.setTimeout(() => {
      setStrikePressed(false);
      strikePulseTimer.current = null;
    }, 150);
    onStrike();
  };

  const handleInstantAction = (action: () => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      action();
    },
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
      // Keyboard accessibility fallback only (pointer presses already fired on pointerdown)
      if (e.detail === 0) {
        action();
      }
    },
  });

  return (
    <div
      data-testid="mobile-controls"
      className="fixed inset-x-0 bottom-0 z-20 md:hidden pointer-events-none flex items-end justify-between px-3 pb-3.5 select-none touch-none"
    >
      {/* Left Thumb Virtual Movement Joystick (independent pointerId, ghost-light at rest) */}
      <div
        ref={padRef}
        data-testid="mobile-joystick"
        data-active={stickEngaged ? 'true' : 'false'}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickEnd}
        onPointerCancel={handleStickEnd}
        onLostPointerCapture={handleStickEnd}
        className={`pointer-events-auto relative w-[86px] h-[86px] rounded-full border flex items-center justify-center touch-none select-none transition-all ${
          stickEngaged
            ? 'opacity-100 border-[#e8cc7c]/80 shadow-[0_0_16px_rgba(201,163,80,0.28)]'
            : 'opacity-65 border-[#b69a60]/35'
        }`}
        style={{ backgroundColor: stickEngaged ? 'rgba(14, 26, 18, 0.65)' : 'rgba(11, 20, 14, 0.38)' }}
        aria-label="Movement joystick"
      >
        {/* Subtle inner cardinal guide ticks */}
        <span className="pointer-events-none absolute top-1.5 w-1 h-1 rounded-full bg-[#d6ba78]/45" />
        <span className="pointer-events-none absolute bottom-1.5 w-1 h-1 rounded-full bg-[#d6ba78]/35" />
        <span className="pointer-events-none absolute left-1.5 w-1 h-1 rounded-full bg-[#d6ba78]/35" />
        <span className="pointer-events-none absolute right-1.5 w-1 h-1 rounded-full bg-[#d6ba78]/35" />

        <div
          className="pointer-events-none w-8 h-8 rounded-full bg-[#c9a350]/85 border border-[#f5e7be]/75 shadow-md"
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Right Thumb Ergonomic Action Arc (fires immediately on pointerdown for multi-touch move + strike) */}
      <div className="pointer-events-auto flex flex-col items-end gap-1.5 touch-none select-none">
        {/* Compact Upper Utility Row: Scent + Contextual Hide/Climb + Contextual Purge/Feed */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            data-testid="mobile-scent-btn"
            {...handleInstantAction(onTriggerScent)}
            aria-label="Toggle Scent Vision"
            className={`w-9 h-9 rounded-full flex flex-col items-center justify-center border touch-none select-none transition-colors ${
              scentActive
                ? 'bg-[#c99538]/95 text-[#0c140e] border-[#f4d786]'
                : 'bg-[#0b140e]/55 text-[#e6dfc8] border-[#b69a60]/35'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.9]" aria-hidden="true">
              <path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6z" />
              <circle cx="12" cy="12" r="2.6" />
            </svg>
          </button>

          {isClimbing || canClimb ? (
            <button
              type="button"
              tabIndex={-1}
              data-testid="mobile-climb-btn"
              {...handleInstantAction(onClimbAction)}
              aria-label={isClimbing ? 'Dismount or ambush from climb' : 'Climb detected surface'}
              className={`w-9 h-9 rounded-full text-[9px] font-semibold border touch-none select-none transition-colors ${
                isClimbing
                  ? 'bg-[#6b5328]/90 text-[#f6ecd2] border-[#e6c46a]'
                  : 'bg-[#2a5c3a]/90 text-[#eef5e8] border-[#96d88e]'
              }`}
            >
              {isClimbing ? 'Drop' : 'Climb'}
            </button>
          ) : (
            <button
              type="button"
              tabIndex={-1}
              data-testid="mobile-hide-btn"
              {...handleInstantAction(onToggleStealth)}
              aria-label="Toggle stealth"
              className={`w-9 h-9 rounded-full text-[9px] font-semibold border touch-none select-none transition-colors ${
                isStealth
                  ? 'bg-[#467d50]/90 text-white border-[#8ad698]'
                  : 'bg-[#0b140e]/55 text-[#e6dfc8] border-[#b69a60]/35'
              }`}
            >
              Hide
            </button>
          )}

          {isOverfed && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="mobile-purge-btn"
              {...handleInstantAction(onRegurgitate)}
              aria-label="Emergency regurgitate meal"
              className="w-9 h-9 rounded-full text-[9px] font-semibold bg-[#6e3622]/90 text-[#fbe5cf] border border-[#e89864] touch-none select-none shadow-md"
            >
              Purge
            </button>
          )}

          {hasInteract && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="mobile-interact-btn"
              {...handleInstantAction(onInteract)}
              aria-label="Feed or interact"
              className="w-9 h-9 rounded-full text-[9px] font-semibold bg-[#3f6b3a]/90 text-white border border-[#96d88e] touch-none select-none shadow-md"
            >
              {isClimbing ? 'Nest' : 'Feed'}
            </button>
          )}
        </div>

        {/* Lower Primary Row: Hold-to-Dash + Primary Strike */}
        <div className="flex items-end gap-2">
          <button
            type="button"
            tabIndex={-1}
            data-testid="mobile-dash-btn"
            data-active={sprintHeld ? 'true' : 'false'}
            data-locked={!canSprint ? 'true' : 'false'}
            onPointerDown={handleSprintDown}
            onPointerUp={handleSprintEnd}
            onPointerCancel={handleSprintEnd}
            onLostPointerCapture={handleSprintEnd}
            aria-label={isClimbing ? 'Fast climb' : 'Sprint burst'}
            className={`w-11 h-11 rounded-full text-[10px] font-semibold border touch-none select-none transition-colors ${
              !canSprint
                ? 'bg-[#0b140e]/45 text-[#8c8b7f] border-[#a86a46]/40 opacity-50'
                : sprintHeld
                  ? 'bg-[#245961]/95 text-white border-[#8ce5ef]'
                  : 'bg-[#0b140e]/55 text-[#9ce0e8] border-[#59b5bf]/40'
            }`}
          >
            {isClimbing ? 'Fast' : 'Dash'}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="mobile-strike-btn"
            data-pressed={strikePressed ? 'true' : 'false'}
            data-locked={!canStrike ? 'true' : 'false'}
            {...handleInstantAction(fireStrike)}
            aria-label="Strike prey"
            className={`w-[58px] h-[58px] rounded-full text-[11px] font-display font-bold uppercase tracking-wider border-2 shadow-lg touch-none select-none transition-all ${
              !canStrike
                ? 'bg-[#5c4e32]/75 text-[#c7bfa8] border-[#a68552]/45 opacity-55'
                : strikePressed
                  ? 'bg-[#e3be68] text-[#08100a] border-[#fff1c7] scale-95 opacity-100'
                  : 'bg-[#c9a350]/85 text-[#0c140e] border-[#f2dc9b]/90'
            }`}
          >
            Strike
          </button>
        </div>
      </div>
    </div>
  );
};
