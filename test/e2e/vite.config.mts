import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// eslint-disable-next-line import/extensions
import generateReleaseInfo from '../../scripts/generateReleaseInfo.mjs';
import { alias } from '../../vitest.shared.mts';

export default defineConfig({
  define: {
    'process.env.MUI_RELEASE_DATE': JSON.stringify(generateReleaseInfo()),
  },
  build: {
    outDir: 'build',
  },
  plugins: [
    react(),
    {
      name: 'replace-code',
      enforce: 'post',
      async transform(code) {
        return code.replaceAll('__DISABLE_CHANCE_RANDOM__', 'true');
      },
    },
  ],
  resolve: {
    alias,
  },
  test: {
    globalSetup: ['./globalSetup.ts'],
    testTimeout: 20000,
    hookTimeout: 20000,
  },
});
