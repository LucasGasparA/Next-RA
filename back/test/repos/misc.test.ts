import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../src/db.js';
import { deleteSetting, getSetting, setSetting } from '../../src/repos/settings.js';
import { appendSnapshot, loadSnapshots } from '../../src/repos/snapshots.js';
import { addUser, deleteUser, getUser, listUsers, setUserRole, touchLastLogin } from '../../src/repos/users.js';
import { databaseName, truncateAll } from './helpers.js';

beforeEach(truncateAll);

describe('settings', () => {
  it('get/set/delete', async () => {
    expect(await getSetting('k')).toBeNull();
    await setSetting('k', 'v');
    await setSetting('k', 'v2');
    expect(await getSetting('k')).toBe('v2');
    await deleteSetting('k');
    await deleteSetting('k');
    expect(await getSetting('k')).toBeNull();
  });
});

describe('snapshots', () => {
  const ar = { ar: 7.5, ma: 8.25, ir: 3.12, is_pct: 80, in_pct: 70.5, label: 'Boa', label_color: '#B345F7', window_start: '2026-03', window_end: '2026-08', n_evaluated: 10, total: 20 };

  it('upserts by date: two appends the same day leave one row, latest wins', async () => {
    await appendSnapshot(ar, new Date(2026, 8, 20, 9, 0, 0));
    await appendSnapshot({ ...ar, ar: 6.5 }, new Date(2026, 8, 20, 15, 30, 5));
    expect(await prisma.arSnapshot.count()).toBe(1);
    const snaps = await loadSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0]).toEqual({ date: '2026-09-20', at: '2026-09-20T15:30:05', ...ar, ar: 6.5 });
    expect(typeof snaps[0]!.ar).toBe('number');
  });

  it('orders by date and keeps null metrics', async () => {
    await appendSnapshot({ ...ar, ar: null }, new Date(2026, 8, 21, 1, 0, 0));
    await appendSnapshot(ar, new Date(2026, 8, 20, 1, 0, 0));
    const snaps = await loadSnapshots();
    expect(snaps.map((s) => s.date)).toEqual(['2026-09-20', '2026-09-21']);
    expect(snaps[1]!.ar).toBeNull();
  });
});

describe('users', () => {
  it('addUser duplicate returns false; role/lastLogin/delete', async () => {
    expect(await addUser('a@x.com', 'admin', 'root@x.com')).toBe(true);
    expect(await addUser('a@x.com', 'viewer', 'root@x.com')).toBe(false);
    expect((await getUser('a@x.com'))?.role).toBe('admin');
    expect(await getUser('z@x.com')).toBeNull();
    expect(await setUserRole('a@x.com', 'viewer')).toBe(true);
    expect(await setUserRole('z@x.com', 'viewer')).toBe(false);
    await touchLastLogin('a@x.com');
    expect((await getUser('a@x.com'))?.lastLogin).toBeInstanceOf(Date);
    expect(await listUsers()).toHaveLength(1);
    await deleteUser('a@x.com');
    expect(await listUsers()).toEqual([]);
  });
});

describe('truncateAll guard', () => {
  it('refuses to run unless the database name ends in _test', async () => {
    expect(databaseName('postgresql://postgres@127.0.0.1:5433/nextra_test?schema=public')).toBe('nextra_test');
    expect(databaseName('postgresql://u:p@host:5432/nextra')).toBe('nextra');
    const saved = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgresql://postgres@127.0.0.1:5433/nextra';
    try {
      await expect(truncateAll()).rejects.toThrow('não termina em _test');
    } finally {
      process.env.DATABASE_URL = saved;
    }
  });
});
