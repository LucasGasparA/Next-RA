import { prisma } from '../db.js';
import type { CustomStatus } from '../domain/types.js';

export const STATUS_COLOR_PALETTE: readonly string[] = ['#8B7FA3', '#FF6B6D', '#5AC8C8', '#D68C45', '#6C8CD5', '#B88BD6', '#4FB0E0'];

export async function listStatuses(): Promise<CustomStatus[]> {
  const rows = await prisma.customStatus.findMany({ orderBy: { position: 'asc' } });
  return rows.map((r) => ({ name: r.name, color: r.color }));
}

export async function addStatus(name: string): Promise<CustomStatus[]> {
  await prisma.$transaction(async (tx) => {
    if (await tx.customStatus.findUnique({ where: { name } })) return;
    const count = await tx.customStatus.count();
    const max = (await tx.customStatus.aggregate({ _max: { position: true } }))._max.position;
    await tx.customStatus.create({
      data: { name, color: STATUS_COLOR_PALETTE[count % STATUS_COLOR_PALETTE.length]!, position: (max ?? -1) + 1 },
    });
  });
  return listStatuses();
}

export async function renameStatus(oldName: string, newName: string): Promise<boolean> {
  if (newName !== oldName && (await prisma.customStatus.findUnique({ where: { name: newName } }))) return false;
  return (await prisma.customStatus.updateMany({ where: { name: oldName }, data: { name: newName } })).count > 0;
}

export async function deleteStatus(name: string): Promise<void> {
  await prisma.customStatus.deleteMany({ where: { name } });
}
