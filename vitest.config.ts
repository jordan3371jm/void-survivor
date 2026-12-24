import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 20_000, // le partite simulate durano qualche secondo, di piu' se il computer e' occupato
    setupFiles: ['src/game/__tests__/setup.ts'],
    include: ['src/**/*.test.ts'],
  },
});
