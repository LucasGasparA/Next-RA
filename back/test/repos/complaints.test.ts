import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ComplaintRecord, Db } from '../../src/domain/types.js';
import { prisma } from '../../src/db.js';
import { countUsage, insertManualComplaint, loadDb, propagateRename, saveDb, setCategoria, setOrigins, setResponsavel } from '../../src/repos/complaints.js';
import { addName, deleteName, listNames, renameName } from '../../src/repos/lists.js';
import { ensureSeed } from '../../src/repos/seed.js';
import { addStatus, deleteStatus, listStatuses, renameStatus } from '../../src/repos/statuses.js';
import { truncateAll } from './helpers.js';

const golden = JSON.parse(readFileSync(new URL('../golden/db.json', import.meta.url), 'utf8')) as Db;

/** Python's encode/decode of an empty origin list yields [] (never null). */
function normalized(db: Db): Db {
  const copy = structuredClone(db);
  for (const r of Object.values(copy.complaints)) r.tag_origem = r.tag_origem ?? [];
  return copy;
}

function rec(id: string, extra: Partial<ComplaintRecord> = {}): ComplaintRecord {
  return {
    id,
    title: 't',
    created: '2026-09-01T10:00:00',
    status: 'ANSWERED',
    tag_origem: [],
    categoria: null,
    responsavel: null,
    first_seen: '2026-09-02T08:00:00',
    last_seen: '2026-09-02T08:00:00',
    deactivated_at: null,
    ...extra,
  };
}

beforeEach(truncateAll);

describe('loadDb / saveDb', () => {
  it('round-trips the golden db', async () => {
    await saveDb(golden);
    expect(await loadDb()).toEqual(normalized(golden));
  });

  it('is idempotent and appends only new list items', async () => {
    await saveDb(golden);
    await saveDb(golden);
    const db = await loadDb();
    expect(db.tags).toEqual(golden.tags);
    const extra: Db = { ...golden, tags: [...golden.tags, 'Novo'] };
    await saveDb(extra);
    expect((await loadDb()).tags).toEqual([...golden.tags, 'Novo']);
  });

  it('loads an empty database with default tags and no last_sync', async () => {
    const db = await loadDb();
    expect(db.tags).toEqual(['Suporte Técnico', 'CSM', 'Aluno', 'Comercial', 'Produto']);
    expect(db.complaints).toEqual({});
    expect(db.last_sync).toBeUndefined();
  });
});

describe('seed', () => {
  it('seeds tags and statuses only when empty', async () => {
    await ensureSeed();
    expect(await listNames('tags')).toEqual(['Suporte Técnico', 'CSM', 'Aluno', 'Comercial', 'Produto']);
    expect(await listStatuses()).toEqual([
      { name: 'Moderada', color: '#8B7FA3' },
      { name: 'Removida', color: '#FF6B6D' },
    ]);
    await deleteName('tags', 'CSM');
    await ensureSeed();
    expect(await listNames('tags')).not.toContain('CSM');
  });
});

describe('managed lists', () => {
  it('adds without duplicating and appends position', async () => {
    await addName('tags', 'A');
    expect(await addName('tags', 'B')).toEqual(['A', 'B']);
    expect(await addName('tags', 'A')).toEqual(['A', 'B']);
  });

  it('renameName returns false for an existing target or missing source', async () => {
    await addName('categorias', 'X');
    await addName('categorias', 'Y');
    expect(await renameName('categorias', 'X', 'Y')).toBe(false);
    expect(await renameName('categorias', 'Zzz', 'W')).toBe(false);
    expect(await renameName('categorias', 'X', 'Z')).toBe(true);
    expect(await listNames('categorias')).toEqual(['Z', 'Y']);
  });

  it('deleteName removes', async () => {
    await addName('responsaveis', 'R');
    await deleteName('responsaveis', 'R');
    expect(await listNames('responsaveis')).toEqual([]);
  });
});

describe('statuses', () => {
  it('assigns palette colour by count and renames/deletes', async () => {
    await ensureSeed();
    const list = await addStatus('Nova');
    expect(list[2]).toEqual({ name: 'Nova', color: '#5AC8C8' });
    expect(await addStatus('Nova')).toHaveLength(3);
    expect(await renameStatus('Nova', 'Moderada')).toBe(false);
    expect(await renameStatus('Nova', 'Outra')).toBe(true);
    await deleteStatus('Outra');
    expect(await listStatuses()).toHaveLength(2);
  });
});

describe('complaint edits', () => {
  beforeEach(async () => {
    await insertManualComplaint(rec('1', { tag_origem: ['CSM', 'Aluno'], categoria: 'Cat', responsavel: 'Ana' }));
    await insertManualComplaint(rec('2', { tag_origem: ['Aluno'], status: 'Moderada' }));
  });

  it('insertManualComplaint registers names in managed lists', async () => {
    expect(await listNames('tags')).toEqual(['CSM', 'Aluno']);
    expect(await listNames('categorias')).toEqual(['Cat']);
    expect(await listNames('responsaveis')).toEqual(['Ana']);
  });

  it('setOrigins/setCategoria/setResponsavel update and add to lists; false when missing', async () => {
    expect(await setOrigins('2', ['Produto'])).toBe(true);
    expect(await setOrigins('nope', ['Produto'])).toBe(false);
    expect(await setCategoria('2', 'C2')).toBe(true);
    expect(await setResponsavel('2', 'Bia')).toBe(true);
    expect(await setResponsavel('2', null)).toBe(true);
    const c = (await loadDb()).complaints['2']!;
    expect(c.tag_origem).toEqual(['Produto']);
    expect(c.categoria).toBe('C2');
    expect(c.responsavel).toBeNull();
    expect(await listNames('tags')).toContain('Produto');
    expect(await listNames('responsaveis')).toContain('Bia');
  });

  it('propagateRename tag_origem swaps and de-duplicates', async () => {
    expect(await propagateRename('tag_origem', 'Aluno', 'CSM')).toBe(2);
    const db = await loadDb();
    expect(db.complaints['1']!.tag_origem).toEqual(['CSM']);
    expect(db.complaints['2']!.tag_origem).toEqual(['CSM']);
  });

  it('propagateRename categoria/responsavel/status', async () => {
    expect(await propagateRename('categoria', 'Cat', 'Cat2')).toBe(1);
    expect(await propagateRename('responsavel', 'Ana', 'Ana2')).toBe(1);
    expect(await propagateRename('status', 'Moderada', 'Mod')).toBe(1);
    const db = await loadDb();
    expect(db.complaints['1']!.categoria).toBe('Cat2');
    expect(db.complaints['1']!.responsavel).toBe('Ana2');
    expect(db.complaints['2']!.status).toBe('Mod');
  });

  it('countUsage counts multi-origin usage', async () => {
    expect(await countUsage('tag_origem', 'Aluno')).toBe(2);
    expect(await countUsage('tag_origem', 'CSM')).toBe(1);
    expect(await countUsage('categoria', 'Cat')).toBe(1);
    expect(await countUsage('responsavel', 'Ana')).toBe(1);
    expect(await countUsage('status', 'Moderada')).toBe(1);
  });

  it('insertManualComplaint does not overwrite an existing id', async () => {
    await insertManualComplaint(rec('1', { title: 'other' }));
    expect((await loadDb()).complaints['1']!.title).toBe('t');
    expect(await prisma.complaint.count()).toBe(2);
  });
});
