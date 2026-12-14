import React from 'react';

interface KeyCapProps {
  children: React.ReactNode;
  wide?: boolean;
  compact?: boolean;
}

const KeyCap: React.FC<KeyCapProps> = ({ children, wide = false, compact = false }) => (
  <span
    className={`inline-flex items-center justify-center select-none font-sans font-semibold text-[#ede6d0] rounded-[4px] border border-[#a9976b]/85 shadow-[inset_0_1px_0_rgba(240,224,176,0.18),0_2px_6px_rgba(0,0,0,0.5)] ${
      compact
        ? 'w-[21px] h-[20px] text-[10px] leading-none'
        : wide
          ? 'px-2.5 h-[28px] min-w-[46px] text-[11px] tracking-[0.05em]'
          : 'w-[28px] h-[28px] text-[12px]'
    }`}
    style={{
      background: 'linear-gradient(180deg, rgba(24, 38, 31, 0.96) 0%, rgba(13, 23, 18, 0.98) 100%)',
    }}
  >
    {children}
  </span>
);

const SectionDivider: React.FC = () => (
  <div
    className="hidden xl:block w-px h-[46px] shrink-0 mx-0.5"
    style={{
      background:
        'linear-gradient(180deg, transparent 0%, rgba(154, 136, 94, 0.42) 22%, rgba(154, 136, 94, 0.42) 78%, transparent 100%)',
    }}
    aria-hidden="true"
  />
);

