import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive().optional(),
  NODE_ENV: z.string().optional(),
  SESSION_SECRET: z.string().optional(),
  ENCRYPTION_KEY: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  SUPER_ADMINS: z.string().optional(),
  RADAR_DEMO: z.string().optional(),
  PUBLIC_URL: z.string().optional(),
  RA_EXTENSION_ID: z.string().optional(),
  TEST_DATABASE_URL: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

// Lazy-tolerant: tests that never touch the DB don't need DATABASE_URL set.
const parsed = schema.safeParse(process.env);
if (!parsed.success && process.env.NODE_ENV !== 'test' && !process.env.VITEST) {
  throw new Error(`Invalid environment: ${parsed.error.message}`);
}
export const env: Env = parsed.success
  ? parsed.data
  : ({ ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? '' } as unknown as Env);
