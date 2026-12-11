import { randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encryptToken } from '../../src/ra/tokenCrypto.js';
import { insertManualComplaint, loadDb, propagateRename, setCategoria, setOrigins, setResponsavel } from '../../src/repos/complaints.js';
import { addName, deleteName, listNames, renameName } from '../../src/repos/lists.js';
import { setSetting } from '../../src/repos/settings.js';
import { runRefreshCycle } from '../../src/services/refreshCycle.js';
import { truncateAll } from '../repos/helpers.js';

/** Runs right after the refresh's loadDb(), before its write: simulates a user editing meanwhile. */
const hook = vi.hoisted(() => ({ afterLoad: null as null | (() => Promise<void>) }));

vi.mock('../../src/repos/complaints.js', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../../src/repos/complaints.js')>();
  return {
    ...mod,
    loadDb: async () => {
      const snapshot = await mod.loadDb();
      const edit = hook.afterLoad;
      hook.afterLoad = null;
      if (edit) await edit();
      return snapshot;
    },
  };
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const now = new Date(2026, 8, 20, 10, 0, 0);

beforeEach(async () => {
  await truncateAll();
  process.env.ENCRYPTION_KEY = randomBytes(32).toString('base64');
  delete process.env.RADAR_DEMO;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  hook.afterLoad = null;
});

describe('refresh vs concurrent edits', () => {
  it('edits made between the refresh read and write are not lost', async () => {
    await setSetting('refresh_token_enc', encryptToken('tok'));
    const api = [
      { id: '1', title: 'novo título', created: '2026-09-01T10:00:00', status: 'ANSWERED' },
      { id: '2', title: 'outro', created: '2026-09-02T10:00:00', status: 'PENDING' },
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (url.includes('/auth/token') ? json({ access_token: 'a', refresh_token: 'tok' }) : json({ count: 2, data: api }))),
    );
    for (const id of ['1', '2', '3']) {
      await insertManualComplaint({
        id,
        title: 'velho',
        created: '2026-09-01T10:00:00',
        status: 'ANSWERED',
        tag_origem: id === '2' ? ['A'] : [],
        categoria: 'C1',
        responsavel: null,
        first_seen: '2026-09-02T08:00:00',
        last_seen: '2026-09-02T08:00:00',
        deactivated_at: null,
      });
    }
    // Records without source="manual" behave like API ones; plus an unused categoria to delete.
    await addName('categorias', 'Antiga');

    hook.afterLoad = async () => {
      await setOrigins('1', ['Z']);
      await setCategoria('1', 'C2');
      await setResponsavel('1', 'Ana');
      expect(await renameName('tags', 'A', 'B')).toBe(true);
      await propagateRename('tag_origem', 'A', 'B');
      await deleteName('categorias', 'Antiga');
      await setResponsavel('3', 'Bia');
    };

    await runRefreshCycle(now);

    const db = await loadDb();
    expect(db.complaints['1']!.tag_origem).toEqual(['Z']);
    expect(db.complaints['1']!.categoria).toBe('C2');
    expect(db.complaints['1']!.responsavel).toBe('Ana');
    expect(db.complaints['2']!.tag_origem).toEqual(['B']);
    expect(await listNames('tags')).not.toContain('A');
    expect(await listNames('categorias')).not.toContain('Antiga');
    // API-owned fields were refreshed
    expect(db.complaints['1']!.title).toBe('novo título');
    expect(db.complaints['2']!.status).toBe('PENDING');
    expect(db.complaints['1']!.first_seen).toBe('2026-09-02T08:00:00');
    // '3' left the (complete) listing: deactivated, and its edit kept
    expect(db.complaints['3']!.deactivated_at).toBe('2026-09-20T10:00:00');
    expect(db.complaints['3']!.responsavel).toBe('Bia');
    expect(db.complaints['1']!.deactivated_at).toBeNull();
  });
});
