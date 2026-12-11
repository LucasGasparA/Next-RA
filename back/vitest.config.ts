import { defineConfig } from 'vitest/config';

const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@127.0.0.1:5433/nextra_test';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // DB tests share one database: run files one at a time.
    fileParallelism: false,
    globalSetup: ['test/setup/global.ts'],
    // The Prisma singleton (src/db.ts) reads DATABASE_URL: point it at the test DB.
    env: { DATABASE_URL: TEST_DB, TEST_DATABASE_URL: TEST_DB },
  },
});
