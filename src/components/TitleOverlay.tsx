import React from 'react';
import { TitleControlsBar } from './TitleControlsBar';

interface TitleOverlayProps {
  bestLevel: number;
  equippedTitle: string | null;
  achievementsUnlocked: number;
  achievementsTotal: number;
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
  onOpenAchievements: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  bestLevel,
  equippedTitle,
  achievementsUnlocked,
  achievementsTotal,
  muted,
  onStart,
  onToggleMute,
  onOpenAchievements,
}) => {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between">
      {/* Measured calm negative-space left scrim so 3D sunlit jungle & temple shine on the right */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(102deg, rgba(7, 14, 10, 0.84) 0%, rgba(7, 14, 10, 0.56) 36%, rgba(7, 14, 10, 0.14) 68%, rgba(7, 14, 10, 0.0) 100%)',
        }}
      />

      {/* Top utility bar: quiet achievements & audio controls */}
      <div className="relative z-10 flex items-center justify-end gap-2 px-6 pt-5 sm:px-10 sm:pt-7">
        <button
          type="button"
          data-testid="title-achievements-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenAchievements();
          }}
          aria-label="Open Wildlife Achievements"
          className="pointer-events-auto flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#e6dfc8] bg-[#0d1811]/80 border border-[#b69a60]/30 hover:border-[#d6ba78]/70 hover:text-white transition-colors rounded-sm whitespace-nowrap cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-[#d6ba78] stroke-[1.8]" aria-hidden="true">
            <path d="M8 21h8M12 17v4M6 4h12v5a6 6 0 01-12 0V4z" />
            <path d="M6 6H3v2a3 3 0 003 3M18 6h3v2a3 3 0 01-3 3" />
          </svg>
          <span>Achievements</span>
          {achievementsUnlocked > 0 && (
            <span className="font-mono-num text-[#d6ba78]">
              {achievementsUnlocked}/{achievementsTotal}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#e6dfc8] bg-[#0d1811]/80 border border-[#b69a60]/30 hover:border-[#d6ba78]/70 hover:text-white transition-colors rounded-sm whitespace-nowrap"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-[1.8]">
            {muted ? (
              <>
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M22 9l-6 6M16 9l6 6" />
              </>
            ) : (
              <>
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.5 8.5a5 5 0 010 7" />
                <path d="M18.8 5.5a9 9 0 010 13" />
              </>
            )}
          </svg>
          <span>{muted ? 'Audio Off' : 'Audio On'}</span>
        </button>
      </div>

      {/* Main Title Lockup anchored cleanly in the calm left third */}
      <div className="relative z-10 px-6 sm:px-12 md:px-16 max-w-xl">
        {/* Bespoke inline SVG Serpent Crest + Title Emblem */}
        <svg
          viewBox="0 0 460 156"
          className="w-full max-w-[300px] sm:max-w-[440px] h-auto mb-3 sm:mb-5 drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)]"
          role="img"
          aria-label="Serpent: Wild Dominion"
        >
          {/* Coiled botanical bronze crest mark */}
          <g transform="translate(2, 6)">
            <path
              d="M28 42 C10 42, 6 24, 18 14 C30 4, 52 12, 48 26 C44 38, 22 36, 22 25 C22 18, 32 16, 36 22"
              fill="none"
              stroke="#d4b46a"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <polygon points="36,18 45,21 37,26" fill="#e8cf8e" />
            <circle cx="38" cy="21" r="1.2" fill="#101812" />
            <line x1="60" y1="26" x2="156" y2="26" stroke="#b69a60" strokeWidth="1" strokeOpacity="0.65" />
            <polygon points="160,26 165,22 170,26 165,30" fill="#d4b46a" fillOpacity="0.85" />
          </g>

          {/* Primary Display Wordmark */}
          <text
            x="2"
            y="102"
            fill="#f5f0e2"
            stroke="#08110b"
            strokeWidth="5"
            style={{
              fontFamily: 'Cinzel, Georgia, serif',
              fontSize: '64px',
              fontWeight: 800,
              letterSpacing: '0.09em',
              paintOrder: 'stroke fill',
            }}
          >
            SERPENT
          </text>

          {/* Subtitle Lockup */}
          <text
            x="6"
            y="138"
            fill="#d6ba78"
            stroke="#08110b"
            strokeWidth="3"
            style={{
              fontFamily: 'Cinzel, Georgia, serif',
              fontSize: '22px',
              fontWeight: 600,
              letterSpacing: '0.28em',
              paintOrder: 'stroke fill',
            }}
          >
            WILD DOMINION
          </text>
        </svg>

        <p className="text-sm sm:text-[15px] leading-relaxed text-[#d7d5c8] max-w-sm sm:max-w-md mb-6 sm:mb-7 hud-text-shadow">
          Hunt, grow, and evolve across a living open-world ecosystem of jungles, rivers, marshes, dunes, and highland cliffs.
        </p>

        <div className="flex flex-wrap items-center gap-4 sm:gap-5">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="pointer-events-auto min-h-[48px] px-7 sm:px-8 py-3.5 bg-[#c9a350] hover:bg-[#dcb968] active:scale-[0.99] text-[#0c140e] font-display font-bold text-sm sm:text-base tracking-[0.14em] uppercase rounded-sm shadow-[0_6px_24px_rgba(0,0,0,0.5)] transition-all cursor-pointer whitespace-nowrap"
          >
            Enter the Wild
          </button>

          {(equippedTitle || bestLevel > 1 || achievementsUnlocked > 0) && (
            <div
              data-testid="title-progress-meta"
              className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#cfc8b4] hud-text-shadow"
            >
              {equippedTitle && (
                <span className="text-[#e6cf8e] font-semibold tracking-wide">
                  {equippedTitle}
                </span>
              )}
              {bestLevel > 1 && (
                <span className="font-mono-num">
                  {equippedTitle ? '· ' : ''}Best Level {bestLevel}
                </span>
              )}
              {achievementsUnlocked > 0 && (
                <span className="font-mono-num">
                  {equippedTitle || bestLevel > 1 ? '· ' : ''}
                  {achievementsUnlocked}/{achievementsTotal} Milestones
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Desktop: Full Illustrated Controls Bar · Mobile: Clean Single-Line Touch Hint */}
      <div className="relative z-10 px-5 pb-6 sm:px-8 sm:pb-6">
        <div className="hidden md:block">
          <TitleControlsBar />
        </div>
        <div
          data-testid="mobile-title-hint"
          className="md:hidden text-center text-xs tracking-wide text-[#d9d2be] hud-text-shadow"
        >
          Left thumb move · Right thumb strike · Drag screen to look
        </div>
      </div>
    </div>
  );
};
