import { prisma } from '../db.js';
import { DEFAULT_CUSTOM_STATUSES, DEFAULT_TAGS } from '../domain/constants.js';

/** Default tags / statuses, only when the respective tables are empty (store.py init_schema). */
export async function ensureSeed(): Promise<void> {
  if ((await prisma.tag.count()) === 0) {
    await prisma.tag.createMany({ data: DEFAULT_TAGS.map((name, position) => ({ name, position })), skipDuplicates: true });
  }
  if ((await prisma.customStatus.count()) === 0) {
    await prisma.customStatus.createMany({
      data: DEFAULT_CUSTOM_STATUSES.map(([name, color], position) => ({ name, color, position })),
      skipDuplicates: true,
    });
  }
}
