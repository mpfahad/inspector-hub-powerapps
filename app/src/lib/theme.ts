/** Shared with Asset Manager / Contracts App — light & dark cream/amber palette. */
export const THEME_KEY = 'ihPortalTheme';

export type PortalTheme = 'light' | 'dark';

export function getStoredTheme(): PortalTheme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(theme: PortalTheme): void {
  const next: PortalTheme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    /* ignore private-mode quota */
  }
}
