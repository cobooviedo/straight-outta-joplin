import type { TraversalModeId } from './types';

/**
 * Procedural SVG filter definitions applied to the live Street View layer.
 * - #filter-cartoon-classic: Cel-shaded posterization + crisp dark ink outlines
 * - #filter-heavy-comic: Stronger posterization + heavier ink edges
 */
export function createCartoonFilterDefs(): string {
  return `
  <svg width="0" height="0" style="position:absolute;pointer-events:none;" aria-hidden="true">
    <defs>
      <filter id="filter-cartoon-classic" color-interpolation-filters="sRGB">
        <feColorMatrix type="saturate" values="1.48" in="SourceGraphic" result="sat"/>
        <feComponentTransfer in="sat" result="poster">
          <feFuncR type="discrete" tableValues="0.06 0.25 0.48 0.72 0.92 1"/>
          <feFuncG type="discrete" tableValues="0.06 0.25 0.48 0.72 0.92 1"/>
          <feFuncB type="discrete" tableValues="0.06 0.25 0.48 0.72 0.92 1"/>
        </feComponentTransfer>
        <feGaussianBlur in="SourceGraphic" stdDeviation="0.6" result="soft"/>
        <feConvolveMatrix
          in="soft"
          order="3"
          kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1"
          preserveAlpha="true"
          result="rawEdges"
        />
        <feColorMatrix
          type="matrix"
          in="rawEdges"
          values="
            0.3 0.3 0.3 0 0
            0.3 0.3 0.3 0 0
            0.3 0.3 0.3 0 0
            0   0   0   1 0"
          result="grayEdges"
        />
        <feComponentTransfer in="grayEdges" result="inkMask">
          <feFuncR type="discrete" tableValues="1 1 0 0"/>
          <feFuncG type="discrete" tableValues="1 1 0 0"/>
          <feFuncB type="discrete" tableValues="1 1 0 0"/>
        </feComponentTransfer>
        <feBlend mode="multiply" in="poster" in2="inkMask" result="inked"/>
      </filter>

      <filter id="filter-heavy-comic" color-interpolation-filters="sRGB">
        <feColorMatrix type="saturate" values="1.78" in="SourceGraphic" result="sat"/>
        <feComponentTransfer in="sat" result="poster">
          <feFuncR type="discrete" tableValues="0.04 0.32 0.66 0.96"/>
          <feFuncG type="discrete" tableValues="0.04 0.32 0.66 0.96"/>
          <feFuncB type="discrete" tableValues="0.04 0.32 0.66 0.96"/>
        </feComponentTransfer>
        <feGaussianBlur in="SourceGraphic" stdDeviation="0.4" result="soft"/>
        <feConvolveMatrix
          in="soft"
          order="3"
          kernelMatrix="-1.4 -1.4 -1.4 -1.4 11.2 -1.4 -1.4 -1.4 -1.4"
          preserveAlpha="true"
          result="rawEdges"
        />
        <feColorMatrix
          type="matrix"
          in="rawEdges"
          values="
            0.35 0.35 0.35 0 0
            0.35 0.35 0.35 0 0
            0.35 0.35 0.35 0 0
            0    0    0    1 0"
          result="grayEdges"
        />
        <feComponentTransfer in="grayEdges" result="inkMask">
          <feFuncR type="discrete" tableValues="1 0 0 0"/>
          <feFuncG type="discrete" tableValues="1 0 0 0"/>
          <feFuncB type="discrete" tableValues="1 0 0 0"/>
        </feComponentTransfer>
        <feBlend mode="multiply" in="poster" in2="inkMask" result="inked"/>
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

export function getUiIconSvg(name: 'map' | 'clock' | 'filter' | 'sound-on' | 'sound-off' | 'star' | 'compass' | 'rocket' | 'reset'): string {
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
      return `<svg class="vehicle-svg vehicle-walk" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <g class="walk-hand walk-hand-left">
          <path d="M120 430 L175 290 C192 252 246 250 264 286 L305 430 Z" fill="#3a86ff" stroke="#111111" stroke-width="8" stroke-linejoin="round"/>
          <ellipse cx="218" cy="282" rx="34" ry="26" fill="#f7c8a0" stroke="#111111" stroke-width="7"/>
          <path d="M196 290 Q218 308 242 292" stroke="#111111" stroke-width="5" fill="none" stroke-linecap="round"/>
        </g>
        <g class="walk-hand walk-hand-right">
          <path d="M895 430 L936 286 C954 250 1008 252 1025 290 L1080 430 Z" fill="#3a86ff" stroke="#111111" stroke-width="8" stroke-linejoin="round"/>
          <ellipse cx="982" cy="282" rx="34" ry="26" fill="#f7c8a0" stroke="#111111" stroke-width="7"/>
          <path d="M958 292 Q982 308 1004 290" stroke="#111111" stroke-width="5" fill="none" stroke-linecap="round"/>
        </g>
        <!-- Subtle sneaker toe peek on cadence -->
        <g class="walk-shoe">
          <path d="M510 432 C518 378 560 364 600 368 C640 372 678 386 686 432 Z" fill="#ff006e" stroke="#111111" stroke-width="8"/>
          <path d="M512 414 L684 414" stroke="#ffffff" stroke-width="10"/>
          <path d="M565 376 L585 398 M602 374 L620 398" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
        </g>
      </svg>`;

    case 'scooter':
      return `<svg class="vehicle-svg vehicle-scooter" viewBox="0 0 1200 440" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <defs>
          <linearGradient id="scooterMetal" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#8ecae6"/>
            <stop offset="50%" stop-color="#e8f7ff"/>
            <stop offset="100%" stop-color="#219ebc"/>
          </linearGradient>
        </defs>
        <g class="scooter-rig">
          <!-- Deck peek -->
          <polygon points="520,442 560,368 640,368 680,442" fill="#ffbe0b" stroke="#111111" stroke-width="8" stroke-linejoin="round"/>
          <line x1="600" y1="376" x2="600" y2="440" stroke="#111111" stroke-width="6" stroke-dasharray="10 8"/>
          <!-- Vertical steering column -->
          <rect x="576" y="162" width="48" height="232" rx="12" fill="url(#scooterMetal)" stroke="#111111" stroke-width="8"/>
          <rect x="562" y="294" width="76" height="28" rx="8" fill="#fb5607" stroke="#111111" stroke-width="7"/>
          <circle cx="600" cy="308" r="7" fill="#ffffff" stroke="#111111" stroke-width="4"/>
          <!-- T-bar crossbar -->
          <rect x="275" y="140" width="650" height="44" rx="18" fill="url(#scooterMetal)" stroke="#111111" stroke-width="8"/>
          <!-- Left ribbed rubber grip -->
          <rect x="195" y="132" width="168" height="60" rx="22" fill="#00bbf9" stroke="#111111" stroke-width="8"/>
          <path d="M225 138 v48 M250 138 v48 M275 138 v48 M300 138 v48 M325 138 v48" stroke="#111111" stroke-width="5"/>
          <!-- Right ribbed rubber grip -->
          <rect x="837" y="132" width="168" height="60" rx="22" fill="#00bbf9" stroke="#111111" stroke-width="8"/>
          <path d="M875 138 v48 M900 138 v48 M925 138 v48 M950 138 v48 M975 138 v48" stroke="#111111" stroke-width="5"/>
          <!-- Center stem badge -->
          <rect x="546" y="128" width="108" height="66" rx="16" fill="#ff006e" stroke="#111111" stroke-width="8"/>
          <text x="600" y="170" text-anchor="middle" fill="#ffbe0b" font-family="Impact, Arial Black, sans-serif" font-size="30" stroke="#111111" stroke-width="2">JPLN</text>
          <!-- Cartoon hands holding grips -->
          <ellipse cx="290" cy="164" rx="52" ry="42" fill="#f7c8a0" stroke="#111111" stroke-width="8"/>
          <ellipse cx="910" cy="164" rx="52" ry="42" fill="#f7c8a0" stroke="#111111" stroke-width="8"/>
        </g>
      </svg>`;

    case 'bike':
      return `<svg class="vehicle-svg vehicle-bike" viewBox="0 0 1200 440" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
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
          <!-- Front basket top rim glimpse -->
          <path d="M430 330 Q600 286 770 330 L795 442 L405 442 Z" fill="rgba(166, 114, 52, 0.22)" stroke="#5c3a16" stroke-width="7"/>
          <path d="M430 330 L770 330 M420 375 L780 375 M490 318 L480 442 M560 306 L556 442 M640 306 L644 442 M710 318 L720 442" stroke="#5c3a16" stroke-width="4" opacity="0.65"/>
          <!-- Cruiser handlebar swept arc -->
          <path d="M120 278 C210 218 330 162 490 174 L600 184 L710 174 C870 162 990 218 1080 278" fill="none" stroke="#111111" stroke-width="50" stroke-linecap="round"/>
          <path d="M120 278 C210 218 330 162 490 174 L600 184 L710 174 C870 162 990 218 1080 278" fill="none" stroke="url(#chromeBar)" stroke-width="34" stroke-linecap="round"/>
          <!-- Center stem -->
          <path d="M566 178 L634 178 L624 316 L576 316 Z" fill="url(#chromeBar)" stroke="#111111" stroke-width="8" stroke-linejoin="round"/>
          <circle cx="600" cy="208" r="14" fill="#ff006e" stroke="#111111" stroke-width="6"/>
          <!-- Brake levers -->
          <path d="M350 202 C310 238 258 266 205 274" fill="none" stroke="#111111" stroke-width="14" stroke-linecap="round"/>
          <path d="M350 202 C310 238 258 266 205 274" fill="none" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round"/>
          <path d="M850 202 C890 238 942 266 995 274" fill="none" stroke="#111111" stroke-width="14" stroke-linecap="round"/>
          <path d="M850 202 C890 238 942 266 995 274" fill="none" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round"/>
          <!-- Grip tape / leather grips -->
          <path d="M110 284 C162 248 214 222 272 204" fill="none" stroke="#7f3f1d" stroke-width="48" stroke-linecap="round"/>
          <path d="M110 284 C162 248 214 222 272 204" fill="none" stroke="#a85729" stroke-width="34" stroke-linecap="round" stroke-dasharray="14 10"/>
          <path d="M1090 284 C1038 248 986 222 928 204" fill="none" stroke="#7f3f1d" stroke-width="48" stroke-linecap="round"/>
          <path d="M1090 284 C1038 248 986 222 928 204" fill="none" stroke="#a85729" stroke-width="34" stroke-linecap="round" stroke-dasharray="14 10"/>
          <!-- Shiny Brass Bike Bell (Space) -->
          <g class="bike-bell" transform="translate(425 148)">
            <ellipse cx="0" cy="0" rx="36" ry="30" fill="url(#brassBell)" stroke="#111111" stroke-width="7"/>
            <ellipse cx="-10" cy="-10" rx="10" ry="6" fill="#ffffff" opacity="0.75"/>
            <circle cx="0" cy="-2" r="5" fill="#111111"/>
            <path d="M32 6 L54 14" stroke="#111111" stroke-width="8" stroke-linecap="round"/>
            <circle cx="55" cy="14" r="6" fill="#ff006e" stroke="#111111" stroke-width="4"/>
          </g>
          <!-- Hands -->
          <ellipse cx="215" cy="232" rx="48" ry="38" fill="#f7c8a0" stroke="#111111" stroke-width="8"/>
          <ellipse cx="985" cy="232" rx="48" ry="38" fill="#f7c8a0" stroke="#111111" stroke-width="8"/>
        </g>
      </svg>`;

    case 'van':
      return `<svg class="vehicle-svg vehicle-van" viewBox="0 0 1200 470" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <defs>
          <!-- Psychedelic Tie-Dye Dashboard Pattern -->
          <radialGradient id="tieDye1" cx="22%" cy="48%" r="48%">
            <stop offset="0%" stop-color="#ffbe0b"/>
            <stop offset="32%" stop-color="#ff006e"/>
            <stop offset="62%" stop-color="#8338ec"/>
            <stop offset="100%" stop-color="#3a86ff"/>
          </radialGradient>
          <radialGradient id="tieDye2" cx="78%" cy="44%" r="44%">
            <stop offset="0%" stop-color="#00f5d4"/>
            <stop offset="35%" stop-color="#ffbe0b"/>
            <stop offset="72%" stop-color="#fb5607"/>
            <stop offset="100%" stop-color="rgba(131,56,236,0.2)"/>
          </radialGradient>
          <linearGradient id="rocketSilver" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#475569"/>
            <stop offset="28%" stop-color="#e2e8f0"/>
            <stop offset="48%" stop-color="#ffffff"/>
            <stop offset="72%" stop-color="#cbd5e1"/>
            <stop offset="100%" stop-color="#334155"/>
          </linearGradient>
          <linearGradient id="windshieldTrim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#334155"/>
            <stop offset="100%" stop-color="#0f172a"/>
          </linearGradient>
        </defs>

        <!-- Giant Silver Rocket Nosecone out front over the hood -->
        <g class="van-rocket-nose">
          <!-- Hood base -->
          <path d="M350 282 C460 228 740 228 850 282 L885 330 L315 330 Z" fill="#ff006e" stroke="#111111" stroke-width="8"/>
          <path d="M380 284 C475 246 725 246 820 284" fill="none" stroke="#ffbe0b" stroke-width="10"/>
          <!-- Rocket tail fins -->
          <polygon points="505,274 445,288 475,205 538,236" fill="#ff006e" stroke="#111111" stroke-width="7" stroke-linejoin="round"/>
          <polygon points="695,274 755,288 725,205 662,236" fill="#ff006e" stroke="#111111" stroke-width="7" stroke-linejoin="round"/>
          <!-- Rocket silver fuselage & nosecone -->
          <path d="M510 278 C516 186 552 106 600 44 C648 106 684 186 690 278 Z" fill="url(#rocketSilver)" stroke="#111111" stroke-width="9" stroke-linejoin="round"/>
          <!-- Red retro racing stripes -->
          <path d="M532 232 Q600 214 668 232" fill="none" stroke="#ff006e" stroke-width="18"/>
          <path d="M558 168 Q600 156 642 168" fill="none" stroke="#ffbe0b" stroke-width="14"/>
          <path d="M582 92 Q600 84 618 92" fill="none" stroke="#ff006e" stroke-width="10"/>
          <!-- Porthole rivet window -->
          <circle cx="600" cy="196" r="21" fill="#00f5d4" stroke="#111111" stroke-width="7"/>
          <ellipse cx="593" cy="189" rx="7" ry="5" fill="#ffffff" opacity="0.8"/>
          <!-- Nose tip chrome spike -->
          <line x1="600" y1="44" x2="600" y2="12" stroke="#111111" stroke-width="9" stroke-linecap="round"/>
          <circle cx="600" cy="12" r="8" fill="#ffbe0b" stroke="#111111" stroke-width="5"/>
        </g>

        <!-- Dangling daisy air freshener (top windshield swing) -->
        <g class="van-daisy" transform="translate(600 0)">
          <line x1="0" y1="0" x2="0" y2="62" stroke="#111111" stroke-width="3"/>
          <g transform="translate(0 72)">
            <circle cx="0" cy="-14" r="9" fill="#ffffff" stroke="#111111" stroke-width="3"/>
            <circle cx="13" cy="-4" r="9" fill="#ffffff" stroke="#111111" stroke-width="3"/>
            <circle cx="8" cy="11" r="9" fill="#ffffff" stroke="#111111" stroke-width="3"/>
            <circle cx="-8" cy="11" r="9" fill="#ffffff" stroke="#111111" stroke-width="3"/>
            <circle cx="-13" cy="-4" r="9" fill="#ffffff" stroke="#111111" stroke-width="3"/>
            <circle cx="0" cy="0" r="8" fill="#ffbe0b" stroke="#111111" stroke-width="3"/>
          </g>
        </g>

        <!-- Windshield A-pillars -->
        <path d="M0 0 L84 0 L132 292 L0 320 Z" fill="url(#windshieldTrim)" stroke="#111111" stroke-width="8"/>
        <path d="M1200 0 L1116 0 L1068 292 L1200 320 Z" fill="url(#windshieldTrim)" stroke="#111111" stroke-width="8"/>

        <!-- Tie-Dye Hippy Dashboard -->
        <g class="van-dashboard">
          <path d="M0 302 C260 250 940 250 1200 302 L1200 472 L0 472 Z" fill="url(#tieDye1)" stroke="#111111" stroke-width="10"/>
          <path d="M0 302 C260 250 940 250 1200 302 L1200 472 L0 472 Z" fill="url(#tieDye2)" opacity="0.68"/>
          <!-- Groovy wavy stripes -->
          <path d="M0 332 Q180 286 360 322 T720 318 T1080 326 L1200 312" fill="none" stroke="#ffbe0b" stroke-width="10" opacity="0.88"/>
          <path d="M0 358 Q220 398 440 344 T880 364 T1200 342" fill="none" stroke="#00f5d4" stroke-width="8" opacity="0.8"/>

          <!-- Center Peace Sign Emblem -->
          <g transform="translate(600 358)">
            <circle cx="0" cy="0" r="46" fill="#ffbe0b" stroke="#111111" stroke-width="8"/>
            <line x1="0" y1="-44" x2="0" y2="44" stroke="#111111" stroke-width="8"/>
            <line x1="0" y1="2" x2="-31" y2="31" stroke="#111111" stroke-width="8"/>
            <line x1="0" y1="2" x2="31" y2="31" stroke="#111111" stroke-width="8"/>
          </g>

          <!-- Groovy Route 66 dash sticker -->
          <g transform="translate(838 352) rotate(-6)">
            <path d="M-28 -26 h56 v34 l-28 24 l-28 -24 z" fill="#ffffff" stroke="#111111" stroke-width="5"/>
            <text x="0" y="-6" text-anchor="middle" font-family="Arial Black, sans-serif" font-size="13" fill="#111111">US</text>
            <text x="0" y="14" text-anchor="middle" font-family="Impact, sans-serif" font-size="22" fill="#ff006e">66</text>
          </g>

          <!-- Steering wheel & Speedometer pod (left side) -->
          <g transform="translate(325 385)">
            <!-- Retro speedometer dial -->
            <circle cx="0" cy="-76" r="44" fill="#111827" stroke="#111111" stroke-width="7"/>
            <circle cx="0" cy="-76" r="35" fill="#1e293b" stroke="#00f5d4" stroke-width="3"/>
            <path d="M-24 -64 A28 28 0 1 1 24 -64" fill="none" stroke="#ffbe0b" stroke-width="5" stroke-dasharray="6 5"/>
            <line class="van-speed-needle" x1="0" y1="-76" x2="0" y2="-104" stroke="#ff006e" stroke-width="5" stroke-linecap="round"/>
            <circle cx="0" cy="-76" r="7" fill="#ffbe0b"/>
            <!-- Steering wheel -->
            <g class="van-wheel">
              <circle cx="0" cy="40" r="106" fill="none" stroke="#111111" stroke-width="30"/>
              <circle cx="0" cy="40" r="106" fill="none" stroke="#fb5607" stroke-width="16"/>
              <line x1="-100" y1="40" x2="100" y2="40" stroke="#111111" stroke-width="24"/>
              <line x1="-100" y1="40" x2="100" y2="40" stroke="#ffbe0b" stroke-width="12"/>
              <line x1="0" y1="40" x2="0" y2="140" stroke="#111111" stroke-width="24"/>
              <circle cx="0" cy="40" r="30" fill="#8338ec" stroke="#111111" stroke-width="8"/>
              <circle cx="0" cy="40" r="12" fill="#00f5d4" stroke="#111111" stroke-width="5"/>
            </g>
          </g>

          <!-- Lava Lamp glow knob (right dash) -->
          <g transform="translate(972 346)">
            <rect x="-18" y="8" width="36" height="22" rx="6" fill="#334155" stroke="#111111" stroke-width="5"/>
            <path d="M-12 8 L-7 -48 L7 -48 L12 8 Z" fill="#8338ec" stroke="#111111" stroke-width="5"/>
            <circle cx="-1" cy="-16" r="6" fill="#ffbe0b"/>
            <circle cx="3" cy="-32" r="4.5" fill="#00f5d4"/>
            <polygon points="-9,-48 9,-48 5,-60 -5,-60" fill="#334155" stroke="#111111" stroke-width="4"/>
          </g>

          <!-- Boost flame indicator gauge -->
          <g transform="translate(476 356)">
            <rect x="-34" y="-22" width="68" height="44" rx="12" fill="#111827" stroke="#111111" stroke-width="6"/>
            <text x="0" y="-4" text-anchor="middle" fill="#00f5d4" font-family="Impact, sans-serif" font-size="13" letter-spacing="1">THRUST</text>
            <rect x="-24" y="4" width="48" height="10" rx="5" fill="#334155"/>
            <rect class="van-thrust-bar" x="-24" y="4" width="14" height="10" rx="5" fill="#ff006e"/>
          </g>
        </g>
      </svg>`;
  }
}
