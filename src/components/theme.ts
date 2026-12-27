/** Light unless he chooses dark. The choice is in the database, with the person's other settings. */
export type Theme = 'light' | 'dark';

/** Also colours the strip around the phone's clock. */
export function applyTheme(x: Theme) {
  document.documentElement.dataset.theme = x;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', x === 'dark' ? '#202124' : '#FFFFFF');
}
