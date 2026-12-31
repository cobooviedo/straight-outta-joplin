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
