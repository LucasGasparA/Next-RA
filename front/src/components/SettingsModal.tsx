/** Modal "Configurações" — main.py settingsModal + renameSettingsItem/deleteSettingsItem/addSettingsItem. */
import { useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import { STATUS_LABELS } from '../lib/format';
import type { DashboardData } from '../types';
import { Modal } from './Modal';
import { useToast } from './Toast';

type Kind = 'tags' | 'categorias' | 'responsaveis' | 'statuses';

const ENDPOINTS: Record<Kind, string> = {
  tags: '/api/tags',
  categorias: '/api/categorias',
  responsaveis: '/api/responsaveis',
  statuses: '/api/statuses',
};

const SECTIONS: Array<{ kind: Kind; title: string; placeholder: string; inputId: string; listId: string }> = [
  { kind: 'tags', title: 'Origens', placeholder: 'Nova origem', inputId: 'newTagsInput', listId: 'settingsTags' },
  { kind: 'categorias', title: 'Motivos', placeholder: 'Novo motivo', inputId: 'newCategoriasInput', listId: 'settingsCategorias' },
  {
    kind: 'responsaveis',
    title: 'Responsáveis',
    placeholder: 'Novo responsável',
    inputId: 'newResponsaveisInput',
    listId: 'settingsResponsaveis',
  },
  {
    kind: 'statuses',
    title: 'Status',
    placeholder: 'Novo status (ex.: Em recurso)',
    inputId: 'newStatusesInput',
    listId: 'settingsStatuses',
  },
];

function SettingsRow({ name, onRename, onDelete }: { name: string; onRename: (n: string) => void; onDelete: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="settings-row">
      <input ref={ref} type="text" className="settings-rename-input" defaultValue={name} />
      <button type="button" className="btn-ghost btn-xs" onClick={() => onRename(ref.current?.value ?? '')}>
        Salvar
      </button>
      <button type="button" className="btn-ghost btn-xs btn-danger" onClick={onDelete}>
        Excluir
      </button>
    </div>
  );
}

function AddForm({ placeholder, inputId, onAdd }: { placeholder: string; inputId: string; onAdd: (n: string) => Promise<boolean> }) {
  const [value, setValue] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = value.trim();
    if (!name) return;
    if (await onAdd(name)) setValue('');
  }
  return (
    <form className="manage-tags-form" onSubmit={(e) => void submit(e)}>
      <input
        type="text"
        id={inputId}
        placeholder={placeholder}
        maxLength={60}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button type="submit" className="btn btn-ghost">
        Adicionar
      </button>
    </form>
  );
}

export function SettingsModal({ data, open, onClose }: { data: DashboardData; open: boolean; onClose: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const qc = useQueryClient();
  const toast = useToast();

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  const items: Record<Kind, string[]> = {
    tags: data.tags,
    categorias: data.categorias,
    responsaveis: data.responsaveis,
    statuses: data.custom_statuses.map((s) => s.name),
  };

  /** POST; em erro mostra a mensagem do servidor (no modal, como o Python, e num toast). */
  async function call(path: string, body: unknown, fallback: string, netPrefix: string): Promise<boolean> {
    setError(null);
    try {
      await api.post(path, body);
      await qc.invalidateQueries({ queryKey: ['dashboard'] });
      return true;
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.status === 0
            ? netPrefix + err.message
            : err.message || fallback
          : netPrefix + String(err);
      setError(msg);
      toast.show(msg, 'error');
      return false;
    }
  }

  function rename(kind: Kind, oldName: string, raw: string) {
    const newName = raw.trim();
    if (!newName || newName === oldName) return;
    void call(ENDPOINTS[kind] + '/rename', { old: oldName, new: newName }, 'Erro ao renomear.', 'Erro ao renomear: ');
  }

  function remove(kind: Kind, name: string) {
    if (!window.confirm('Excluir "' + name + '"? Essa ação não pode ser desfeita.')) return;
    void call(ENDPOINTS[kind] + '/delete', { name }, 'Erro ao excluir.', 'Erro ao excluir: ');
  }

  return (
    <Modal open={open} onClose={onClose} title="Configurações" wide>
      <p className="panel-note">Cria, renomeia e exclui as opções usadas em Origem, Motivo, Status e Responsável.</p>
      {SECTIONS.map((s) => {
        const locked = s.kind === 'statuses' ? Object.values(STATUS_LABELS) : [];
        const list = items[s.kind];
        return (
          <Fragment key={s.kind}>
            <p className="settings-section-title">{s.title}</p>
            <div id={s.listId}>
              {locked.map((name) => (
                <div key={'locked:' + name} className="settings-row settings-row--locked">
                  <span>{name}</span>
                  <span className="settings-locked-note">da API do RA</span>
                </div>
              ))}
              {list.map((name) => (
                <SettingsRow
                  key={name}
                  name={name}
                  onRename={(n) => rename(s.kind, name, n)}
                  onDelete={() => remove(s.kind, name)}
                />
              ))}
              {locked.length === 0 && list.length === 0 && (
                <p className="empty" style={{ margin: '0 0 8px' }}>
                  Nada cadastrado ainda.
                </p>
              )}
            </div>
            <AddForm
              placeholder={s.placeholder}
              inputId={s.inputId}
              onAdd={(name) => call(ENDPOINTS[s.kind], { name }, 'Erro ao criar.', 'Erro ao criar: ')}
            />
          </Fragment>
        );
      })}
      <p style={{ color: 'var(--coral)', fontSize: 12, margin: '14px 0 0' }} id="settingsError" hidden={error === null}>
        {error}
      </p>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Fechar
        </button>
      </div>
    </Modal>
  );
}
