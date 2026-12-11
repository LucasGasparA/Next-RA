/** Modal "Exportar reclamações" — main.py exportModal + submit do exportForm. */
import { useState, type FormEvent } from 'react';
import { buildExportUrl, sortedKeys, type ExportForm } from '../lib/complaints';
import { combinedStatusLabels } from '../lib/format';
import type { DashboardData } from '../types';
import { Modal } from './Modal';

interface Props {
  data: DashboardData;
  open: boolean;
  onClose: () => void;
}

const INITIAL: ExportForm = { start: '', end: '', status: '', origem: '', categoria: '', responsavel: '', format: 'pdf' };

/** Baixa o arquivo sem sair da página (a resposta vem com Content-Disposition: attachment). */
export function downloadUrl(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function ExportModal({ data, open, onClose }: Props) {
  const [form, setForm] = useState<ExportForm>(INITIAL);
  const labels = combinedStatusLabels(data.custom_statuses);
  const set = <K extends keyof ExportForm>(k: K, v: ExportForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    downloadUrl(buildExportUrl(form));
    onClose();
  }

  const opts = (list: string[]) =>
    list.map((t) => (
      <option key={t} value={t}>
        {t}
      </option>
    ));

  return (
    <Modal open={open} onClose={onClose} title="Exportar reclamações" onSubmit={submit}>
      <p className="panel-note">Escolha o período e os filtros, depois o formato.</p>
      <div className="modal-field-row">
        <label className="modal-field">
          <span>De</span>
          <input type="date" id="expStart" value={form.start} onChange={(e) => set('start', e.target.value)} />
        </label>
        <label className="modal-field">
          <span>Até</span>
          <input type="date" id="expEnd" value={form.end} onChange={(e) => set('end', e.target.value)} />
        </label>
      </div>
      <label className="modal-field">
        <span>Status</span>
        <select id="expStatus" value={form.status} onChange={(e) => set('status', e.target.value)}>
          <option value="">Todos</option>
          {sortedKeys(data.status).map((s) => (
            <option key={s} value={s}>
              {labels[s] ?? s}
            </option>
          ))}
        </select>
      </label>
      <div className="modal-field-row">
        <label className="modal-field">
          <span>Origem</span>
          <select id="expOrigem" value={form.origem} onChange={(e) => set('origem', e.target.value)}>
            <option value="">Todas</option>
            {opts(data.tags)}
          </select>
        </label>
        <label className="modal-field">
          <span>Motivo</span>
          <select id="expCategoria" value={form.categoria} onChange={(e) => set('categoria', e.target.value)}>
            <option value="">Todos</option>
            {opts(data.categorias)}
          </select>
        </label>
      </div>
      <label className="modal-field">
        <span>Responsável</span>
        <select id="expResponsavel" value={form.responsavel} onChange={(e) => set('responsavel', e.target.value)}>
          <option value="">Todos</option>
          {opts(data.responsaveis)}
        </select>
      </label>
      <div className="modal-field">
        <span>Formato</span>
        <div className="modal-radio-row">
          <label>
            <input
              type="radio"
              name="expFormat"
              value="pdf"
              checked={form.format === 'pdf'}
              onChange={() => set('format', 'pdf')}
            />{' '}
            PDF
          </label>
          <label>
            <input
              type="radio"
              name="expFormat"
              value="csv"
              checked={form.format === 'csv'}
              onChange={() => set('format', 'csv')}
            />{' '}
            CSV (Excel)
          </label>
        </div>
      </div>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancelar
        </button>
        <button type="submit" className="btn" id="exportSubmit">
          Exportar
        </button>
      </div>
    </Modal>
  );
}
