import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'shared', include: ['packages/shared/test/**/*.test.ts'] } },
      { test: { name: 'functions-unit', include: ['functions/test/unit/**/*.test.ts'] } },
      { test: { name: 'mobile', include: ['apps/mobile/test/**/*.test.ts'] } },
      { test: { name: 'functions-emulator', include: ['functions/test/emulator/**/*.test.ts'], testTimeout: 20000, hookTimeout: 20000 } },
    ],
  },
});
