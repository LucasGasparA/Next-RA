import { prisma, type Tx } from '../db.js';

export type ListKind = 'tags' | 'categorias' | 'responsaveis';

interface NamedDelegate {
  findMany(args: { orderBy: { position: 'asc' } }): Promise<{ name: string }[]>;
  findUnique(args: { where: { name: string } }): Promise<{ name: string } | null>;
  aggregate(args: { _max: { position: true } }): Promise<{ _max: { position: number | null } }>;
  create(args: { data: { name: string; position: number } }): Promise<unknown>;
  updateMany(args: { where: { name: string }; data: { name: string } }): Promise<{ count: number }>;
  deleteMany(args: { where: { name: string } }): Promise<unknown>;
}

export function delegate(kind: ListKind, client: Tx = prisma): NamedDelegate {
  switch (kind) {
    case 'tags':
      return client.tag as unknown as NamedDelegate;
    case 'categorias':
      return client.categoria as unknown as NamedDelegate;
    case 'responsaveis':
      return client.responsavel as unknown as NamedDelegate;
  }
}

export async function listNames(kind: ListKind, client: Tx = prisma): Promise<string[]> {
  return (await delegate(kind, client).findMany({ orderBy: { position: 'asc' } })).map((r) => r.name);
}

/** Appends at the next position unless it already exists. */
export async function addNameIn(client: Tx, kind: ListKind, name: string): Promise<void> {
  const d = delegate(kind, client);
  if (await d.findUnique({ where: { name } })) return;
  const max = (await d.aggregate({ _max: { position: true } }))._max.position;
  await d.create({ data: { name, position: (max ?? -1) + 1 } });
}

export async function addName(kind: ListKind, name: string): Promise<string[]> {
  await prisma.$transaction((tx) => addNameIn(tx, kind, name));
  return listNames(kind);
}

/** False when `new` already exists (and differs from `old`) or `old` does not exist. */
export async function renameName(kind: ListKind, oldName: string, newName: string): Promise<boolean> {
  const d = delegate(kind);
  if (newName !== oldName && (await d.findUnique({ where: { name: newName } }))) return false;
  return (await d.updateMany({ where: { name: oldName }, data: { name: newName } })).count > 0;
}

export async function deleteName(kind: ListKind, name: string): Promise<void> {
  await delegate(kind).deleteMany({ where: { name } });
}