export const TitleControlsBar: React.FC = () => {
  return (
    <div
      data-testid="title-controls-bar"
      className="pointer-events-auto relative w-full max-w-[1360px] mx-auto select-none pt-3"
      aria-label="Serpent: Wild Dominion Controls"
    >
      {/* Top-Left Medallion + Beveled "SERPENT: WILD DOMINION • CONTROLS" Header Tab */}
      <div className="relative z-20 flex items-end -mb-[2px]">
        {/* Circular Antique-Bronze Serpent Crest Medallion */}
        <div
          className="relative z-30 -mr-4 -mb-2 ml-2 w-[44px] h-[44px] sm:w-[48px] sm:h-[48px] rounded-full flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-[0_4px_10px_rgba(0,0,0,0.7)]">
            <defs>
              <linearGradient id="crestBronze" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#c4b282" />
                <stop offset="50%" stopColor="#86754e" />
                <stop offset="100%" stopColor="#584b31" />
              </linearGradient>
              <radialGradient id="crestInner" cx="50%" cy="42%" r="58%">
                <stop offset="0%" stopColor="#264734" />
                <stop offset="70%" stopColor="#14291e" />
                <stop offset="100%" stopColor="#0c1912" />
              </radialGradient>
            </defs>
            {/* Cardinal medallion points */}
            <polygon points="32,1 36,9 28,9" fill="url(#crestBronze)" />
            <polygon points="32,63 36,55 28,55" fill="url(#crestBronze)" />
            <polygon points="1,32 9,28 9,36" fill="url(#crestBronze)" />
            <polygon points="63,32 55,28 55,36" fill="url(#crestBronze)" />
            {/* Outer bronze ring */}
            <circle cx="32" cy="32" r="25" fill="url(#crestInner)" stroke="url(#crestBronze)" strokeWidth="3.5" />
            <circle cx="32" cy="32" r="21" fill="none" stroke="#c8b584" strokeWidth="0.9" strokeOpacity="0.55" />
            {/* Coiled S-serpent crest */}
            <path
              d="M39 20 C35 15, 25 16, 24 22 C23 28, 39 29, 39 37 C39 44, 27 47, 22 42"
              fill="none"
              stroke="#dcd0a8"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <path
              d="M39 20 C35 15, 25 16, 24 22 C23 28, 39 29, 39 37 C39 44, 27 47, 22 42"
              fill="none"
              stroke="#8c9d6e"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="2 3"
            />
            {/* Serpent head & tongue */}
            <ellipse cx="40.5" cy="20.5" rx="4.5" ry="3" transform="rotate(-14 40.5 20.5)" fill="#e6dab2" />
            <circle cx="41.5" cy="19.8" r="0.9" fill="#101a13" />
            <path d="M44.5 20.5 L48 19.5 M46.5 20 L48.5 22" stroke="#d9a552" strokeWidth="1" strokeLinecap="round" />
          </svg>
        </div>

        {/* Angled Bronze-Trimmed Title Tab */}
        <div
          className="relative pl-6 pr-9 py-1.5 rounded-tl-[6px] border-t-2 border-l border-[#99885c]/80 shadow-[0_-2px_12px_rgba(0,0,0,0.45)]"
          style={{
            background: 'linear-gradient(180deg, #1b2c23 0%, #111e18 100%)',
            clipPath: 'polygon(0 0, calc(100% - 22px) 0, 100% 100%, 0 100%)',
          }}
        >
          <span className="font-sans text-[11px] sm:text-[13px] font-semibold tracking-[0.09em] text-[#e1d9bf] uppercase whitespace-nowrap">
            SERPENT: WILD DOMINION{' '}
            <span className="text-[#c5ad70] mx-1">&bull;</span> CONTROLS
          </span>
        </div>
      </div>

      {/* Main Dark Emerald-Obsidian Ornate Panel */}
      <div
        className="relative rounded-b-[12px] rounded-tr-[10px] border-2 border-[#7b6c48]/80 shadow-[0_14px_36px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(220,200,145,0.2)] px-3 py-3 sm:px-5 sm:py-3.5"
        style={{
          background:
            'linear-gradient(180deg, rgba(18, 33, 27, 0.96) 0%, rgba(12, 23, 19, 0.98) 58%, rgba(9, 18, 14, 0.99) 100%)',
        }}
      >
        {/* Top-Center Intertwined Bronze Serpent Knot Ornament */}
        <svg
          viewBox="0 0 130 24"
          className="pointer-events-none hidden md:block absolute -top-[11px] left-1/2 -translate-x-1/2 w-[112px] h-[22px] z-20 drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="knotBronze" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c7b585" />
              <stop offset="55%" stopColor="#86754e" />
              <stop offset="100%" stopColor="#4f432b" />
            </linearGradient>
          </defs>
          {/* Braided figure-8 Celtic serpent knot */}
          <path
            d="M8 12 C28 12, 34 4, 48 4 C60 4, 64 19, 78 19 C90 19, 98 12, 122 12"
            fill="none"
            stroke="#101a15"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M8 12 C28 12, 34 4, 48 4 C60 4, 64 19, 78 19 C90 19, 98 12, 122 12"
            fill="none"
            stroke="url(#knotBronze)"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M22 12 C34 12, 40 19, 52 19 C64 19, 68 4, 82 4 C94 4, 100 12, 112 12"
            fill="none"
            stroke="#101a15"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M22 12 C34 12, 40 19, 52 19 C64 19, 68 4, 82 4 C94 4, 100 12, 112 12"
            fill="none"
            stroke="url(#knotBronze)"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
        </svg>

        {/* Top-Right Draped Bronze Serpent Accent (clean, no watermark) */}
        <svg
          viewBox="0 0 180 28"
          className="pointer-events-none hidden lg:block absolute -top-[12px] right-4 w-[160px] h-[26px] z-20 drop-shadow-[0_3px_6px_rgba(0,0,0,0.7)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="drapedSnake" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9c936d" />
              <stop offset="50%" stopColor="#5d583d" />
              <stop offset="100%" stopColor="#2e2d20" />
            </linearGradient>
          </defs>
          <path
            d="M6 12 C28 2, 44 22, 74 22 C104 22, 122 5, 152 6 C164 6, 172 10, 176 15"
            fill="none"
            stroke="#0e1712"
            strokeWidth="10.5"
            strokeLinecap="round"
          />
          <path
            d="M6 12 C28 2, 44 22, 74 22 C104 22, 122 5, 152 6 C164 6, 172 10, 176 15"
            fill="none"
            stroke="url(#drapedSnake)"
            strokeWidth="7.2"
            strokeLinecap="round"
          />
          {/* Subtle scale ridges along serpent back */}
          <path
            d="M16 10 C34 7, 48 20, 74 20 C102 20, 122 7, 152 7"
            fill="none"
            stroke="#c9bc8f"
            strokeWidth="1.6"
            strokeDasharray="3 5"
            strokeOpacity="0.65"
            strokeLinecap="round"
          />
        </svg>

        {/* Subtle Inner Corner Vine Filigree */}
        <svg
          viewBox="0 0 36 36"
          className="pointer-events-none absolute top-1 left-1 w-7 h-7 opacity-40"
          aria-hidden="true"
        >
          <path d="M2 30 C2 14, 10 4, 28 3 M5 20 C8 12, 14 8, 22 7" fill="none" stroke="#9e8c5e" strokeWidth="1.2" />
        </svg>
        <svg
          viewBox="0 0 36 36"
          className="pointer-events-none absolute top-1 right-1 w-7 h-7 opacity-40 -scale-x-100"
          aria-hidden="true"
        >
          <path d="M2 30 C2 14, 10 4, 28 3 M5 20 C8 12, 14 8, 22 7" fill="none" stroke="#9e8c5e" strokeWidth="1.2" />
        </svg>

        {/* All 11 Controls in 4 Clean Sections Matching the Reference */}
        <div className="relative z-10 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 xl:flex xl:items-center xl:justify-between gap-y-3 gap-x-2 xl:gap-x-1 px-1">
          {/* 1. MOVE & CLIMB (W over A S D — fixed typo!) */}
          <div className="flex flex-col items-center justify-between gap-1.5 min-w-0 xl:px-1">
            <div className="flex flex-col items-center gap-[3px] h-[44px] justify-center">
              <KeyCap compact>W</KeyCap>
              <div className="flex items-center gap-[3px]">
                <KeyCap compact>A</KeyCap>
                <KeyCap compact>S</KeyCap>
                <KeyCap compact>D</KeyCap>
              </div>
            </div>
            <span className="text-[9.5px] sm:text-[10.5px] font-medium tracking-[0.07em] text-[#d8d3c1] uppercase whitespace-nowrap">
              Move &amp; Climb
            </span>
          </div>

          {/* 2. SPRINT / DISMOUNT */}
          <div className="flex flex-col items-center justify-between gap-1.5 min-w-0 xl:px-1">
            <div className="flex items-center justify-center gap-1 h-[44px]">
              <KeyCap wide>SHIFT</KeyCap>
              <span className="text-[10px] font-medium text-[#b5aa88]">/</span>
              <KeyCap wide>SPACE</KeyCap>
            </div>
            <span className="text-[9.5px] sm:text-[10.5px] font-medium tracking-[0.07em] text-[#d8d3c1] uppercase whitespace-nowrap">
              Sprint / Dismount
            </span>
          </div>

          {/* 3. STEALTH SLITHER */}
          <div className="flex flex-col items-center justify-between gap-1.5 min-w-0 xl:px-1">
            <div className="flex items-center justify-center gap-1 h-[44px]">
              <KeyCap wide>CTRL</KeyCap>
              <span className="text-[10px] font-medium text-[#b5aa88]">/</span>
              <KeyCap>Z</KeyCap>
            </div>
            <span className="text-[9.5px] sm:text-[10.5px] font-medium tracking-[0.07em] text-[#d8d3c1] uppercase whitespace-nowrap">
              Stealth Slither
            </span>
          </div>

          <SectionDivider />

          {/* 4. STRIKE (LMB / F) */}
          <div className="flex flex-col items-center justify-between gap-1.5 min-w-0 xl:px-1">
            <div className="flex items-center justify-center gap-1.5 h-[44px]">
              <KeyCap wide>LMB</KeyCap>
              <span className="text-xs font-medium text-[#b5aa88]">/</span>
              <KeyCap>F</KeyCap>
            </div>
            <span className="text-[9.5px] sm:text-[10.5px] font-medium tracking-[0.07em] text-[#d8d3c1] uppercase whitespace-nowrap">
              Strike
            </span>
          </div>

          {/* 5. SCENT VISION (V + Glowing Emerald & Amber Serpent Eye) */}
          <div className="flex flex-col items-center justify-between gap-1.5 min-w-0 xl:px-1">
            <div className="flex items-center justify-center gap-2 h-[44px]">
              <KeyCap>V</KeyCap>
              <svg
                viewBox="0 0 54 32"
                className="w-[46px] h-[28px] shrink-0 drop-shadow-[0_0_8px_rgba(94,218,132,0.5)]"
                aria-hidden="true"
              >
                <defs>
                  <radialGradient id="serpentEyeIris" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#ffe580" />
                    <stop offset="55%" stopColor="#e68a24" />
                    <stop offset="100%" stopColor="#7a2c0c" />
                  </radialGradient>
                </defs>
                {/* Emerald outer scent aura */}
                <path
                  d="M3 16 C12 4, 42 4, 51 16 C42 28, 12 28, 3 16 Z"
                  fill="#173822"
                  stroke="#74e08a"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                {/* Golden-amber reptilian iris */}
                <circle cx="27" cy="16" r="9.5" fill="url(#serpentEyeIris)" stroke="#422209" strokeWidth="1" />
                {/* Vertical slit pupil */}
                <ellipse cx="27" cy="16" rx="2.1" ry="8.4" fill="#0d0c09" />
                {/* Gloss specular highlight */}
                <circle cx="23.5" cy="12" r="1.6" fill="#fff7d6" opacity="0.85" />
              </svg>
            </div>
            <span className="text-[9.5px] sm:text-[10.5px] font-medium tracking-[0.07em] text-[#d8d3c1] uppercase whitespace-nowrap">
              Scent Vision
            </span>
          </div>

          {/* 6. CLIMB / DROP-AMBUSH (C + Serpent Coiled Around Jungle Branch) */}
          <div className="flex flex-col items-center justify-between gap-1.5 min-w-0 xl:px-1">
            <div className="flex items-center justify-center gap-1.5 h-[44px]">
              <KeyCap>C</KeyCap>
              <svg viewBox="0 0 44 44" className="w-[38px] h-[38px] shrink-0" aria-hidden="true">
                {/* Diagonal wooden branch */}
                <path
                  d="M7 38 L37 7"
                  stroke="#7a5b39"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
                <path
                  d="M7 38 L37 7"
                  stroke="#a47f54"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                {/* Little sprouting jungle leaves */}
                <path d="M31 24 C36 22, 39 24, 40 28 C35 28, 32 27, 31 24 Z" fill="#6ca852" />
                <path d="M34 15 C38 12, 41 13, 41 16 C38 17, 35 17, 34 15 Z" fill="#7ab85d" />
                {/* Emerald snake coiling around the branch */}
                <path
                  d="M12 31 C16 26, 26 33, 27 26 C28 19, 16 21, 18 13 C19 8, 27 8, 30 12"
                  fill="none"
                  stroke="#142b1a"
                  strokeWidth="6.4"
                  strokeLinecap="round"
                />
                <path
                  d="M12 31 C16 26, 26 33, 27 26 C28 19, 16 21, 18 13 C19 8, 27 8, 30 12"
                  fill="none"
                  stroke="#69a853"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
                <path
                  d="M12 31 C16 26, 26 33, 27 26 C28 19, 16 21, 18 13 C19 8, 27 8, 30 12"
                  fill="none"
                  stroke="#b8de8e"
                  strokeWidth="1.3"
                  strokeDasharray="2 4"
                  strokeLinecap="round"
                />
                {/* Serpent head perched high */}
                <ellipse cx="31" cy="12.5" rx="3.8" ry="2.4" transform="rotate(28 31 12.5)" fill="#85c468" />
                <circle cx="32.2" cy="12" r="0.8" fill="#101811" />
              </svg>
            </div>
            <span className="text-[9.5px] sm:text-[10.5px] font-medium tracking-[0.07em] text-[#d8d3c1] uppercase whitespace-nowrap">
              Climb / Drop-Ambush
            </span>
          </div>

          {/* 7. FEED (E + Open-Jawed Striking Serpent Head with Fangs) */}
          <div className="flex flex-col items-center justify-between gap-1.5 min-w-0 xl:px-1">
            <div className="flex items-center justify-center gap-1.5 h-[44px]">
              <KeyCap>E</KeyCap>
              <svg viewBox="0 0 46 42" className="w-[40px] h-[38px] shrink-0" aria-hidden="true">
                {/* Dark mouth interior */}
                <path d="M12 18 L34 11 L30 33 L12 24 Z" fill="#233d28" />
                {/* Upper scaly viper snout */}
                <path
                  d="M6 17 C10 10, 22 6, 36 7 C39 7.5, 40 11, 35 14 L22 18 L12 20 Z"
                  fill="#b5a277"
                  stroke="#282317"
                  strokeWidth="1.2"
                />
                {/* Lower jaw */}
                <path
                  d="M11 23 L24 27 L34 34 C33 37, 29 38, 24 36 L10 28 Z"
                  fill="#9b8962"
                  stroke="#282317"
                  strokeWidth="1.2"
                />
                {/* Upper sharp fangs */}
                <polygon points="34,13 31,21 30,14" fill="#f6f1e2" />
                <polygon points="27,15 25,20 24,16" fill="#ebe5d3" />
                {/* Lower fangs */}
                <polygon points="31,32 29,26 27,31" fill="#f0ead8" />
                <polygon points="24,29 23,25 21,28" fill="#e6dfc9" />
                {/* Glowing amber eye */}
                <ellipse cx="22" cy="11.5" rx="2.6" ry="1.8" fill="#e8a43a" stroke="#241a0d" strokeWidth="0.8" />
                <line x1="22" y1="10" x2="22" y2="13" stroke="#141008" strokeWidth="0.9" />
              </svg>
            </div>
            <span className="text-[9.5px] sm:text-[10.5px] font-medium tracking-[0.07em] text-[#d8d3c1] uppercase whitespace-nowrap">
              Feed
            </span>
          </div>

          {/* 8. EVOLVE (TAB + Luminous Emerald Evolution Spiral) */}
          <div className="flex flex-col items-center justify-between gap-1.5 min-w-0 xl:px-1">
            <div className="flex items-center justify-center gap-1.5 h-[44px]">
              <KeyCap wide>TAB</KeyCap>
              <svg
                viewBox="0 0 44 44"
                className="w-[38px] h-[38px] shrink-0 drop-shadow-[0_0_8px_rgba(104,232,146,0.55)]"
                aria-hidden="true"
              >
                {/* Outer cycle arrows */}
                <path
                  d="M22 6 A16 16 0 0 1 37 18"
                  fill="none"
                  stroke="#82ea9f"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <polygon points="39,20 38.5,13.5 33,17.5" fill="#9cf5b5" />
                <path
                  d="M36 28 A16 16 0 0 1 11 33"
                  fill="none"
                  stroke="#5bc97c"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <polygon points="9,31 15,31.5 11.5,36.5" fill="#7be098" />
                <path
                  d="M7 22 A16 16 0 0 1 17 7"
                  fill="none"
                  stroke="#6cd98c"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                {/* Inner glowing organic spiral */}
                <path
                  d="M22 22 C24 19, 27 21, 26 24 C25 28, 18 28, 17 23 C16 17, 24 14, 29 19 C32 23, 30 30, 23 31"
                  fill="none"
                  stroke="#b6f7c8"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <span className="text-[9.5px] sm:text-[10.5px] font-medium tracking-[0.07em] text-[#d8d3c1] uppercase whitespace-nowrap">
              Evolve
            </span>
          </div>

          <SectionDivider />

          {/* 9. LOCK TARGET */}
          <div className="flex flex-col items-center justify-between gap-1.5 min-w-0 xl:px-1">
            <div className="flex items-center justify-center h-[44px]">
              <KeyCap>Q</KeyCap>
            </div>
            <span className="text-[9.5px] sm:text-[10.5px] font-medium tracking-[0.07em] text-[#d8d3c1] uppercase whitespace-nowrap">
              Lock Target
            </span>
          </div>

          <SectionDivider />

          {/* 10. MUTE */}
          <div className="flex flex-col items-center justify-between gap-1.5 min-w-0 xl:px-1">
            <div className="flex items-center justify-center h-[44px]">
              <KeyCap>M</KeyCap>
            </div>
            <span className="text-[9.5px] sm:text-[10.5px] font-medium tracking-[0.07em] text-[#d8d3c1] uppercase whitespace-nowrap">
              Mute
            </span>
          </div>

          {/* 11. PAUSE */}
          <div className="flex flex-col items-center justify-between gap-1.5 min-w-0 xl:px-1">
            <div className="flex items-center justify-center h-[44px]">
              <KeyCap wide>ESC</KeyCap>
            </div>
            <span className="text-[9.5px] sm:text-[10.5px] font-medium tracking-[0.07em] text-[#d8d3c1] uppercase whitespace-nowrap">
              Pause
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
