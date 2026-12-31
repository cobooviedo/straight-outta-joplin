import type { TraversalModeId } from './types';

/**
 * Clean cel-shaded graphic-novel SVG filters (Crazy Taxi / Jet Set Radio vibe).
 * Designed to keep skies naturally blue and asphalt clean — ZERO murky red/brown splotches.
 */
export function createCartoonFilterDefs(): string {
  return `
  <svg width="0" height="0" style="position:absolute;pointer-events:none;" aria-hidden="true">
    <defs>
      <!-- Cartoon Classic: bright vibrant cel look with gentle ink-edge crispness -->
      <filter id="filter-cartoon-classic" color-interpolation-filters="sRGB" x="0%" y="0%" width="100%" height="100%">
        <!-- Vibrance + tiny sunny warmth without muddying blues -->
        <feColorMatrix
          type="matrix"
          in="SourceGraphic"
          values="
            1.04 0.01 0    0 0.01
            0    1.03 0.01 0 0.005
            0    0    1.06 0 0.01
            0    0    0    1 0"
          result="warm"
        />
        <feColorMatrix type="saturate" values="1.32" in="warm" result="vibrant"/>
        <!-- Soft luminance-only edge hint -->
        <feGaussianBlur in="SourceGraphic" stdDeviation="0.65" result="blur"/>
        <feConvolveMatrix
          in="blur"
          order="3"
          kernelMatrix="0 -1 0 -1 4 -1 0 -1 0"
          divisor="1"
          bias="0"
          preserveAlpha="true"
          result="lap"
        />
        <feColorMatrix
          type="matrix"
          in="lap"
          values="
            0.299 0.587 0.114 0 0
            0.299 0.587 0.114 0 0
            0.299 0.587 0.114 0 0
            0     0     0     1 0"
          result="edgeLuma"
        />
        <!-- Clamp gently so flat skies stay 100% spotless white in the multiply mask -->
        <feComponentTransfer in="edgeLuma" result="edgeSoft">
          <feFuncR type="linear" slope="-1.35" intercept="1.08"/>
          <feFuncG type="linear" slope="-1.35" intercept="1.08"/>
          <feFuncB type="linear" slope="-1.35" intercept="1.08"/>
        </feComponentTransfer>
        <feComponentTransfer in="edgeSoft" result="edgeClamp">
          <feFuncR type="table" tableValues="0.58 0.72 0.90 1 1 1"/>
          <feFuncG type="table" tableValues="0.58 0.72 0.90 1 1 1"/>
          <feFuncB type="table" tableValues="0.62 0.76 0.92 1 1 1"/>
        </feComponentTransfer>
        <feBlend mode="multiply" in="vibrant" in2="edgeClamp"/>
      </filter>

      <!-- Heavy Comic Ink: crisp dark outlines + clean 8-step cel shading -->
      <filter id="filter-heavy-comic" color-interpolation-filters="sRGB" x="0%" y="0%" width="100%" height="100%">
        <feColorMatrix type="saturate" values="1.48" in="SourceGraphic" result="sat"/>
        <!-- Smooth 8-step tonal quantization preserves hues cleanly -->
        <feComponentTransfer in="sat" result="cel">
          <feFuncR type="table" tableValues="0.04 0.15 0.28 0.42 0.56 0.70 0.85 1"/>
          <feFuncG type="table" tableValues="0.04 0.15 0.28 0.42 0.56 0.70 0.85 1"/>
          <feFuncB type="table" tableValues="0.05 0.17 0.30 0.44 0.58 0.72 0.86 1"/>
        </feComponentTransfer>
        <!-- Crisp luminance ink lines (never turns sky dark) -->
        <feGaussianBlur in="SourceGraphic" stdDeviation="0.5" result="blur"/>
        <feConvolveMatrix
          in="blur"
          order="3"
          kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1"
          preserveAlpha="true"
          result="lap"
        />
        <feColorMatrix
          type="matrix"
          in="lap"
          values="
            0.299 0.587 0.114 0 0
            0.299 0.587 0.114 0 0
            0.299 0.587 0.114 0 0
            0     0     0     1 0"
          result="edgeLuma"
        />
        <feComponentTransfer in="edgeLuma" result="inkInv">
          <feFuncR type="linear" slope="-2.4" intercept="1.24"/>
          <feFuncG type="linear" slope="-2.4" intercept="1.24"/>
          <feFuncB type="linear" slope="-2.4" intercept="1.24"/>
        </feComponentTransfer>
        <feComponentTransfer in="inkInv" result="inkCrisp">
          <feFuncR type="table" tableValues="0.14 0.38 0.88 1 1 1"/>
          <feFuncG type="table" tableValues="0.14 0.38 0.88 1 1 1"/>
          <feFuncB type="table" tableValues="0.18 0.42 0.90 1 1 1"/>
        </feComponentTransfer>
        <feBlend mode="multiply" in="cel" in2="inkCrisp"/>
      </filter>
    </defs>
  </svg>`;
}

