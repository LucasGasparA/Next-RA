import { prisma } from '../../src/db.js';

export async function truncateAll(): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Complaint","Tag","Categoria","Responsavel","CustomStatus","MonthlyOverride","ArSnapshot","Setting","User" RESTART IDENTITY',
  );
}
