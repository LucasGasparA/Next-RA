import { prisma } from '../../src/db.js';

/** Database name of a postgres URL (path without the leading slash or the query string). */
export function databaseName(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
  } catch {
    return '';
  }
}

export async function truncateAll(): Promise<void> {
  const name = databaseName(process.env.DATABASE_URL ?? '');
  if (!name.endsWith('_test')) {
    throw new Error(`truncateAll recusado: o banco "${name || '(sem DATABASE_URL)'}" não termina em _test. Aponte TEST_DATABASE_URL para um banco de teste.`);
  }
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Complaint","Tag","Categoria","Responsavel","CustomStatus","MonthlyOverride","ArSnapshot","Setting","User" RESTART IDENTITY',
  );
}
