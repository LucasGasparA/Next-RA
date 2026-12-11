import type { Prisma } from '@prisma/client';
import { prisma, type Tx } from '../db.js';
import { DEFAULT_TAGS } from '../domain/constants.js';
import type { ComplaintRecord, Db } from '../domain/types.js';
import { addNameIn, type ListKind } from './lists.js';
import { formatNaive, parseNaive } from './time.js';

/** Fields stored in their own columns; the rest of the record goes to the JSON `data` (store.py RECORD_COLUMNS). */
const RECORD_COLUMNS = new Set(['id', 'tag_origem', 'categoria', 'responsavel', 'first_seen', 'last_seen', 'deactivated_at']);

/** Legacy data may hold a single origin string instead of a list. */
function originsList(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string' && x !== '');
  return typeof v === 'string' && v ? [v] : [];
}

function toColumns(record: ComplaintRecord) {
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) if (!RECORD_COLUMNS.has(k)) data[k] = v;
  const fallback = record.first_seen ?? record.last_seen ?? formatNaive(new Date());
  return {
    data: data as Prisma.InputJsonObject,
    origins: originsList(record.tag_origem),
    categoria: record.categoria ?? null,
    responsavel: record.responsavel ?? null,
    firstSeen: parseNaive(record.first_seen ?? fallback),
    lastSeen: parseNaive(record.last_seen ?? fallback),
    deactivatedAt: record.deactivated_at ? parseNaive(record.deactivated_at) : null,
  };
}

const LISTS: readonly ListKind[] = ['tags', 'categorias', 'responsaveis'];

export async function loadDb(): Promise<Db> {
  const [rows, tags, categorias, responsaveis, statuses, overrides, lastSync] = await Promise.all([
    prisma.complaint.findMany({ orderBy: [{ firstSeen: 'asc' }, { id: 'asc' }] }),
    prisma.tag.findMany({ orderBy: { position: 'asc' } }),
    prisma.categoria.findMany({ orderBy: { position: 'asc' } }),
    prisma.responsavel.findMany({ orderBy: { position: 'asc' } }),
    prisma.customStatus.findMany({ orderBy: { position: 'asc' } }),
    prisma.monthlyOverride.findMany(),
    prisma.setting.findUnique({ where: { key: 'last_sync' } }),
  ]);

  const complaints: Record<string, ComplaintRecord> = {};
  for (const r of rows) {
    complaints[r.id] = {
      ...(r.data as object),
      id: r.id,
      tag_origem: r.origins,
      categoria: r.categoria,
      responsavel: r.responsavel,
      first_seen: formatNaive(r.firstSeen),
      last_seen: formatNaive(r.lastSeen),
      deactivated_at: r.deactivatedAt ? formatNaive(r.deactivatedAt) : null,
    } as ComplaintRecord;
  }

  const db: Db = {
    tags: tags.length ? tags.map((t) => t.name) : [...DEFAULT_TAGS],
    categorias: categorias.map((c) => c.name),
    responsaveis: responsaveis.map((c) => c.name),
    custom_statuses: statuses.map((s) => ({ name: s.name, color: s.color })),
    complaints,
    monthly_overrides: Object.fromEntries(overrides.map((o) => [o.monthKey, { sla: o.sla }])),
  };
  if (lastSync) db.last_sync = JSON.parse(lastSync.value) as Db['last_sync'];
  return db;
}

/** Idempotent upsert of everything, in one transaction (imports/tests; the refresh uses saveRefresh). */
export async function saveDb(db: Db): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      for (const [id, record] of Object.entries(db.complaints)) {
        const cols = toColumns({ ...record, id });
        await tx.complaint.upsert({ where: { id }, create: { id, ...cols }, update: cols });
      }
      const names: Record<ListKind, string[]> = {
        tags: db.tags ?? [],
        categorias: db.categorias ?? [],
        responsaveis: db.responsaveis ?? [],
      };
      for (const kind of LISTS) for (const name of names[kind]) await addNameIn(tx, kind, name);
      for (const st of db.custom_statuses ?? []) {
        if (await tx.customStatus.findUnique({ where: { name: st.name } })) continue;
        const max = (await tx.customStatus.aggregate({ _max: { position: true } }))._max.position;
        await tx.customStatus.create({ data: { name: st.name, color: st.color, position: (max ?? -1) + 1 } });
      }
      for (const [monthKey, o] of Object.entries(db.monthly_overrides ?? {})) {
        const sla = o.sla ?? null;
        await tx.monthlyOverride.upsert({ where: { monthKey }, create: { monthKey, sla }, update: { sla } });
      }
      if (db.last_sync) {
        const value = JSON.stringify(db.last_sync);
        await tx.setting.upsert({ where: { key: 'last_sync' }, create: { key: 'last_sync', value }, update: { value } });
      }
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
}

