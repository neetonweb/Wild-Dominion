import React, { useEffect, useRef, useState } from 'react';
import { formatWorldClock } from '../game/environment';
import { SPECIES_SPECS } from '../game/rules';
import {
  BIOME_INFO,
  PLAYABLE_RADIUS,
  getBiomeAt,
  isPointInWater,
} from '../game/terrain';
import type { HudState } from '../game/types';

// Lazily pre-rendered geographical terrain map covering all 10 biomes, river, twin oases & mangrove lagoons
let cachedWorldMapCanvas: HTMLCanvasElement | null = null;
const WORLD_MAP_EXTENT = PLAYABLE_RADIUS + 20;
const WORLD_MAP_RES = 180;

function getWorldMapCanvas(): HTMLCanvasElement | null {
  if (cachedWorldMapCanvas) return cachedWorldMapCanvas;
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = WORLD_MAP_RES;
  off.height = WORLD_MAP_RES;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const img = octx.createImageData(WORLD_MAP_RES, WORLD_MAP_RES);
  const data = img.data;

  // Parse hex string '#rrggbb' once per biome
  const biomeRgb: Record<string, [number, number, number]> = {};
  for (const [id, info] of Object.entries(BIOME_INFO)) {
    const hex = info.mapHex.replace('#', '');
    biomeRgb[id] = [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }

  for (let py = 0; py < WORLD_MAP_RES; py++) {
    const wz = ((py + 0.5) / WORLD_MAP_RES) * 2 * WORLD_MAP_EXTENT - WORLD_MAP_EXTENT;
    for (let px = 0; px < WORLD_MAP_RES; px++) {
      const wx = ((px + 0.5) / WORLD_MAP_RES) * 2 * WORLD_MAP_EXTENT - WORLD_MAP_EXTENT;
      const idx = (py * WORLD_MAP_RES + px) * 4;
      const dist = Math.hypot(wx, wz);

      if (dist > PLAYABLE_RADIUS + 8) {
        data[idx] = 18;
        data[idx + 1] = 24;
        data[idx + 2] = 20;
        data[idx + 3] = 255;
        continue;
      }

      const biome = getBiomeAt(wx, wz);
      let [r, g, b] = biomeRgb[biome] ?? [34, 64, 42];
      // Darken subtly for crisp high-contrast radar markers
      r = Math.round(r * 0.72);
      g = Math.round(g * 0.72);
      b = Math.round(b * 0.72);

      if (isPointInWater(wx, wz)) {
        r = biome === 'mangrove_lagoon' ? 44 : 38;
        g = biome === 'mangrove_lagoon' ? 128 : 114;
        b = biome === 'mangrove_lagoon' ? 132 : 128;
      }

      if (dist > PLAYABLE_RADIUS - 3) {
        r = Math.round(r * 0.65 + 42);
        g = Math.round(g * 0.65 + 34);
        b = Math.round(b * 0.65 + 22);
      }

      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  octx.putImageData(img, 0, 0);
  cachedWorldMapCanvas = off;
  return cachedWorldMapCanvas;
}

const STORAGE_MOBILE_MINIMAP_COLLAPSED = 'serpent_wild_mobile_minimap_v1';

interface GameHudProps {
  hud: HudState;
  onToggleEvolution: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onTriggerScentVision: () => void;
  onToggleCameraZoomOut: () => void;
  onAcceptClimb: () => void;
  onDeclineClimb: () => void;
}

const SEASON_SHORT: Record<HudState['season'], string> = {
  monsoon: 'Monsoon',
  transitional: 'Transitional',
  dry: 'Dry',
};

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onToggleEvolution,
  onToggleMute,
  onTogglePause,
  onTriggerScentVision,
  onToggleCameraZoomOut,
  onAcceptClimb,
  onDeclineClimb,
}) => {
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ghostHealthRef = useRef<number>(hud.health);
  const [minimapCollapsed, setMinimapCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_MOBILE_MINIMAP_COLLAPSED) === '1';
    } catch {
      return false;
    }
  });

  const handleToggleMobileMinimap = () => {
    setMinimapCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_MOBILE_MINIMAP_COLLAPSED, next ? '1' : '0');
      } catch {
        // Ignore storage quota or private mode restrictions
      }
      return next;
    });
  };

  // Smooth trailing damage ghost bar
  if (hud.health > ghostHealthRef.current) {
    ghostHealthRef.current = hud.health;
  } else {
    ghostHealthRef.current += (hud.health - ghostHealthRef.current) * 0.28;
  }

  // Draw live navigable terrain & wildlife onto corner circular mini-map
  useEffect(() => {
    const canvas = miniCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const s = w / 112;
    const radius = w / 2 - 2 * s;
    const mapRange = 104; // world meters visible in minimap radius on enlarged 10-biome map

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Base wilderness backdrop
    ctx.fillStyle = '#121c16';
    ctx.fillRect(0, 0, w, h);

    const toMapX = (wx: number) => cx + ((wx - hud.playerX) / mapRange) * radius;
    const toMapY = (wz: number) => cy + ((wz - hud.playerZ) / mapRange) * radius;

    // Blit pre-rendered 10-biome world map aligned precisely to player coordinates
    const worldMap = getWorldMapCanvas();
    if (worldMap) {
      const destLeft = toMapX(-WORLD_MAP_EXTENT);
      const destTop = toMapY(-WORLD_MAP_EXTENT);
      const destSize = ((WORLD_MAP_EXTENT * 2) / mapRange) * radius;
      ctx.drawImage(worldMap, destLeft, destTop, destSize, destSize);
    }

    // Playable natural rim circle
    ctx.strokeStyle = 'rgba(202, 174, 110, 0.42)';
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.arc(toMapX(0), toMapY(0), (PLAYABLE_RADIUS / mapRange) * radius, 0, Math.PI * 2);
    ctx.stroke();

    // Wildlife, Sanctuaries & Great Drought Water Refuges
    for (const e of hud.minimapEntities) {
      let ex = toMapX(e.x);
      let ey = toMapY(e.z);
      const distFromCenter = Math.hypot(ex - cx, ey - cy);
      const maxR = radius - 3.5 * s;

      if (e.kind === 'water_refuge') {
        const clamped = distFromCenter > maxR;
        if (clamped && distFromCenter > 0.001) {
          ex = cx + ((ex - cx) / distFromCenter) * (radius - 4.5 * s);
          ey = cy + ((ey - cy) / distFromCenter) * (radius - 4.5 * s);
        }
        ctx.save();
        ctx.translate(ex, ey);
        ctx.strokeStyle = clamped ? 'rgba(56, 189, 248, 0.78)' : '#38bdf8';
        ctx.fillStyle = clamped ? '#7dd3fc' : '#0ea5e9';
        ctx.lineWidth = 1.4 * s;
        ctx.beginPath();
        ctx.arc(0, 0, (clamped ? 3.1 : 4.6) * s, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, (clamped ? 1.8 : 2.4) * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      if (distFromCenter > maxR) continue;

      if (e.kind === 'leviathan') {
        // Sovereign 6-pointed emerald-gold star for The Obsidian Leviathan
        const outerR = 6.6 * s;
        const innerR = 3.0 * s;
        ctx.save();
        ctx.translate(ex, ey);
        ctx.fillStyle = '#5ef5c8';
        ctx.strokeStyle = '#1b1128';
        ctx.lineWidth = 1.4 * s;
        ctx.beginPath();
        for (let i = 0; i < 12; i++) {
          const r = i % 2 === 0 ? outerR : innerR;
          const a = (i * Math.PI) / 6 - Math.PI / 2;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (e.kind === 'boss') {
        // 5-pointed legendary star marker for Biome Apex Guardians
        const outerR = 5.4 * s;
        const innerR = 2.4 * s;
        ctx.save();
        ctx.translate(ex, ey);
        ctx.fillStyle = e.discovered ? '#6ef0b4' : '#f2c14e';
        ctx.strokeStyle = e.discovered ? '#0c2419' : '#9c221b';
        ctx.lineWidth = 1.2 * s;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? outerR : innerR;
          const a = (i * Math.PI) / 5 - Math.PI / 2;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (e.kind === 'relic') {
        // Carved cyan-teal monolith relic marker (gold once read)
        ctx.save();
        ctx.translate(ex, ey);
        ctx.fillStyle = e.discovered ? '#e6c56e' : '#5ef5e8';
        ctx.strokeStyle = '#071412';
        ctx.lineWidth = 1.1 * s;
        ctx.beginPath();
        ctx.moveTo(0, -4.0 * s);
        ctx.lineTo(3.0 * s, 0);
        ctx.lineTo(0, 4.0 * s);
        ctx.lineTo(-3.0 * s, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (e.kind === 'sanctuary') {
        ctx.fillStyle = e.discovered ? '#6ef0b4' : '#e6c56e';
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-3.2 * s, -3.2 * s, 6.4 * s, 6.4 * s);
        ctx.restore();
      } else if (e.kind === 'predator' || e.kind === 'rival') {
        ctx.fillStyle = e.kind === 'rival' ? '#e87846' : '#dc4a3d';
        ctx.beginPath();
        ctx.moveTo(ex, ey - 3.6 * s);
        ctx.lineTo(ex + 3.2 * s, ey + 2.8 * s);
        ctx.lineTo(ex - 3.2 * s, ey + 2.8 * s);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#e5d49a';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player heading chevron at center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-hud.playerYaw + Math.PI);
    ctx.fillStyle = '#f5f0df';
    ctx.strokeStyle = '#09110b';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(0, -6 * s);
    ctx.lineTo(4.2 * s, 4.5 * s);
    ctx.lineTo(0, 2.2 * s);
    ctx.lineTo(-4.2 * s, 4.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, [hud.playerX, hud.playerZ, hud.playerYaw, hud.minimapEntities, minimapCollapsed]);

  const hpPct = Math.max(0, Math.min(100, (hud.health / Math.max(1, hud.maxHealth)) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (ghostHealthRef.current / Math.max(1, hud.maxHealth)) * 100));
  const hungerPct = Math.max(0, Math.min(100, (hud.hunger / Math.max(1, hud.maxHunger)) * 100));
  const hydrationPct = Math.max(0, Math.min(100, (hud.hydration / Math.max(1, hud.maxHydration)) * 100));
  const staminaPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
  const staminaCapPct = Math.max(
    0,
    Math.min(100, (hud.effectiveMaxStamina / Math.max(1, hud.maxStamina)) * 100),
  );
  const isStaminaCapped = staminaCapPct < 99.5;
  const isOverfed = hud.isOverfed;
  const isStarving = hud.hungerTier === 'starving';
  const isHungry = hud.hungerTier === 'hungry';
  const isFatiguedExhausted = hud.staminaFatigueTier === 'exhausted';
  const isFatiguedTired = hud.staminaFatigueTier === 'tired';
  const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));
  const lowHp = hpPct < 28;
  const speciesSpec = SPECIES_SPECS[hud.species];
  const biomeInfo = BIOME_INFO[hud.biome];
  const clockStr = formatWorldClock(hud.worldHour);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Subtle crimson peripheral vignette when critically injured */}
      {lowHp && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            boxShadow: 'inset 0 0 90px rgba(178, 34, 28, 0.55)',
          }}
        />
      )}

      {/* Subtle Crimson Eclipse peripheral glow during Blood Moon */}
      {hud.bloodMoonIntensity > 0.05 && (
        <div
          data-testid="blood-moon-vignette"
          className="fixed inset-0 pointer-events-none"
          style={{
            opacity: Math.min(1, hud.bloodMoonIntensity),
            boxShadow: 'inset 0 0 110px rgba(168, 28, 36, 0.44)',
          }}
        />
      )}

      {/* Subtle sun-parched amber heat haze during Great Drought */}
      {hud.droughtIntensity > 0.08 && hud.bloodMoonIntensity < 0.25 && (
        <div
          data-testid="drought-vignette"
          className="fixed inset-0 pointer-events-none"
          style={{
            opacity: Math.min(1, hud.droughtIntensity),
            boxShadow: 'inset 0 0 84px rgba(214, 146, 48, 0.24)',
          }}
        />
      )}

      {/* Subtle warm golden-amber sensory vignette when Scent / Heat-Vision Tracking is active */}
      {hud.scentVision.intensity > 0.04 && (
        <div
          data-testid="scent-vision-vignette"
          className="fixed inset-0 pointer-events-none"
          style={{
            opacity: Math.min(1, hud.scentVision.intensity),
            boxShadow: 'inset 0 0 88px rgba(226, 162, 54, 0.36)',
          }}
        />
      )}

      {/* TOP-LEFT: Compact Botanical-Stone Survival Vitals Cluster */}
      <div
        data-testid="hud-vitals"
        className="absolute top-2 left-2 sm:top-5 sm:left-5 w-[108px] sm:w-[292px] px-2 py-1 sm:px-3.5 sm:py-3 rounded-sm border border-[#b69a60]/25 sm:border-[#b69a60]/30 bg-[#0b140e]/58 sm:bg-[#0b140e]/78 shadow-[0_6px_20px_rgba(0,0,0,0.45)]"
      >
        {/* Level + Stage + Species Header */}
        <div className="flex items-baseline justify-between gap-1 sm:gap-1.5 mb-1 sm:mb-2">
          <div className="min-w-0">
            <div className="text-[9px] sm:text-[11px] font-semibold tracking-wider uppercase text-[#dfca92] leading-tight truncate">
              {hud.stage.label}
              {hud.equippedTitle && (
                <span className="hidden sm:inline">
                  {' · '}
                  <span data-testid="hud-equipped-title" className="text-[#f3dc98]">
                    {hud.equippedTitle}
                  </span>
                </span>
              )}
            </div>
            <div className="hidden sm:block text-[11px] text-[#aeb39f] leading-tight mt-0.5 truncate">
              {speciesSpec.name} · Size {hud.snakeSize.toFixed(1)}
            </div>
          </div>
          <div className="shrink-0 flex items-baseline gap-0.5 sm:gap-1">
            <span className="hidden sm:inline text-[10px] uppercase tracking-widest text-[#9ea38f]">LVL</span>
            <span className="font-mono-num text-xs sm:text-xl font-bold leading-none text-[#f4efe0]">
              <span className="sm:hidden text-[9px] font-normal text-[#9ea38f] mr-0.5">L</span>
              {hud.level}
            </span>
          </div>
        </div>

        {/* Vital Bars (icon + slim bar on mobile; full labels & numbers on sm+ desktop) */}
        <div className="space-y-1 sm:space-y-2">
          {/* Health Bar with trailing ghost damage fill */}
          <div className="flex items-center gap-1 sm:gap-2" title="Health">
            <svg viewBox="0 0 24 24" className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true">
              <path
                d="M12 21s-7-4.6-9.2-8.7C1.1 9.1 2.9 5.5 6.4 5.5c2 0 3.4 1.1 4.1 2.2.7-1.1 2.1-2.2 4.1-2.2 3.5 0 5.3 3.6 3.6 6.8C19 16.4 12 21 12 21z"
                fill={lowHp ? '#df4b3e' : '#58a863'}
                stroke="#07100a"
                strokeWidth="1.6"
              />
            </svg>
            <span className="hidden sm:inline w-[58px] shrink-0 text-[10px] font-medium tracking-wide text-[#c5cab8] leading-none">
              Health
            </span>
            <div className="relative flex-1 h-1 sm:h-2 bg-[#1c2a20] rounded-[2px] overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#e6c47a]/70 transition-all duration-300"
                style={{ width: `${ghostPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 transition-all duration-100"
                style={{
                  width: `${hpPct}%`,
                  backgroundColor: lowHp ? '#d9483b' : '#53a85f',
                }}
              />
            </div>
            <span className="font-mono-num text-[9px] sm:text-[11px] text-[#e7e2d1] w-5 sm:w-10 text-right">
              {hud.health}
            </span>
          </div>

          {/* Hunger Bar (gold overflow shimmer >100% Overfed; amber 25-50%; pulsing crimson <25%) */}
          <div
            data-testid="hud-hunger-row"
            data-overfed={isOverfed ? 'true' : 'false'}
            className="flex items-center gap-1 sm:gap-2"
            title={
              isOverfed
                ? `Overfed (${hud.hunger}%) — +50% HP regen & bonus XP while digesting · Sprint -20%, Climb +30%, Drop-Ambush disabled · Press [R] or double-tap Sprint to regurgitate.`
                : isStarving
                  ? `Starving — Stamina capped at ${hud.effectiveMaxStamina}, slower regen, gradual Health drain. Eat prey [E].`
                  : isHungry
                    ? `Hungry — Stamina capped at ${hud.effectiveMaxStamina} and recovery slowed. Hunt prey [E].`
                    : 'Hunger — eat prey or raid nests to stay at full stamina capacity'
            }
          >
            <svg
              viewBox="0 0 24 24"
              className={`w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 shrink-0 ${isStarving ? 'animate-pulse' : ''}`}
              aria-hidden="true"
            >
              <path
                d="M19 6c-3.5 0-6.5 2-8.4 4.7L6 15.3c-1.1 1.1-1.1 2.8 0 3.8s2.7 1 3.8 0l4.6-4.6C17.1 12.6 19 9.5 19 6z"
                fill={
                  isOverfed
                    ? '#f2d36b'
                    : isStarving
                      ? '#e65242'
                      : isHungry
                        ? '#e2883e'
                        : '#d19843'
                }
                stroke="#07100a"
                strokeWidth="1.6"
              />
            </svg>
            <span
              className={`hidden sm:inline w-[58px] shrink-0 text-[10px] font-medium tracking-wide leading-none ${
                isOverfed
                  ? 'text-[#f4dc85]'
                  : isStarving
                    ? 'text-[#f28a7b] animate-pulse'
                    : isHungry
                      ? 'text-[#ebb16c]'
                      : 'text-[#c5cab8]'
              }`}
            >
              Hunger
            </span>
            <div
              className={`relative flex-1 h-1 sm:h-1.5 bg-[#1c2a20] rounded-[2px] overflow-hidden ${
                isStarving ? 'animate-pulse' : isOverfed ? 'ring-1 ring-[#e8c660]/70' : ''
              }`}
            >
              <div
                className="absolute inset-y-0 left-0 transition-all duration-150"
                style={{
                  width: `${hungerPct}%`,
                  backgroundColor: isOverfed
                    ? '#d9b54a'
                    : isStarving
                      ? '#e04838'
                      : isHungry
                        ? '#df7f38'
                        : '#cf9540',
                }}
              />
              {isOverfed && (
                <div
                  data-testid="hunger-overfed-bar"
                  className="absolute inset-y-0 left-0 pointer-events-none transition-all duration-150"
                  style={{
                    width: `${Math.max(12, Math.min(100, hud.overfedProgress * 100))}%`,
                    background:
                      'linear-gradient(90deg, rgba(114, 214, 152, 0.85) 0%, rgba(246, 224, 128, 0.95) 100%)',
                  }}
                />
              )}
            </div>
            <span
              className={`hidden sm:inline font-mono-num text-[11px] w-10 text-right whitespace-nowrap ${
                isOverfed
                  ? 'text-[#f5dc82] font-semibold'
                  : isStarving
                    ? 'text-[#f28a7b] font-semibold'
                    : isHungry
                      ? 'text-[#ebb16c]'
                      : 'text-[#d5ceb8]'
              }`}
            >
              {isOverfed ? `${hud.hunger}%` : hud.hunger}
            </span>
          </div>

          {/* Hydration Bar */}
          <div className="flex items-center gap-1 sm:gap-2" title="Hydration — drink or swim in water">
            <svg viewBox="0 0 24 24" className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true">
              <path
                d="M12 3.2C9.2 7.1 6 10.6 6 14.3a6 6 0 1012 0C18 10.6 14.8 7.1 12 3.2z"
                fill={hydrationPct < 25 ? '#d9834b' : '#4a9fd4'}
                stroke="#07100a"
                strokeWidth="1.6"
              />
            </svg>
            <span className="hidden sm:inline w-[58px] shrink-0 text-[10px] font-medium tracking-wide text-[#c5cab8] leading-none">
              Hydration
            </span>
            <div className="relative flex-1 h-1 sm:h-1.5 bg-[#1c2a20] rounded-[2px] overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 transition-all duration-150"
                style={{
                  width: `${hydrationPct}%`,
                  backgroundColor: hydrationPct < 25 ? '#d97a45' : '#469ad0',
                }}
              />
            </div>
            <span className="hidden sm:inline font-mono-num text-[11px] text-[#bdd5e6] w-10 text-right">
              {hud.hydration}
            </span>
          </div>

          {/* Stamina Bar with Sprint active highlight, Hunger Soft-Cap lock zone & Exhaustion blocked flash */}
          <div
            data-testid="hud-stamina-row"
            data-blocked={hud.staminaBlockedFlash ? 'true' : 'false'}
            data-sprint-active={hud.isSprinting || hud.sprintToggled ? 'true' : 'false'}
            className="flex items-center gap-1 sm:gap-2"
            title={
              isFatiguedExhausted
                ? 'Exhausted — movement slowed and sprinting/striking locked until stamina recovers'
                : isFatiguedTired
                  ? 'Tired — sprint locked until stamina reaches 22; strikes weakened'
                  : hud.isSprinting || hud.sprintToggled
                    ? 'Sprint active — tap Shift or Space to toggle off'
                    : isStaminaCapped
                      ? `Stamina — capped at ${hud.effectiveMaxStamina}/${hud.maxStamina} while ${
                          isStarving ? 'starving' : 'hungry'
                        }. Feed [E] to restore full capacity.`
                      : 'Stamina — tap Shift or Space to toggle Sprint'
            }
          >
            <svg
              viewBox="0 0 24 24"
              className={`w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 shrink-0 ${
                hud.staminaBlockedFlash || isFatiguedExhausted ? 'animate-pulse' : ''
              }`}
              aria-hidden="true"
            >
              <path
                d="M13 2L4 14h6l-1 8 9-12h-6l1-8z"
                fill={
                  hud.staminaBlockedFlash
                    ? '#f26b54'
                    : isFatiguedExhausted
                      ? '#e08247'
                      : isFatiguedTired || hud.isExhausted
                        ? '#dfa44d'
                        : hud.isSprinting || hud.sprintToggled
                          ? '#f2ce66'
                          : isStarving
                            ? '#d98a52'
                            : '#59b5bf'
                }
                stroke="#07100a"
                strokeWidth="1.6"
              />
            </svg>
            <span
              data-testid="hud-stamina-label"
              className={`hidden sm:inline w-[58px] shrink-0 text-[10px] font-medium tracking-wide leading-none transition-colors ${
                hud.staminaBlockedFlash
                  ? 'text-[#f58a76]'
                  : isFatiguedExhausted
                    ? 'text-[#eba472]'
                    : hud.isSprinting || hud.sprintToggled
                      ? 'text-[#f2d479] font-semibold'
                      : 'text-[#c5cab8]'
              }`}
            >
              {hud.isSprinting || hud.sprintToggled ? 'Sprint' : 'Stamina'}
            </span>
            <div
              className={`relative flex-1 h-1 sm:h-1.5 rounded-[2px] overflow-hidden transition-colors ${
                hud.staminaBlockedFlash
                  ? 'bg-[#3b1f1a] ring-1 ring-[#f2785c]'
                  : hud.isSprinting || hud.sprintToggled
                    ? 'bg-[#2a2718] ring-1 ring-[#e6c260]/60'
                    : 'bg-[#1c2a20]'
              }`}
            >
              <div
                className="absolute inset-y-0 left-0 transition-all duration-100"
                style={{
                  width: `${staminaPct}%`,
                  backgroundColor: hud.staminaBlockedFlash
                    ? '#e86850'
                    : isFatiguedExhausted
                      ? '#de8347'
                      : isFatiguedTired || hud.isExhausted
                        ? '#d6a04a'
                        : hud.isSprinting
                          ? '#ebc258'
                          : hud.sprintToggled
                            ? '#8fd6c6'
                            : '#52aeb8',
                }}
              />
              {isStaminaCapped && (
                <div
                  data-testid="stamina-hunger-cap"
                  className="absolute inset-y-0 right-0 border-l border-[#e69a45]/95 pointer-events-none"
                  style={{
                    left: `${staminaCapPct}%`,
                    backgroundImage: isStarving
                      ? 'repeating-linear-gradient(-45deg, rgba(224, 72, 56, 0.42) 0px, rgba(224, 72, 56, 0.42) 3px, rgba(16, 20, 18, 0.78) 3px, rgba(16, 20, 18, 0.78) 6px)'
                      : 'repeating-linear-gradient(-45deg, rgba(223, 127, 56, 0.34) 0px, rgba(223, 127, 56, 0.34) 3px, rgba(16, 20, 18, 0.72) 3px, rgba(16, 20, 18, 0.72) 6px)',
                  }}
                />
              )}
            </div>
            <span
              className={`hidden sm:inline font-mono-num text-[11px] w-10 text-right whitespace-nowrap ${
                hud.staminaBlockedFlash || isFatiguedExhausted
                  ? 'text-[#f59078] font-semibold'
                  : isStarving
                    ? 'text-[#f2957b]'
                    : isHungry || isFatiguedTired
                      ? 'text-[#e8b470]'
                      : 'text-[#c3d3d4]'
              }`}
            >
              {isStaminaCapped ? `${hud.stamina}/${hud.effectiveMaxStamina}` : hud.stamina}
            </span>
          </div>

          {/* Growth XP Progress Strip (hidden on compact mobile to save screen space) */}
          <div
            className="hidden sm:block pt-0.5"
            title={
              hud.level >= 99
                ? 'Maximum level reached'
                : `Level ${hud.level} progress — earn ${hud.xpToNext} XP to reach Level ${hud.level + 1}`
            }
          >
            <div className="hidden sm:flex items-center justify-between text-[10px] text-[#a9ae9a] mb-1">
              <span data-testid="next-level-label">
                {hud.level >= 99 ? 'Max Level' : `Next: Level ${hud.level + 1}`}
              </span>
              <span className="font-mono-num">
                {hud.xp}/{hud.xpToNext} XP
              </span>
            </div>
            <div className="relative w-full h-1 bg-[#1b271e] rounded-[2px] overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#d4b46a] transition-all duration-200"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Quiet inline environmental & metabolic status row (zero pills, single compact line) */}
        {(hud.isClimbing ||
          hud.isConcealed ||
          hud.isSwimming ||
          hud.isConstricting ||
          hud.inSanctuaryShade ||
          hud.canEvolveNew ||
          isOverfed ||
          isStarving ||
          isHungry ||
          isFatiguedExhausted ||
          isFatiguedTired ||
          hud.isExhausted) && (
          <div className="mt-1.5 sm:mt-2 pt-1 sm:pt-1.5 border-t border-[#b69a60]/15 flex items-center justify-between gap-1.5 text-[10px] sm:text-[11px]">
            <span
              className={`${
                hud.isClimbing
                  ? 'text-[#dfca92]'
                  : hud.isConstricting || hud.isSwimming || hud.isConcealed
                    ? 'text-[#94cfa0]'
                    : hud.inSanctuaryShade
                      ? 'text-[#7fe8c8]'
                      : isOverfed
                        ? 'text-[#f2d87d] font-medium'
                        : isStarving || isFatiguedExhausted
                          ? 'text-[#f28576] font-medium'
                          : isHungry || isFatiguedTired
                            ? 'text-[#e8b068]'
                            : 'text-[#d9b366]'
              } truncate`}
            >
              {hud.isClimbing
                ? hud.isRestingOnBranch
                  ? `Perched · ${hud.elevationAboveGround.toFixed(1)}m`
                  : `Climbing · ${hud.elevationAboveGround.toFixed(1)}m`
                : hud.isConstricting
                  ? 'Constricting'
                  : hud.isSwimming
                    ? hud.isSwimmingAgainstCurrent
                      ? 'Upstream Current'
                      : 'Swimming'
                    : hud.inSanctuaryShade
                      ? 'Sanctuary Shade'
                      : hud.isConcealed
                        ? 'Concealed'
                        : isOverfed
                          ? 'Overfed'
                          : isStarving
                            ? `Starving · Cap ${hud.effectiveMaxStamina}`
                            : isFatiguedExhausted
                              ? hud.isWindedDelay
                                ? 'Winded'
                                : 'Exhausted'
                              : isHungry
                                ? `Hungry · Cap ${hud.effectiveMaxStamina}`
                                : isFatiguedTired
                                  ? 'Tired'
                                  : 'Winded'}
            </span>
            {hud.canEvolveNew ? (
              <span className="text-[#e6c46a] font-medium shrink-0">
                Evolve<span className="hidden sm:inline"> [Tab]</span>
              </span>
            ) : isOverfed &&
              !(
                hud.isClimbing ||
                hud.isConstricting ||
                hud.isSwimming ||
                hud.inSanctuaryShade ||
                hud.isConcealed
              ) ? (
              <span className="hidden sm:inline text-[#d8c488] shrink-0">
                Digesting · [R] Purge
              </span>
            ) : (hud.isClimbing ||
                hud.isConstricting ||
                hud.isSwimming ||
                hud.inSanctuaryShade ||
                hud.isConcealed) &&
              (isOverfed ||
                isStarving ||
                isHungry ||
                isFatiguedExhausted ||
                isFatiguedTired ||
                hud.isExhausted) ? (
              <span
                className={`shrink-0 font-mono-num ${
                  isOverfed
                    ? 'text-[#f2d87d]'
                    : isStarving || isFatiguedExhausted
                      ? 'text-[#f28576]'
                      : isHungry || isFatiguedTired
                        ? 'text-[#e8b068]'
                        : 'text-[#d9b366]'
                }`}
              >
                {isOverfed
                  ? 'Overfed'
                  : isStarving
                    ? `Cap ${hud.effectiveMaxStamina}`
                    : isFatiguedExhausted
                      ? 'Exhausted'
                      : isHungry
                        ? `Cap ${hud.effectiveMaxStamina}`
                        : isFatiguedTired
                          ? 'Tired'
                          : 'Winded'}
              </span>
            ) : null}
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Circular Live Minimap + Biome Label + Compact Utility Buttons */}
      <div
        data-testid="hud-top-right"
        className="absolute top-2 right-2 sm:top-5 sm:right-5 flex flex-row items-start gap-1.5 sm:gap-3"
      >
        {/* Biome & Utility Controls */}
        <div className="flex flex-col items-end gap-1 sm:gap-2">
          <div className="flex items-center gap-1 sm:gap-1.5">
            {/* Mobile-only one-tap Camera Zoom Out toggle (keeps desktop untouched) */}
            <button
              type="button"
              tabIndex={-1}
              data-testid="mobile-zoom-btn"
              aria-pressed={hud.cameraZoomOut}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleCameraZoomOut();
              }}
              aria-label={hud.cameraZoomOut ? 'Switch to close camera view' : 'Zoom out camera view'}
              title={hud.cameraZoomOut ? 'Close Camera View' : 'Zoom Out (Wide View)'}
              className={`flex md:hidden pointer-events-auto w-9 h-9 items-center justify-center rounded-sm border transition-colors cursor-pointer ${
                hud.cameraZoomOut
                  ? 'bg-[#c99538]/90 text-[#0c140e] border-[#f4d786]'
                  : 'bg-[#0b140e]/60 text-[#ece5d2] border-[#b69a60]/30'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-[1.9]" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="M16 16l4.2 4.2" strokeLinecap="round" />
                <path d="M8.5 11h5" strokeLinecap="round" />
                {hud.cameraZoomOut && <path d="M11 8.5v5" strokeLinecap="round" />}
              </svg>
            </button>

            {/* Scent button lives in bottom thumb controls on mobile (< md) to avoid duplicate buttons */}
            <button
              type="button"
              tabIndex={-1}
              data-testid="scent-vision-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerScentVision();
              }}
              aria-label="Toggle Scent and Heat-Vision Tracking"
              title="Scent / Heat-Vision Tracking (V)"
              className={`hidden md:flex pointer-events-auto h-9 px-2.5 items-center gap-1.5 rounded-sm border text-xs font-medium transition-colors cursor-pointer ${
                hud.scentVision.active
                  ? 'bg-[#c99538] text-[#0c140e] border-[#f4d786]'
                  : hud.scentVision.cooldownSec > 0.05
                    ? 'bg-[#0b140e]/75 text-[#8c9484] border-[#b69a60]/25'
                    : 'bg-[#0b140e]/85 text-[#ece5d2] border-[#b69a60]/35 hover:border-[#d6ba78]/75'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-[1.8]" aria-hidden="true">
                <path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6z" />
                <circle cx="12" cy="12" r="2.6" />
              </svg>
              <span className="whitespace-nowrap font-mono-num">
                {hud.scentVision.active
                  ? `${hud.scentVision.remainingSec.toFixed(1)}s`
                  : hud.scentVision.cooldownSec > 0.05
                    ? `${Math.ceil(hud.scentVision.cooldownSec)}s`
                    : 'Scent [V]'}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleEvolution();
              }}
              aria-label="Open Evolution and Skins menu"
              title="Evolution & Skins (Tab)"
              className={`pointer-events-auto w-9 h-9 sm:w-auto sm:h-9 sm:px-2.5 flex items-center justify-center gap-1.5 rounded-sm border text-xs font-medium transition-colors cursor-pointer ${
                hud.canEvolveNew
                  ? 'bg-[#b59142] text-[#0c140e] border-[#e6c46a]'
                  : 'bg-[#0b140e]/60 sm:bg-[#0b140e]/80 text-[#ece5d2] border-[#b69a60]/30 sm:border-[#b69a60]/35 hover:border-[#d6ba78]/75'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-[1.8]">
                <path d="M12 3c4 2 6 5 6 9s-2 7-6 9c-4-2-6-5-6-9s2-7 6-9z" />
                <path d="M12 7v10M8.5 11.5L12 15l3.5-3.5" />
              </svg>
              <span className="hidden sm:inline whitespace-nowrap">Evolve</span>
            </button>

            {/* Mute toggle is inside Pause menu on mobile (< sm) to keep top bar uncluttered */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              title="Toggle Audio (M)"
              className="hidden sm:flex pointer-events-auto w-9 h-9 items-center justify-center rounded-sm bg-[#0b140e]/85 text-[#ece5d2] border border-[#b69a60]/35 hover:border-[#d6ba78]/75 transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-[1.8]">
                {hud.muted ? (
                  <>
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <path d="M22 9l-6 6M16 9l6 6" />
                  </>
                ) : (
                  <>
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <path d="M15.5 8.5a5 5 0 010 7" />
                  </>
                )}
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="Pause game"
              title="Pause (P or Esc)"
              className="pointer-events-auto w-9 h-9 flex items-center justify-center rounded-sm bg-[#0b140e]/60 sm:bg-[#0b140e]/80 text-[#ece5d2] border border-[#b69a60]/30 sm:border-[#b69a60]/35 hover:border-[#d6ba78]/75 transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>
          </div>

          {/* Full biome/clock/weather/season on desktop; urgent world alerts only on mobile */}
          <div className="text-right hud-text-shadow">
            <div className="hidden sm:block font-display text-sm font-semibold text-[#f2ecdc] tracking-wide whitespace-nowrap">
              {biomeInfo.name}
            </div>
            <div className="hidden sm:block text-[11px] text-[#e1dbc8] whitespace-nowrap">
              <span className="font-mono-num">{clockStr}</span> · {hud.dayPhaseLabel}
            </div>
            <div className="hidden sm:block text-[11px] text-[#b9c1b2] whitespace-nowrap">
              {hud.weatherLabel} · Day {hud.dayNumber} {SEASON_SHORT[hud.season]}
            </div>
            {hud.bloodMoonActive && (
              <div
                data-testid="blood-moon-status"
                className="text-[10px] sm:text-[11px] font-semibold text-[#f26b5e] tracking-wide whitespace-nowrap mt-0.5"
              >
                Blood Moon<span className="hidden sm:inline"> · Lunar Frenzy (+50% XP)</span>
              </div>
            )}
            {hud.droughtActive && (
              <div
                data-testid="drought-status"
                className="inline-block px-1.5 py-0.5 rounded-sm bg-[#0b140e]/70 border border-[#f0b454]/35 text-[10px] sm:text-[11px] font-semibold text-[#f5c469] tracking-wide whitespace-nowrap mt-1"
              >
                Great Drought
                <span className="font-mono-num text-[#7dd3fc] font-medium">
                  {' '}· Water {hud.nearestWaterRefugeDist}m
                </span>
                {hud.nearestWaterRefugeName && (
                  <span className="hidden sm:inline text-[#e5d9bc] font-normal">
                    {' '}· {hud.nearestWaterRefugeName}
                  </span>
                )}
              </div>
            )}
            {hud.activeWorldEvent && (
              <div className="text-[10px] text-[#8be8d8] whitespace-nowrap mt-0.5 max-w-[140px] sm:max-w-none truncate">
                {hud.activeWorldEvent}
              </div>
            )}
          </div>
        </div>

        {/* Mobile Collapsed Minimap Compass Badge (expands minimap on tap; hidden on sm+ desktop) */}
        {minimapCollapsed && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="mobile-minimap-toggle"
            data-minimap-collapsed="true"
            onClick={(e) => {
              e.currentTarget.blur();
              handleToggleMobileMinimap();
            }}
            aria-label="Expand minimap"
            title="Show Minimap"
            className="sm:hidden pointer-events-auto w-9 h-9 rounded-full border border-[#b69a60]/50 bg-[#0b140e]/65 text-[#e6d5a4] flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] cursor-pointer shrink-0"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-[1.8]" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" strokeOpacity="0.65" />
              <polygon points="12,5.5 14.3,12 12,11 9.7,12" fill="#e6c46a" stroke="none" />
              <polygon points="12,18.5 14.3,12 12,13 9.7,12" fill="#9ea38f" fillOpacity="0.6" stroke="none" />
            </svg>
          </button>
        )}

        {/* Circular Mini-Map (compact & tap-to-collapse on mobile; always full on sm+ desktop) */}
        <div
          className={`relative ${
            minimapCollapsed ? 'hidden sm:block' : 'block'
          } w-[56px] h-[56px] sm:w-[168px] sm:h-[168px] lg:w-[184px] lg:h-[184px] rounded-full border-2 border-[#b69a60]/50 sm:border-[#b69a60]/55 shadow-[0_6px_20px_rgba(0,0,0,0.5)] overflow-hidden shrink-0`}
          style={{ backgroundColor: '#101d15' }}
        >
          <canvas
            ref={miniCanvasRef}
            width={220}
            height={220}
            className="w-full h-full block"
          />
          <span className="absolute top-0.5 sm:top-1 left-1/2 -translate-x-1/2 text-[8px] sm:text-xs font-mono-num font-semibold text-[#d6ba78]/90">
            N
          </span>
          {!minimapCollapsed && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="mobile-minimap-toggle"
              data-minimap-collapsed="false"
              onClick={(e) => {
                e.currentTarget.blur();
                handleToggleMobileMinimap();
              }}
              aria-label="Collapse minimap"
              title="Collapse Minimap"
              className="sm:hidden pointer-events-auto absolute inset-0 rounded-full cursor-pointer"
            />
          )}
        </div>
      </div>

      {/* TOP-CENTER: Biome Apex Guardian & Obsidian Leviathan Boss Health Bar */}
      {hud.activeBoss && (
        <div
          data-testid="boss-health-bar"
          className="absolute top-[92px] sm:top-5 left-1/2 -translate-x-1/2 w-[min(90vw,356px)] px-3 py-1.5 sm:px-4 sm:py-2.5 rounded-sm border shadow-[0_10px_28px_rgba(0,0,0,0.6)]"
          style={{
            backgroundColor:
              hud.activeBoss.kind === 'boss_leviathan'
                ? 'rgba(13, 18, 22, 0.94)'
                : 'rgba(13, 18, 14, 0.90)',
            borderColor:
              hud.activeBoss.kind === 'boss_leviathan'
                ? 'rgba(94, 245, 200, 0.72)'
                : hud.activeBoss.enraged
                  ? 'rgba(232, 74, 54, 0.72)'
                  : 'rgba(214, 180, 96, 0.58)',
          }}
        >
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <div className="min-w-0">
              <div
                className={`font-display text-xs sm:text-sm font-bold tracking-wider truncate ${
                  hud.activeBoss.kind === 'boss_leviathan'
                    ? 'text-[#7ff5d4]'
                    : 'text-[#f5e7be]'
                }`}
              >
                {hud.activeBoss.name}
              </div>
              <div className="text-[10px] text-[#c2bfa9] leading-tight">
                {hud.activeBoss.title}
                {hud.activeBoss.ascendedTier && hud.activeBoss.ascendedTier > 0
                  ? ` · Tier +${hud.activeBoss.ascendedTier}`
                  : ''}
                {hud.activeBoss.enraged ? ' · Enraged' : ''}
                {hud.activeBoss.threatLabel && hud.activeBoss.predatorSize
                  ? ` · Size ${hud.activeBoss.predatorSize.toFixed(1)} · ${hud.activeBoss.threatLabel}`
                  : ''}
              </div>
            </div>
            <span className="font-mono-num text-[11px] text-[#e5cfa0] shrink-0">
              {hud.activeBoss.hp}/{hud.activeBoss.maxHp} · {hud.activeBoss.distance}m
            </span>
          </div>
          <div className="relative w-full h-2 bg-[#1c231e] rounded-[2px] overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 transition-all duration-150"
              style={{
                width: `${Math.max(0, Math.min(100, (hud.activeBoss.hp / Math.max(1, hud.activeBoss.maxHp)) * 100))}%`,
                backgroundColor:
                  hud.activeBoss.kind === 'boss_leviathan'
                    ? hud.activeBoss.enraged
                      ? '#e84a68'
                      : '#42d9ae'
                    : hud.activeBoss.enraged
                      ? '#e04838'
                      : '#c95c3a',
              }}
            />
          </div>
        </div>
      )}

      {/* TOP-CENTER (shifts cleanly below Boss Bar when active): Transient Discovery / Level / Evolution Banner */}
      {hud.alert && (
        <div
          data-testid={hud.alert.tone === 'level' ? 'level-complete-banner' : 'world-alert-banner'}
          className={`absolute ${
            hud.activeBoss ? 'top-[156px] sm:top-[106px]' : 'top-[92px] sm:top-5'
          } left-1/2 -translate-x-1/2 w-max max-w-[calc(100vw-2rem)] sm:max-w-md px-3 py-1.5 sm:px-5 sm:py-2.5 text-center rounded-sm border shadow-[0_8px_24px_rgba(0,0,0,0.55)] ${
            hud.alert.tone === 'level'
              ? 'border-[#e6c46a]/85 border-t-2 border-t-[#f4d786]'
              : 'border-[#c9a350]/45'
          }`}
          style={{
            backgroundColor:
              hud.alert.tone === 'level' ? 'rgba(14, 24, 16, 0.94)' : 'rgba(11, 20, 14, 0.88)',
          }}
        >
          <div
            className={`font-display font-bold tracking-wider ${
              hud.alert.tone === 'level'
                ? 'text-sm sm:text-base text-[#f6dc91]'
                : 'text-xs sm:text-sm text-[#efd38b]'
            }`}
          >
            {hud.alert.title}
          </div>
          {hud.alert.subtitle && (
            <div
              className={`mt-0.5 ${
                hud.alert.tone === 'level'
                  ? 'text-xs sm:text-[13px] font-medium text-[#f2efe4]'
                  : 'text-[11px] sm:text-xs text-[#d6d2c2]'
              }`}
            >
              {hud.alert.subtitle}
            </div>
          )}
          {hud.alert.detail && (
            <div className="text-[10px] sm:text-[11px] text-[#b9c4b1] mt-1">{hud.alert.detail}</div>
          )}
        </div>
      )}

      {/* 3D-PROJECTED LOCKED TARGET RETICLE */}
      {hud.lockedTarget && hud.lockedTarget.visible && (() => {
        const lt = hud.lockedTarget;
        const isOutclassed = lt.isPredator && lt.threatLevel === 'outclassed';
        const isRival = lt.isPredator && lt.threatLevel === 'rival';
        const accentHex = !lt.isPredator
          ? lt.tooLarge
            ? '#e8b36d'
            : '#e6c46a'
          : isOutclassed
            ? '#7fd491'
            : isRival
              ? '#e6c46a'
              : lt.threatLevel === 'dangerous'
                ? '#eb8d54'
                : '#dc4a3d';
        const textHex = !lt.isPredator
          ? lt.tooLarge
            ? '#e8b36d'
            : '#efd797'
          : isOutclassed
            ? '#9fe2ad'
            : isRival
              ? '#f0d78e'
              : lt.threatLevel === 'dangerous'
                ? '#f4ae7d'
                : '#f29085';
        return (
          <div
            data-testid="locked-target-reticle"
            data-threat-level={lt.threatLevel ?? 'prey'}
            data-intimidated={lt.isIntimidated ? 'true' : 'false'}
            className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{
              left: `${lt.screenX}px`,
              top: `${lt.screenY}px`,
            }}
          >
            <div className="flex flex-col items-center">
              <div
                className="px-2 py-0.5 text-[11px] font-medium whitespace-nowrap rounded-sm mb-1"
                style={{
                  backgroundColor: 'rgba(11, 18, 13, 0.86)',
                  color: textHex,
                  border: `1px solid ${accentHex}88`,
                }}
              >
                {lt.name} · {lt.distance}m
                {lt.isPredator && lt.threatLabel
                  ? ` · ${lt.threatLabel}${lt.isIntimidated ? ' (Wary)' : ''}`
                  : lt.tooLarge && lt.requiredLevel
                    ? ` · Too Large (Lvl ${lt.requiredLevel})`
                    : ''}
              </div>
              <div className="w-16 h-1 bg-[#141f18] rounded-sm overflow-hidden mb-1.5">
                <div
                  className="h-full"
                  style={{
                    width: `${(lt.hp / Math.max(1, lt.maxHp)) * 100}%`,
                    backgroundColor: accentHex,
                  }}
                />
              </div>
              <svg viewBox="0 0 36 36" className="w-8 h-8">
                <circle
                  cx="18"
                  cy="18"
                  r="13"
                  fill="none"
                  stroke={accentHex}
                  strokeWidth="1.8"
                  strokeDasharray="6 4"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="2.5"
                  fill={accentHex}
                />
              </svg>
            </div>
          </div>
        );
      })()}

      {/* 3D-PROJECTED CANOPY DROP-AMBUSH RETICLE */}
      {hud.isClimbing && hud.dropAmbushTarget && hud.dropAmbushTarget.visible && (
        <div
          data-testid="drop-ambush-reticle"
          className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{
            left: `${hud.dropAmbushTarget.screenX}px`,
            top: `${hud.dropAmbushTarget.screenY}px`,
          }}
        >
          <div className="flex flex-col items-center">
            <div
              className="px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap rounded-sm mb-1"
              style={{
                backgroundColor: 'rgba(12, 20, 14, 0.90)',
                color: '#f5d57a',
                border: '1px solid rgba(235, 195, 92, 0.72)',
              }}
            >
              Drop-Ambush · {hud.dropAmbushTarget.name} ({hud.dropAmbushTarget.multiplier.toFixed(1)}x DMG)
            </div>
            <svg viewBox="0 0 36 36" className="w-9 h-9">
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="#f2cd6d"
                strokeWidth="1.8"
                strokeDasharray="5 3"
              />
              <path
                d="M12 14l6 8 6-8"
                fill="none"
                stroke="#f2cd6d"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      )}

      {/* BOTTOM-CENTER: Contextual Interact & Climbing Indicator */}
      {(hud.interactPrompt || hud.nearbyClimbPrompt || hud.isClimbing) && (
        <div className="absolute bottom-[148px] md:bottom-7 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 w-max max-w-[calc(100vw-2rem)]">
          {hud.interactPrompt && (
            <div
              className="px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-sm border border-[#c9a350]/55 text-xs font-semibold tracking-wide text-[#f4ecd8] shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
              style={{ backgroundColor: 'rgba(12, 22, 16, 0.88)' }}
            >
              {hud.interactPrompt}
            </div>
          )}

          {!hud.isClimbing && hud.nearbyClimbPrompt && (
            <div
              data-testid="climb-indicator"
              className="pointer-events-auto flex items-center gap-2 sm:gap-2.5 px-3 py-1.5 sm:px-3.5 rounded-sm border border-[#94cfa0]/50 text-[11px] sm:text-xs text-[#e8f0df] shadow-[0_6px_18px_rgba(0,0,0,0.5)]"
              style={{ backgroundColor: 'rgba(11, 22, 15, 0.90)' }}
            >
              <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 text-[#94cfa0] shrink-0 fill-none stroke-current stroke-[2]" aria-hidden="true">
                <path d="M10 15V4M5.5 8.5L10 4l4.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="font-medium text-[#eef4e6] whitespace-nowrap">
                {hud.nearbyClimbPrompt}
              </span>
              <div className="flex items-center gap-1.5 border-l border-[#b69a60]/25 pl-2">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="climb-accept-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onAcceptClimb();
                  }}
                  className="px-2.5 py-0.5 rounded-sm bg-[#c9a350] hover:bg-[#dcb968] text-[#0c140e] font-semibold tracking-wide transition-colors cursor-pointer"
                >
                  Climb <span className="hidden sm:inline opacity-80">[C]</span>
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="climb-decline-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onDeclineClimb();
                  }}
                  className="px-2 py-0.5 rounded-sm bg-[#16261c] hover:bg-[#1f3427] text-[#c7cebe] border border-[#b69a60]/30 transition-colors cursor-pointer"
                >
                  Skip <span className="hidden sm:inline opacity-75">[X]</span>
                </button>
              </div>
            </div>
          )}

          {hud.isClimbing && (
            <div
              data-testid="climb-status"
              className="flex items-center gap-2 sm:gap-2.5 px-3 py-1.5 sm:px-3.5 rounded-sm border border-[#b69a60]/45 text-[11px] sm:text-xs text-[#ece5d2] shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
              style={{ backgroundColor: 'rgba(11, 20, 14, 0.86)' }}
            >
              <span className="font-semibold text-[#dfca92]">
                {hud.climbSurfaceLabel ?? 'Climbing'}
              </span>
              <span className="font-mono-num text-[#b8c4b0]">
                {hud.elevationAboveGround.toFixed(1)}m
              </span>
              {hud.dropAmbushTarget ? (
                <span
                  className={`${
                    hud.canDropAmbush ? 'text-[#f5d57a]' : 'text-[#e59a6e]'
                  } font-semibold border-l border-[#b69a60]/25 pl-2.5`}
                >
                  {hud.canDropAmbush
                    ? `Click / C: Drop-Ambush ${hud.dropAmbushTarget.name} (${hud.dropAmbushTarget.multiplier.toFixed(1)}x DMG)`
                    : isOverfed
                      ? `Overfed — digest or [R] Purge for Drop-Ambush`
                      : `Rest to recover stamina for Drop-Ambush`}
                </span>
              ) : hud.safeFromPredatorLabel ? (
                <span
                  data-testid="safe-perch-indicator"
                  className="text-[#8fe0a4] font-medium border-l border-[#b69a60]/25 pl-2.5"
                >
                  Out of reach · {hud.safeFromPredatorLabel} cannot climb here
                </span>
              ) : (
                <>
                  {hud.isRestingOnBranch && (
                    <span className="text-[#94cfa0] font-medium">Resting</span>
                  )}
                  <span className="hidden md:inline text-[#a8af9d] border-l border-[#b69a60]/25 pl-2.5">
                    W/S Climb · A/D Wrap · Shift Fast · C / Space Drop
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
