import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router';
import { api } from '../api';
import { useTheme } from '../hooks/useTheme';
import { isAdmin, ROLE_LABELS, type Me } from '../types';
import { useToast } from './Toast';

interface Props {
  user: Me;
  onRefresh: () => Promise<void>;
  onOpenToken: () => void;
  onOpenReport: () => void;
  onOpenSettings: () => void;
}

export function KebabMenu({ user, onRefresh, onOpenToken, onOpenReport, onOpenSettings }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, right: 8 });
  const [refreshing, setRefreshing] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { theme, toggle } = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const close = useCallback(() => setOpen(false), []);

  function toggleMenu() {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      const right = Math.min(Math.max(8, window.innerWidth - r.right), window.innerWidth - 220 - 8);
      setPos({ top: r.bottom + 8, right });
    }
    setOpen(!open);
  }

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open, close]);

  async function refresh() {
    setRefreshing(true);
    try {
      await onRefresh();
      toast.show('Dados atualizados com sucesso.', 'ok');
    } catch (err) {
      toast.show('Erro ao atualizar: ' + (err instanceof Error ? err.message : 'desconhecido'), 'error');
    } finally {
      setRefreshing(false);
    }
  }

  async function logout() {
    close();
    try {
      await api.post('/api/logout');
    } catch {
      /* segue para o login mesmo assim */
    }
    qc.clear();
    navigate('/login');
  }

  const admin = isAdmin(user.role);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="kebab-btn"
        title="Mais opções"
        aria-label="Mais opções"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={toggleMenu}
      >
        &#8942;
      </button>
      {open &&
        createPortal(
          <div ref={menuRef} className="kebab-menu" style={{ top: pos.top, right: pos.right }}>
            <div className="kebab-brand">
              <span className="wordmark">
                <span className="dot"></span>Next RA
              </span>
            </div>
            <button type="button" className="kebab-item" onClick={toggle}>
              {theme === 'light' ? 'Mudar para tema escuro' : 'Mudar para tema claro'}
            </button>
            <button type="button" className="btn btn-refresh" disabled={refreshing} onClick={() => void refresh()}>
              {refreshing ? 'Atualizando...' : 'Atualizar agora'}
            </button>
            <button
              type="button"
              className="kebab-item"
              onClick={() => {
                close();
                onOpenReport();
              }}
            >
              Gerar relatório
            </button>
            <button
              type="button"
              className="kebab-item"
              onClick={() => {
                close();
                onOpenSettings();
              }}
            >
              Configurações
            </button>
            <div className="kebab-links">
              <span className="kebab-item" style={{ cursor: 'default' }}>
                {user.email} · {ROLE_LABELS[user.role]}
              </span>
              {admin && (
                <Link to="/acessos" onClick={close}>
                  Acessos e permissões
                </Link>
              )}
              {admin && (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    close();
                    onOpenToken();
                  }}
                >
                  Trocar token
                </button>
              )}
              <button type="button" className="link-btn" onClick={() => void logout()}>
                Sair
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
