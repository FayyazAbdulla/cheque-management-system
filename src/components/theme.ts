/** Light unless he chooses dark. Kept on this phone. layout.tsx applies it before the first paint. */
export type Theme = 'light' | 'dark';
export const THEME_KEY = 'cheque-diary-theme';

export function theme(): Theme {
  try { return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
}
/** Also colours the strip around the phone's clock. */
export function applyTheme(x: Theme) {
  document.documentElement.dataset.theme = x;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', x === 'dark' ? '#202124' : '#FFFFFF');
}
export function setTheme(x: Theme) {
  try { localStorage.setItem(THEME_KEY, x); } catch { /* private browsing: until it is closed */ }
  applyTheme(x);
}
