/** Modal "Adicionar reclamação manual" — main.py addComplaintModal + submit do addComplaintForm. */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import { todayStr } from '../lib/complaints';
import { combinedStatusLabels } from '../lib/format';
import type { DashboardData } from '../types';
import { Modal } from './Modal';
import { useToast } from './Toast';

interface Props {
  data: DashboardData;
  open: boolean;
  onClose: () => void;
}

const fieldOf = <T extends HTMLElement>(form: HTMLFormElement, id: string): T => form.querySelector(`#${id}`) as T;

export function AddComplaintModal({ data, open, onClose }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const toast = useToast();

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  const statusLabels = combinedStatusLabels(data.custom_statuses);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setError(null);
    const scoreVal = fieldOf<HTMLInputElement>(form, 'addCScore').value;
    const origins = Array.from(form.querySelectorAll<HTMLInputElement>('.addc-origin-box'))
      .filter((c) => c.checked)
      .map((c) => c.value);
    const payload = {
      title: fieldOf<HTMLInputElement>(form, 'addCTitle').value,
      status: fieldOf<HTMLSelectElement>(form, 'addCStatus').value,
      created: fieldOf<HTMLInputElement>(form, 'addCCreated').value,
      origins,
      categoria: fieldOf<HTMLSelectElement>(form, 'addCCategoria').value,
      responsavel: fieldOf<HTMLSelectElement>(form, 'addCResponsavel').value,
      score: scoreVal === '' ? null : scoreVal,
      solved: fieldOf<HTMLInputElement>(form, 'addCSolved').checked,
      deal_again: fieldOf<HTMLInputElement>(form, 'addCDealAgain').checked,
    };
    setBusy(true);
    try {
      await api.post('/api/complaints/manual', payload);
      toast.show('Reclamação adicionada com sucesso.', 'ok');
      await qc.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erro de rede: ' + String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Adicionar reclamação manual" onSubmit={(e) => void submit(e)}>
      <p className="panel-note">
        Pra registrar reclamações que não vieram pela API do Reclame Aqui — elas nunca são desativadas automaticamente.
      </p>
      <p style={{ color: 'var(--coral)', fontSize: 12, margin: '0 0 10px' }} id="addComplaintError" hidden={error === null}>
        {error}
      </p>
      <label className="modal-field">
        <span>Título *</span>
        <input type="text" id="addCTitle" maxLength={300} required autoFocus />
      </label>
      <div className="modal-field-row">
        <label className="modal-field">
          <span>Status *</span>
          <select id="addCStatus" required>
            {Object.entries(statusLabels).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="modal-field modal-field--narrow">
          <span>Data *</span>
          <input type="date" id="addCCreated" required defaultValue={todayStr()} />
        </label>
      </div>
      <div className="modal-field-row">
        <label className="modal-field">
          <span>Motivo</span>
          <select id="addCCategoria" defaultValue="">
            <option value="">Sem motivo</option>
            {data.categorias.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="modal-field">
          <span>Responsável</span>
          <select id="addCResponsavel" defaultValue="">
            <option value="">Sem responsável</option>
            {data.responsaveis.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="modal-field">
        <span>Origem (pode marcar mais de uma)</span>
        <div className="modal-check-row" style={{ flexWrap: 'wrap', margin: 0 }}>
          {data.tags.length ? (
            data.tags.map((t) => (
              <label key={t}>
                <input type="checkbox" className="addc-origin-box" value={t} /> {t}
              </label>
            ))
          ) : (
            <p className="empty" style={{ margin: 0 }}>
              Nenhuma origem cadastrada ainda — crie em Configurações.
            </p>
          )}
        </div>
      </div>
      <label className="modal-field">
        <span>Nota (0–10, opcional — só se já foi avaliada)</span>
        <input type="number" id="addCScore" min="0" max="10" step="0.1" />
      </label>
      <div className="modal-check-row">
        <label>
          <input type="checkbox" id="addCSolved" /> Resolvida
        </label>
        <label>
          <input type="checkbox" id="addCDealAgain" /> Voltaria a fazer negócio
        </label>
      </div>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancelar
        </button>
        <button type="submit" className="btn" id="addComplaintSubmit" disabled={busy}>
          {busy ? 'Adicionando...' : 'Adicionar'}
        </button>
      </div>
    </Modal>
  );
}
