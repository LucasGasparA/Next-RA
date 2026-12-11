import request from 'supertest';
import { afterEach, beforeEach } from 'vitest';
import { createApp } from '../../src/app.js';
import { ensureSeed } from '../../src/repos/seed.js';
import { addUser } from '../../src/repos/users.js';
import { truncateAll } from '../repos/helpers.js';
import { loginAs } from './auth.js';

export const ADMIN = 'adm@nextfit.com.br';
export const USER = 'usr@nextfit.com.br';
export const SUPER = 'boss@nextfit.com.br';

const saved = { ...process.env };

/** Registers hooks: clean DB + env (demo mode on) before each test, restore after. */
export function useApiEnv(): void {
  beforeEach(async () => {
    Object.assign(process.env, {
      NODE_ENV: 'test',
      DEV_LOGIN: '1',
      SESSION_SECRET: 'a'.repeat(64),
      SUPER_ADMINS: SUPER,
      RADAR_DEMO: '1',
    });
    await truncateAll();
    await ensureSeed();
    await addUser(ADMIN, 'admin', SUPER);
    await addUser(USER, 'usuario', SUPER);
  });
  afterEach(() => {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  });
}

export async function agentAs(email: string): Promise<ReturnType<typeof request.agent>> {
  const agent = request.agent(createApp());
  await loginAs(agent, email);
  return agent;
}