/**
 * Writes the result of a refresh merge, touching only what the merge owns: the API `data`
 * and `lastSeen`/`deactivatedAt` of fetched complaints, new rows (created whole), newly
 * deactivated ones, and `last_sync`. User-owned columns (origins, categoria, responsavel)
 * and the lists are never written, so edits made while the refresh ran are kept.
 * `before` is the snapshot the merge started from.
 */
export async function saveRefresh(before: Db, merged: Db, fetchedIds: ReadonlySet<string>): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      for (const id of fetchedIds) {
        const record = merged.complaints[id];
        if (!record) continue;
        const cols = toColumns({ ...record, id });
        await tx.complaint.upsert({
          where: { id },
          create: { id, ...cols },
          update: { data: cols.data, lastSeen: cols.lastSeen, deactivatedAt: null },
        });
      }
      const newlyDeactivated = new Map<string, string[]>();
      for (const [id, rec] of Object.entries(merged.complaints)) {
        if (fetchedIds.has(id) || !rec.deactivated_at || before.complaints[id]?.deactivated_at) continue;
        const ids = newlyDeactivated.get(rec.deactivated_at) ?? [];
        ids.push(id);
        newlyDeactivated.set(rec.deactivated_at, ids);
      }
      for (const [at, ids] of newlyDeactivated) {
        await tx.complaint.updateMany({ where: { id: { in: ids }, deactivatedAt: null }, data: { deactivatedAt: parseNaive(at) } });
      }
      if (merged.last_sync) {
        const value = JSON.stringify(merged.last_sync);
        await tx.setting.upsert({ where: { key: 'last_sync' }, create: { key: 'last_sync', value }, update: { value } });
      }
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
}

export async function insertManualComplaint(record: ComplaintRecord): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const cols = toColumns(record);
    await tx.complaint.createMany({ data: [{ id: record.id, ...cols }], skipDuplicates: true });
    for (const name of originsList(record.tag_origem)) await addNameIn(tx, 'tags', name);
    if (record.categoria) await addNameIn(tx, 'categorias', record.categoria);
    if (record.responsavel) await addNameIn(tx, 'responsaveis', record.responsavel);
  });
}

async function updateOne(id: string, data: Prisma.ComplaintUpdateManyMutationInput, after: (tx: Tx) => Promise<void>): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const updated = (await tx.complaint.updateMany({ where: { id }, data })).count > 0;
    if (updated) await after(tx);
    return updated;
  });
}

export async function setOrigins(id: string, origins: string[]): Promise<boolean> {
  const clean = originsList(origins);
  return updateOne(id, { origins: clean }, async (tx) => {
    for (const name of clean) await addNameIn(tx, 'tags', name);
  });
}

export async function setCategoria(id: string, categoria: string | null): Promise<boolean> {
  return updateOne(id, { categoria }, async (tx) => {
    if (categoria) await addNameIn(tx, 'categorias', categoria);
  });
}

export async function setResponsavel(id: string, responsavel: string | null): Promise<boolean> {
  return updateOne(id, { responsavel }, async (tx) => {
    if (responsavel) await addNameIn(tx, 'responsaveis', responsavel);
  });
}

export type UsageField = 'tag_origem' | 'categoria' | 'responsavel' | 'status';

/** Swaps the old value for the new in every complaint using it; returns how many were changed. */
export async function propagateRename(field: UsageField, oldName: string, newName: string): Promise<number> {
  return prisma.$transaction(async (tx) => {
    if (field === 'tag_origem') {
      const rows = await tx.complaint.findMany({ where: { origins: { has: oldName } }, select: { id: true, origins: true } });
      for (const r of rows) {
        const swapped = [...new Set(r.origins.map((o) => (o === oldName ? newName : o)))];
        await tx.complaint.update({ where: { id: r.id }, data: { origins: swapped } });
      }
      return rows.length;
    }
    if (field === 'status') {
      return tx.$executeRaw`UPDATE "Complaint" SET "data" = jsonb_set("data", '{status}', to_jsonb(${newName}::text)) WHERE "data"->>'status' = ${oldName}`;
    }
    const col = field === 'categoria' ? 'categoria' : 'responsavel';
    return (await tx.complaint.updateMany({ where: { [col]: oldName }, data: { [col]: newName } })).count;
  });
}

/** How many complaints (active or not) use this value. */
export async function countUsage(field: UsageField, name: string): Promise<number> {
  switch (field) {
    case 'tag_origem':
      return prisma.complaint.count({ where: { origins: { has: name } } });
    case 'categoria':
      return prisma.complaint.count({ where: { categoria: name } });
    case 'responsavel':
      return prisma.complaint.count({ where: { responsavel: name } });
    case 'status':
      return prisma.complaint.count({ where: { data: { path: ['status'], equals: name } } });
  }
}

