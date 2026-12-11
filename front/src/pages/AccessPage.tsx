import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, errMessage } from '../api';
import { Modal } from '../components/Modal';
import { useMe } from '../hooks/useMe';
import { isAdmin, ROLE_LABELS, type Role } from '../types';

interface AccessUser {
  email: string;
  role: Exclude<Role, 'super'>;
  addedBy: string | null;
  addedAt: string | null;
  lastLogin: string | null;
}
interface AccessData {
  superAdmins: string[];
  users: AccessUser[];
}

/** dd/mm/aaaa hh:mm no fuso de São Paulo. */
function fmtDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

export function AccessPage() {
  const me = useMe();
  const admin = me.data !== undefined && isAdmin(me.data.role);
  const qc = useQueryClient();
  const access = useQuery({ queryKey: ['access'], queryFn: () => api.get<AccessData>('/api/access'), enabled: admin });
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'usuario' | 'admin'>('usuario');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toRemove, setToRemove] = useState<string | null>(null);

  async function mutate(path: string, body: unknown, okMessage: string): Promise<boolean> {
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const res = await api.post<{ ok: boolean; superAdmins: string[]; users: AccessUser[] }>(path, body);
      qc.setQueryData<AccessData>(['access'], { superAdmins: res.superAdmins, users: res.users });
      setSuccess(okMessage);
      return true;
    } catch (err) {
      setError(errMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (await mutate('/api/access', { email: email.trim(), role }, 'Acesso liberado. A pessoa já pode entrar com o Google.')) {
      setEmail('');
      setRole('usuario');
    }
  }

  if (!me.data) return null;

  const top = (
    <div className="acc-head">
      <h1 className="acc-title">Next RA · Acessos e permissões</h1>
      <Link className="acc-back" to="/">
        ← Voltar ao painel
      </Link>
    </div>
  );

  if (!admin) {
    return (
      <>
        <div className="bg-glow"></div>
        <div className="acc-wrap">
          {top}
          <p className="acc-empty">Você não tem permissão para acessar esta página.</p>
        </div>
      </>
    );
  }

  const data = access.data;
  const myEmail = me.data.email.toLowerCase();

  return (
    <>
      <div className="bg-glow"></div>
      <div className="acc-wrap">
        {top}

        <div className="panel">
          <p className="panel-title">Liberar acesso</p>
          <p className="panel-note">A pessoa entra com a conta Google desse e-mail.</p>
          <form className="acc-add" onSubmit={(e) => void add(e)}>
            <input
              type="email"
              aria-label="E-mail"
              placeholder="nome@empresa.com.br"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <select aria-label="Permissão" value={role} onChange={(e) => setRole(e.target.value as 'usuario' | 'admin')}>
              <option value="usuario">Usuário</option>
              <option value="admin">Admin</option>
            </select>
            <button type="submit" className="btn" disabled={busy}>
              Liberar
            </button>
          </form>
          {error && (
            <p className="acc-error" role="alert">
              {error}
            </p>
          )}
          {success && (
            <p className="panel-note" role="status">
              {success}
            </p>
          )}
        </div>

        <div className="panel">
          <p className="panel-title">Quem tem acesso</p>
          {access.isError && <p className="acc-error">{errMessage(access.error)}</p>}
          {!data && !access.isError && <p className="acc-empty">Carregando...</p>}
          {data && (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: 'left' }} className="acc-meta">
                  <th>E-mail</th>
                  <th>Permissão</th>
                  <th>Detalhes</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.superAdmins.map((s) => (
                  <tr key={'s:' + s}>
                    <td className="acc-email">{s}</td>
                    <td>
                      <span className="acc-role acc-role--super">Super admin</span>
                    </td>
                    <td className="acc-meta">definido no servidor</td>
                    <td className="acc-meta">fixo</td>
                  </tr>
                ))}
                {data.users.map((u) => {
                  const own = u.email.toLowerCase() === myEmail;
                  const added = fmtDate(u.addedAt);
                  return (
                    <tr key={u.email}>
                      <td className="acc-email">{u.email}</td>
                      <td>
                        {own ? (
                          <span className="acc-role">{ROLE_LABELS[u.role]}</span>
                        ) : (
                          <select
                            aria-label={`Permissão de ${u.email}`}
                            value={u.role}
                            disabled={busy}
                            onChange={(e) => void mutate('/api/access/role', { email: u.email, role: e.target.value }, 'Permissão atualizada.')}
                          >
                            <option value="usuario">Usuário</option>
                            <option value="admin">Admin</option>
                          </select>
                        )}
                      </td>
                      <td className="acc-meta">
                        {u.addedBy && added ? `por ${u.addedBy} em ${added}` : added ? `em ${added}` : ''}
                        <br />
                        último login: {fmtDate(u.lastLogin) ?? 'nunca'}
                      </td>
                      <td className="acc-actions">
                        {own ? (
                          <span className="acc-meta">você</span>
                        ) : (
                          <button type="button" className="btn-ghost btn-xs btn-danger" disabled={busy} onClick={() => setToRemove(u.email)}>
                            Remover
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="panel">
          <p className="panel-title">Permissões</p>
          <ul className="panel-note" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
            <li>
              <b>Super admin:</b> tudo, definido na variável SUPER_ADMINS do servidor.
            </li>
            <li>
              <b>Admin:</b> usa o painel e libera, altera ou remove acessos.
            </li>
            <li>
              <b>Usuário:</b> usa o painel.
            </li>
          </ul>
        </div>
      </div>

      <Modal open={toRemove !== null} onClose={() => setToRemove(null)} title="Remover acesso">
        <p className="panel-note">
          Remover o acesso de <b>{toRemove}</b>? A pessoa não poderá mais entrar.
        </p>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setToRemove(null)}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              const target = toRemove;
              setToRemove(null);
              if (target) void mutate('/api/access/delete', { email: target }, 'Acesso removido.');
            }}
          >
            Remover
          </button>
        </div>
      </Modal>
    </>
  );
}
