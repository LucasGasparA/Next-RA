import type { User } from '@prisma/client';
import { prisma } from '../db.js';

export type { User };

export async function getUser(email: string): Promise<User | null> {
  return prisma.user.findUnique({ where: { email } });
}

export async function listUsers(): Promise<User[]> {
  return prisma.user.findMany({ orderBy: [{ addedAt: 'asc' }, { email: 'asc' }] });
}

/** False when the e-mail is already registered. */
export async function addUser(email: string, role: string, addedBy: string | null): Promise<boolean> {
  const r = await prisma.user.createMany({ data: [{ email, role, addedBy }], skipDuplicates: true });
  return r.count > 0;
}

export async function setUserRole(email: string, role: string): Promise<boolean> {
  return (await prisma.user.updateMany({ where: { email }, data: { role } })).count > 0;
}

export async function deleteUser(email: string): Promise<void> {
  await prisma.user.deleteMany({ where: { email } });
}

export async function touchLastLogin(email: string): Promise<void> {
  await prisma.user.updateMany({ where: { email }, data: { lastLogin: new Date() } });
}
