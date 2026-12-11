import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { USER, agentAs, useApiEnv } from '../helpers/api.js';

useApiEnv();

describe('GET /api/config', () => {
  afterEach(() => {
    delete process.env.RA_EXTENSION_ID;
  });

  it('exige login', async () => {
    expect((await request(createApp()).get('/api/config')).status).toBe(401);
  });

  it('devolve null sem RA_EXTENSION_ID e o id quando definido', async () => {
    const a = await agentAs(USER);
    delete process.env.RA_EXTENSION_ID;
    expect((await a.get('/api/config')).body).toEqual({ raExtensionId: null });
    process.env.RA_EXTENSION_ID = 'abcdefghijklmnopabcdefghijklmnop';
    expect((await a.get('/api/config')).body).toEqual({ raExtensionId: 'abcdefghijklmnopabcdefghijklmnop' });
  });
});
