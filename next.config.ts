import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'export',
  // The tests build a second copy that talks to the Firebase emulators.
  ...(process.env.DIARY_DIST ? { distDir: process.env.DIARY_DIST } : {}),
  turbopack: { root: import.meta.dirname }, devIndicators: false,
};
export default config;
