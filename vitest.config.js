import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    coverage: {
      include: ['src/**/*.js'],
      // app.js is DOM/AudioContext wiring, verified manually in the browser (see docs/TESTING.md).
      exclude: ['src/ui/app.js'],
      reporter: ['text', 'html'],
      thresholds: { lines: 90, branches: 85, functions: 90 },
    },
  },
});