export function getModeIconSvg(mode: TraversalModeId): string {
  switch (mode) {
    case 'walk':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true">
        <circle cx="13" cy="4.5" r="2.2" fill="currentColor"/>
        <path d="M9.5 10.5l2.8-2 2.4 2.2 2.8 1.2M12.3 8.5l-1 5.2 3.4 2.8 1.2 4.5M11.3 13.7l-3.1 4.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      </svg>`;
    case 'scooter':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true">
        <circle cx="6.5" cy="18.5" r="2.3" stroke="currentColor" stroke-width="2" fill="none"/>
        <circle cx="18.5" cy="18.5" r="2.3" stroke="currentColor" stroke-width="2" fill="none"/>
        <path d="M8.8 18.5h7.4L14.2 6.5h-2.7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      </svg>`;
    case 'bike':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true">
        <circle cx="5.5" cy="17" r="3.4" stroke="currentColor" stroke-width="2" fill="none"/>
        <circle cx="18.5" cy="17" r="3.4" stroke="currentColor" stroke-width="2" fill="none"/>
        <path d="M5.5 17l4.6-6.5h5.2L18.5 17M10.1 10.5l2.6 6.5H5.5M15.3 10.5l-1.5-3.5h-2.2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      </svg>`;
    case 'van':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true">
        <path d="M3 16V9.5c0-1.4 1.1-2.5 2.5-2.5h9.2l4.1 4.2c.8.8 1.2 1.8 1.2 2.9V16H3z" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/>
        <path d="M13 4.5l4.8 1.2-3.3 2.5z" fill="currentColor"/>
        <circle cx="7.5" cy="17" r="2" fill="currentColor"/>
        <circle cx="16.5" cy="17" r="2" fill="currentColor"/>
      </svg>`;
  }
}

export function getUiIconSvg(
  name: 'map' | 'clock' | 'filter' | 'sound-on' | 'sound-off' | 'star' | 'compass' | 'rocket' | 'reset',
): string {
  switch (name) {
    case 'map':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6zM9 4v14M15 6v14" stroke="currentColor" stroke-width="2.1" fill="none" stroke-linejoin="round"/></svg>`;
    case 'clock':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2.2" fill="none"/><path d="M12 7v5.2l3.8 2.2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>`;
    case 'filter':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true"><circle cx="9.5" cy="10" r="5" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="14.5" cy="10" r="5" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="12" cy="14.8" r="5" stroke="currentColor" stroke-width="2" fill="none"/></svg>`;
    case 'sound-on':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true"><path d="M4 9.5h4l5-4v13l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" fill="none"/></svg>`;
    case 'sound-off':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true"><path d="M4 9.5h4l5-4v13l-5-4H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'star':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true"><path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.8-5.4 2.8 1-6.1-4.4-4.3 6.1-.9z" fill="currentColor" stroke="#111" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
    case 'compass':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2.2" fill="none"/><path d="M15.5 8.5l-2 5-5 2 2-5z" fill="currentColor"/></svg>`;
    case 'rocket':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true"><path d="M12 3c3.5 3.5 4.5 7.5 4.5 11.5h-9C7.5 10.5 8.5 6.5 12 3z" fill="currentColor"/><path d="M7.5 12.5l-3 3.5h3M16.5 12.5l3 3.5h-3M10 16l2 5 2-5" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/></svg>`;
    case 'reset':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true"><path d="M4 12a8 8 0 102.3-5.6L4 8.7M4 4v4.7h4.7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;
  }
}

