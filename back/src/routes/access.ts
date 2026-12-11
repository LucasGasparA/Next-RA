import express from 'express';
import { requireAdmin } from '../auth/middleware.js';
import { normalizeEmail, superAdmins } from '../auth/roles.js';
import { addUser, deleteUser, getUser, listUsers, setUserRole } from '../repos/users.js';
import { bodyOf, strip } from './util.js';

const SUPER_MSG = 'Super admins são definidos no servidor e não podem ser alterados aqui.';
const SELF_MSG = 'Você não pode remover nem rebaixar o seu próprio acesso.';
const ROLES = new Set(['admin', 'usuario']);

function validEmail(e: string): boolean {
  if (!e || e.length > 200) return false;
  const at = e.indexOf('@');
  return at > 0 && e.slice(at + 1).includes('.');
}

async function payload() {
  return {
    superAdmins: [...superAdmins()],
    users: (await listUsers()).map((u) => ({
      email: u.email,
      role: u.role,
      addedBy: u.addedBy,
      addedAt: u.addedAt.toISOString(),
      lastLogin: u.lastLogin ? u.lastLogin.toISOString() : null,
    })),
  };
}

export function accessRouter(): express.Router {
  const r = express.Router();
  r.use('/api/access', requireAdmin);

  const fail = (res: express.Response, error: string): void => {
    res.status(400).json({ ok: false, error });
  };

  r.get('/api/access', async (_req, res) => {
    res.json(await payload());
  });

  r.post('/api/access', async (req, res) => {
    const b = bodyOf(req);
    const email = normalizeEmail(strip(b.email));
    if (!validEmail(email)) return fail(res, 'Informe um e-mail válido.');
    if (superAdmins().has(email)) return fail(res, SUPER_MSG);
    const role = strip(b.role) || 'usuario';
    if (!ROLES.has(role)) return fail(res, 'Perfil inválido.');
    if (!(await addUser(email, role, req.user!.email))) return fail(res, 'Esse e-mail já tem acesso.');
    res.json({ ok: true, ...(await payload()) });
  });

  r.post('/api/access/role', async (req, res) => {
    const b = bodyOf(req);
    const email = normalizeEmail(strip(b.email));
    const role = strip(b.role);
    if (superAdmins().has(email)) return fail(res, SUPER_MSG);
    if (email === req.user!.email) return fail(res, SELF_MSG);
    if (!ROLES.has(role)) return fail(res, 'Perfil inválido.');
    if (!(await getUser(email)) || !(await setUserRole(email, role))) {
      res.status(404).json({ ok: false, error: 'Usuário não encontrado.' });
      return;
    }
    res.json({ ok: true, ...(await payload()) });
  });

  r.post('/api/access/delete', async (req, res) => {
    const email = normalizeEmail(strip(bodyOf(req).email));
    if (superAdmins().has(email)) return fail(res, SUPER_MSG);
    if (email === req.user!.email) return fail(res, SELF_MSG);
    await deleteUser(email);
    res.json({ ok: true, ...(await payload()) });
  });

  return r;
}
