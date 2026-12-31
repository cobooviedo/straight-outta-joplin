import type { TraversalModeId } from './types';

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
  name: 'map' | 'clock' | 'cam' | 'sound-on' | 'sound-off' | 'star' | 'compass' | 'rocket' | 'reset',
): string {
  switch (name) {
    case 'map':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6zM9 4v14M15 6v14" stroke="currentColor" stroke-width="2.1" fill="none" stroke-linejoin="round"/></svg>`;
    case 'clock':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2.2" fill="none"/><path d="M12 7v5.2l3.8 2.2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>`;
    case 'cam':
      return `<svg viewBox="0 0 24 24" class="icon-svg" aria-hidden="true"><rect x="3" y="7" width="13" height="10" rx="2" stroke="currentColor" stroke-width="2" fill="none"/><path d="M16 10l5-3v10l-5-3z" fill="currentColor"/></svg>`;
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