export function getVehicleOverlaySvg(mode: TraversalModeId): string {
  switch (mode) {
    case 'walk':
      return `<div class="vehicle-ground-wrap">
        <svg class="vehicle-svg vehicle-walk" viewBox="0 0 1200 280" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
          <g class="walk-hand walk-hand-left">
            <path d="M145 290 L195 162 C210 128 260 126 276 160 L312 290 Z" fill="#3a86ff" stroke="#111111" stroke-width="8" stroke-linejoin="round"/>
            <ellipse cx="234" cy="156" rx="30" ry="22" fill="#f7c8a0" stroke="#111111" stroke-width="7"/>
          </g>
          <g class="walk-hand walk-hand-right">
            <path d="M888 290 L924 160 C940 126 990 128 1005 162 L1055 290 Z" fill="#3a86ff" stroke="#111111" stroke-width="8" stroke-linejoin="round"/>
            <ellipse cx="966" cy="156" rx="30" ry="22" fill="#f7c8a0" stroke="#111111" stroke-width="7"/>
          </g>
          <g class="walk-shoe">
            <path d="M518 288 C526 238 566 226 600 230 C636 234 672 246 680 288 Z" fill="#ff006e" stroke="#111111" stroke-width="8"/>
            <path d="M520 272 L678 272" stroke="#ffffff" stroke-width="9"/>
          </g>
        </svg>
      </div>`;

    case 'scooter':
      return `<div class="vehicle-ground-wrap">
        <svg class="vehicle-svg vehicle-scooter" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
          <defs>
            <linearGradient id="scooterMetal" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#8ecae6"/>
              <stop offset="50%" stop-color="#f1faff"/>
              <stop offset="100%" stop-color="#219ebc"/>
            </linearGradient>
          </defs>
          <g class="scooter-rig">
            <polygon points="532,324 566,262 634,262 668,324" fill="#ffbe0b" stroke="#111111" stroke-width="8" stroke-linejoin="round"/>
            <line x1="600" y1="270" x2="600" y2="322" stroke="#111111" stroke-width="5" stroke-dasharray="9 7"/>
            <rect x="578" y="88" width="44" height="190" rx="12" fill="url(#scooterMetal)" stroke="#111111" stroke-width="8"/>
            <rect x="564" y="198" width="72" height="24" rx="7" fill="#fb5607" stroke="#111111" stroke-width="6"/>
            <rect x="290" y="68" width="620" height="40" rx="16" fill="url(#scooterMetal)" stroke="#111111" stroke-width="8"/>
            <rect x="210" y="60" width="160" height="56" rx="20" fill="#00bbf9" stroke="#111111" stroke-width="8"/>
            <path d="M240 66 v44 M265 66 v44 M290 66 v44 M315 66 v44 M340 66 v44" stroke="#111111" stroke-width="5"/>
            <rect x="830" y="60" width="160" height="56" rx="20" fill="#00bbf9" stroke="#111111" stroke-width="8"/>
            <path d="M860 66 v44 M885 66 v44 M910 66 v44 M935 66 v44 M960 66 v44" stroke="#111111" stroke-width="5"/>
            <rect x="548" y="56" width="104" height="62" rx="14" fill="#ff006e" stroke="#111111" stroke-width="8"/>
            <text x="600" y="96" text-anchor="middle" fill="#ffbe0b" font-family="Impact, Arial Black, sans-serif" font-size="28" stroke="#111111" stroke-width="1.5">JPLN</text>
            <ellipse cx="304" cy="90" rx="46" ry="38" fill="#f7c8a0" stroke="#111111" stroke-width="8"/>
            <ellipse cx="896" cy="90" rx="46" ry="38" fill="#f7c8a0" stroke="#111111" stroke-width="8"/>
          </g>
        </svg>
      </div>`;

    case 'bike':
      return `<div class="vehicle-ground-wrap">
        <svg class="vehicle-svg vehicle-bike" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
          <defs>
            <linearGradient id="chromeBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#ffffff"/>
              <stop offset="48%" stop-color="#cbd5e1"/>
              <stop offset="100%" stop-color="#64748b"/>
            </linearGradient>
            <radialGradient id="brassBell" cx="38%" cy="32%" r="65%">
              <stop offset="0%" stop-color="#fff3b0"/>
              <stop offset="55%" stop-color="#ffbe0b"/>
              <stop offset="100%" stop-color="#d97706"/>
            </radialGradient>
          </defs>
          <g class="bike-rig">
            <path d="M442 230 Q600 192 758 230 L780 324 L420 324 Z" fill="rgba(166, 114, 52, 0.24)" stroke="#5c3a16" stroke-width="6"/>
            <path d="M442 230 L758 230 M430 272 L770 272 M505 218 L496 324 M600 212 L600 324 M695 218 L704 324" stroke="#5c3a16" stroke-width="4" opacity="0.68"/>
            <path d="M145 186 C230 132 342 82 496 92 L600 100 L704 92 C858 82 970 132 1055 186" fill="none" stroke="#111111" stroke-width="46" stroke-linecap="round"/>
            <path d="M145 186 C230 132 342 82 496 92 L600 100 L704 92 C858 82 970 132 1055 186" fill="none" stroke="url(#chromeBar)" stroke-width="32" stroke-linecap="round"/>
            <path d="M570 96 L630 96 L622 222 L578 222 Z" fill="url(#chromeBar)" stroke="#111111" stroke-width="8" stroke-linejoin="round"/>
            <circle cx="600" cy="126" r="13" fill="#ff006e" stroke="#111111" stroke-width="6"/>
            <path d="M358 118 C320 150 272 174 222 182" fill="none" stroke="#111111" stroke-width="13" stroke-linecap="round"/>
            <path d="M358 118 C320 150 272 174 222 182" fill="none" stroke="#e2e8f0" stroke-width="5" stroke-linecap="round"/>
            <path d="M842 118 C880 150 928 174 978 182" fill="none" stroke="#111111" stroke-width="13" stroke-linecap="round"/>
            <path d="M842 118 C880 150 928 174 978 182" fill="none" stroke="#e2e8f0" stroke-width="5" stroke-linecap="round"/>
            <path d="M135 192 C182 158 232 134 288 118" fill="none" stroke="#7f3f1d" stroke-width="44" stroke-linecap="round"/>
            <path d="M135 192 C182 158 232 134 288 118" fill="none" stroke="#a85729" stroke-width="30" stroke-linecap="round" stroke-dasharray="14 10"/>
            <path d="M1065 192 C1018 158 968 134 912 118" fill="none" stroke="#7f3f1d" stroke-width="44" stroke-linecap="round"/>
            <path d="M1065 192 C1018 158 968 134 912 118" fill="none" stroke="#a85729" stroke-width="30" stroke-linecap="round" stroke-dasharray="14 10"/>
            <g class="bike-bell" transform="translate(435 66)">
              <ellipse cx="0" cy="0" rx="34" ry="28" fill="url(#brassBell)" stroke="#111111" stroke-width="7"/>
              <ellipse cx="-10" cy="-9" rx="9" ry="5" fill="#ffffff" opacity="0.75"/>
              <circle cx="0" cy="-2" r="4.5" fill="#111111"/>
              <path d="M30 5 L50 13" stroke="#111111" stroke-width="7" stroke-linecap="round"/>
              <circle cx="51" cy="13" r="5.5" fill="#ff006e" stroke="#111111" stroke-width="3.5"/>
            </g>
            <ellipse cx="232" cy="144" rx="44" ry="35" fill="#f7c8a0" stroke="#111111" stroke-width="8"/>
            <ellipse cx="968" cy="144" rx="44" ry="35" fill="#f7c8a0" stroke="#111111" stroke-width="8"/>
          </g>
        </svg>
      </div>`;

    case 'van':
      return `<div class="van-cockpit">
        <!-- Top Roof Header & Tinted Sun-Visor Strip (edge-to-edge) -->
        <div class="van-roof-header">
          <div class="van-visor-strip"></div>
          <div class="van-mirror-mount">
            <svg class="van-mirror-svg" viewBox="0 0 280 185" aria-hidden="true">
              <rect x="130" y="0" width="20" height="22" rx="4" fill="#1f2937" stroke="#09090b" stroke-width="4"/>
              <rect x="58" y="16" width="164" height="44" rx="14" fill="#1e293b" stroke="#09090b" stroke-width="6"/>
              <rect x="68" y="24" width="144" height="28" rx="9" fill="#0f172a"/>
              <line x1="84" y1="30" x2="122" y2="48" stroke="rgba(0,245,212,0.35)" stroke-width="6" stroke-linecap="round"/>
              <line x1="112" y1="28" x2="138" y2="48" stroke="rgba(255,190,11,0.28)" stroke-width="4" stroke-linecap="round"/>
              <!-- Swaying fuzzy dice + daisy air freshener -->
              <g class="van-hanger" transform="translate(140 58)">
                <line x1="0" y1="0" x2="-14" y2="44" stroke="#111111" stroke-width="3"/>
                <line x1="0" y1="0" x2="16" y2="54" stroke="#111111" stroke-width="3"/>
                <!-- Fuzzy Pink Die -->
                <g transform="translate(-26 42) rotate(-10)">
                  <rect x="-15" y="-15" width="30" height="30" rx="7" fill="#ff006e" stroke="#111111" stroke-width="4"/>
                  <circle cx="-6" cy="-6" r="3" fill="#fffdf5"/>
                  <circle cx="6" cy="6" r="3" fill="#fffdf5"/>
                  <circle cx="0" cy="0" r="3" fill="#fffdf5"/>
                </g>
                <!-- Daisy Air Freshener -->
                <g transform="translate(18 68)">
                  <circle cx="0" cy="-12" r="7.5" fill="#ffffff" stroke="#111111" stroke-width="3"/>
                  <circle cx="11" cy="-3.5" r="7.5" fill="#ffffff" stroke="#111111" stroke-width="3"/>
                  <circle cx="7" cy="9.5" r="7.5" fill="#ffffff" stroke="#111111" stroke-width="3"/>
                  <circle cx="-7" cy="9.5" r="7.5" fill="#ffffff" stroke="#111111" stroke-width="3"/>
                  <circle cx="-11" cy="-3.5" r="7.5" fill="#ffffff" stroke="#111111" stroke-width="3"/>
                  <circle cx="0" cy="0" r="6.5" fill="#ffbe0b" stroke="#111111" stroke-width="3"/>
                </g>
              </g>
            </svg>
          </div>
        </div>

        <!-- Full-height Left & Right A-Pillars anchored cleanly to viewport corners -->
        <svg class="van-pillar van-pillar-left" viewBox="0 0 110 1000" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 0 L42 0 L108 1000 L0 1000 Z" fill="#1e2230" stroke="#09090b" stroke-width="6"/>
          <path d="M22 0 L34 0 L92 1000 L76 1000 Z" fill="#32384f" opacity="0.65"/>
          <path d="M0 190 L52 190" stroke="#ffbe0b" stroke-width="5" opacity="0.45"/>
        </svg>
        <svg class="van-pillar van-pillar-right" viewBox="0 0 110 1000" preserveAspectRatio="none" aria-hidden="true">
          <path d="M68 0 L110 0 L110 1000 L2 1000 Z" fill="#1e2230" stroke="#09090b" stroke-width="6"/>
          <path d="M76 0 L88 0 L34 1000 L18 1000 Z" fill="#32384f" opacity="0.65"/>
          <path d="M58 190 L110 190" stroke="#00f5d4" stroke-width="5" opacity="0.45"/>
        </svg>

        <!-- Low-Profile Bottom Dashboard + Silver Rocket Nosecone (70%+ open windshield!) -->
        <div class="van-dash-wrap">
          <svg class="van-dash-svg" viewBox="0 0 1600 340" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <defs>
              <radialGradient id="tieDye1" cx="24%" cy="54%" r="50%">
                <stop offset="0%" stop-color="#ffbe0b"/>
                <stop offset="30%" stop-color="#ff006e"/>
                <stop offset="62%" stop-color="#8338ec"/>
                <stop offset="100%" stop-color="#3a86ff"/>
              </radialGradient>
              <radialGradient id="tieDye2" cx="76%" cy="52%" r="44%">
                <stop offset="0%" stop-color="#00f5d4"/>
                <stop offset="36%" stop-color="#ffbe0b"/>
                <stop offset="72%" stop-color="#fb5607"/>
                <stop offset="100%" stop-color="rgba(131,56,236,0.18)"/>
              </radialGradient>
              <linearGradient id="rocketSilver" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#475569"/>
                <stop offset="28%" stop-color="#e2e8f0"/>
                <stop offset="50%" stop-color="#ffffff"/>
                <stop offset="72%" stop-color="#cbd5e1"/>
                <stop offset="100%" stop-color="#334155"/>
              </linearGradient>
            </defs>

            <g class="van-bounce-group">
              <!-- Silver Rocket Nosecone jutting over the low hood -->
              <g class="van-rocket-nose">
                <path d="M565 186 C680 144 920 144 1035 186 L1068 220 L532 220 Z" fill="#ff006e" stroke="#111111" stroke-width="7"/>
                <path d="M598 186 C695 156 905 156 1002 186" fill="none" stroke="#ffbe0b" stroke-width="8"/>
                <!-- Rocket fins -->
                <polygon points="732,174 684,186 708,118 756,144" fill="#ff006e" stroke="#111111" stroke-width="6" stroke-linejoin="round"/>
                <polygon points="868,174 916,186 892,118 844,144" fill="#ff006e" stroke="#111111" stroke-width="6" stroke-linejoin="round"/>
                <!-- Silver nose fuselage -->
                <path d="M735 178 C742 108 768 58 800 18 C832 58 858 108 865 178 Z" fill="url(#rocketSilver)" stroke="#111111" stroke-width="7" stroke-linejoin="round"/>
                <path d="M750 144 Q800 130 850 144" fill="none" stroke="#ff006e" stroke-width="13"/>
                <path d="M768 100 Q800 90 832 100" fill="none" stroke="#ffbe0b" stroke-width="10"/>
                <circle cx="800" cy="122" r="14" fill="#00f5d4" stroke="#111111" stroke-width="5"/>
                <ellipse cx="795" cy="117" rx="4.5" ry="3.2" fill="#ffffff" opacity="0.85"/>
                <line x1="800" y1="18" x2="800" y2="2" stroke="#111111" stroke-width="7" stroke-linecap="round"/>
                <circle cx="800" cy="4" r="5" fill="#ffbe0b" stroke="#111111" stroke-width="3"/>
              </g>

              <!-- Low Tie-Dye Dash Hull (spans edge-to-edge) -->
              <path d="M-20 212 C340 166 1260 166 1620 212 L1620 350 L-20 350 Z" fill="#181b28" stroke="#09090b" stroke-width="8"/>
              <path d="M-20 226 C340 182 1260 182 1620 226 L1620 350 L-20 350 Z" fill="url(#tieDye1)" stroke="#111111" stroke-width="7"/>
              <path d="M-20 226 C340 182 1260 182 1620 226 L1620 350 L-20 350 Z" fill="url(#tieDye2)" opacity="0.65"/>
              <path d="M-10 250 Q260 212 520 242 T1060 236 T1610 246" fill="none" stroke="#ffbe0b" stroke-width="7" opacity="0.85"/>
              <path d="M-10 274 Q320 302 640 258 T1260 272 T1610 262" fill="none" stroke="#00f5d4" stroke-width="5" opacity="0.82"/>

              <!-- Peace Sign Emblem (center dash) -->
              <g transform="translate(800 256)">
                <circle cx="0" cy="0" r="32" fill="#ffbe0b" stroke="#111111" stroke-width="6"/>
                <line x1="0" y1="-30" x2="0" y2="30" stroke="#111111" stroke-width="6"/>
                <line x1="0" y1="2" x2="-22" y2="22" stroke="#111111" stroke-width="6"/>
                <line x1="0" y1="2" x2="22" y2="22" stroke="#111111" stroke-width="6"/>
              </g>

              <!-- Route 66 Sticker (right-of-center) -->
              <g transform="translate(1032 252) rotate(-7)">
                <path d="M-22 -20 h44 v26 l-22 18 l-22 -18 z" fill="#ffffff" stroke="#111111" stroke-width="4.5"/>
                <text x="0" y="-5" text-anchor="middle" font-family="Arial Black, sans-serif" font-size="10" fill="#111111">US</text>
                <text x="0" y="12" text-anchor="middle" font-family="Impact, sans-serif" font-size="18" fill="#ff006e">66</text>
              </g>

              <!-- Lava Lamp glow ornament (right dash) -->
              <g transform="translate(1152 222)">
                <rect x="-15" y="10" width="30" height="20" rx="5" fill="#1e293b" stroke="#111111" stroke-width="4"/>
                <path d="M-11 10 L-6 -44 L6 -44 L11 10 Z" fill="#8338ec" stroke="#111111" stroke-width="4.5"/>
                <circle cx="-1" cy="-14" r="5" fill="#ffbe0b"/>
                <circle cx="3" cy="-29" r="4" fill="#00f5d4"/>
                <polygon points="-8,-44 8,-44 4,-54 -4,-54" fill="#1e293b" stroke="#111111" stroke-width="3.5"/>
              </g>

              <!-- Left Analog Speedometer + Steering Wheel (clear of bottom docks!) -->
              <g transform="translate(470 264)">
                <!-- Analog dial -->
                <circle cx="0" cy="-64" r="36" fill="#0f172a" stroke="#111111" stroke-width="6"/>
                <circle cx="0" cy="-64" r="28" fill="#1e293b" stroke="#00f5d4" stroke-width="2.5"/>
                <path d="M-19 -54 A22 22 0 1 1 19 -54" fill="none" stroke="#ffbe0b" stroke-width="4" stroke-dasharray="5 4"/>
                <line class="van-speed-needle" x1="0" y1="-64" x2="0" y2="-86" stroke="#ff006e" stroke-width="4.5" stroke-linecap="round"/>
                <circle cx="0" cy="-64" r="5.5" fill="#ffbe0b"/>
                <!-- Rotating Wheel -->
                <g class="van-wheel">
                  <circle cx="0" cy="40" r="88" fill="none" stroke="#111111" stroke-width="26"/>
                  <circle cx="0" cy="40" r="88" fill="none" stroke="#fb5607" stroke-width="14"/>
                  <line x1="-82" y1="40" x2="82" y2="40" stroke="#111111" stroke-width="20"/>
                  <line x1="-82" y1="40" x2="82" y2="40" stroke="#ffbe0b" stroke-width="10"/>
                  <line x1="0" y1="40" x2="0" y2="124" stroke="#111111" stroke-width="20"/>
                  <circle cx="0" cy="40" r="25" fill="#8338ec" stroke="#111111" stroke-width="7"/>
                  <circle cx="0" cy="40" r="10" fill="#00f5d4" stroke="#111111" stroke-width="4"/>
                </g>
              </g>
            </g>
          </svg>
        </div>
      </div>`;
  }
}
