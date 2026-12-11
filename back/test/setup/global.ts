import { execSync } from 'node:child_process';

/** Applies migrations to the test database once per run. Non-fatal when no DB is reachable (unit tests still run). */
export default function setup(): void {
  const url = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@127.0.0.1:5433/nextra_test';
  try {
    execSync('npx prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
  } catch (e) {
    console.warn(`[global-setup] prisma migrate deploy failed for test DB; integration tests will fail: ${String(e)}`);
  }
}
