/** Aba "Reclamações" — main.py render_dashboard (tab-panel reclamacoes) + filtros/paginação do SCRIPT_JS. */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { api, errMessage } from '../api';
import { AddComplaintModal } from '../components/AddComplaintModal';
import { BreakdownList } from '../components/BreakdownList';
import { ExportModal } from '../components/ExportModal';
import { OriginPicker } from '../components/OriginPicker';
import { useToast } from '../components/Toast';
import {
  createdFmt,
  EMPTY_FILTERS,
  filterCountText,
  filterRows,
  paginationItems,
  RC_PAGE_SIZE,
  shortTitle,
  sortedKeys,
  toRow,
  totalPages,
  type ComplaintFilters,
  type ComplaintRow,
} from '../lib/complaints';
import { combinedStatusColors, combinedStatusLabels, pyFixed, scoreColor } from '../lib/format';
import type { DashboardData } from '../types';

type Field = 'categoria' | 'responsavel';

const FIELD_TEXT: Record<Field, { path: string; saved: string; removed: string; error: string }> = {
  categoria: { path: '/api/categoria', saved: 'Motivo salvo: ', removed: 'Motivo removido', error: 'Erro ao salvar motivo: ' },
  responsavel: {
    path: '/api/responsavel',
    saved: 'Responsável salvo: ',
    removed: 'Responsável removido',
    error: 'Erro ao salvar responsável: ',
  },
};

/** `build_select` + `setCategoria` / `setResponsavel`. */
function FieldSelect({
  cid,
  field,
  current,
  options,
  emptyLabel,
}: {
  cid: string;
  field: Field;
  current: string;
  options: string[];
  emptyLabel: string;
}) {
  const [value, setValue] = useState(current);
  const toast = useToast();
  const qc = useQueryClient();
  useEffect(() => setValue(current), [current]);

  async function onChange(v: string) {
    setValue(v);
    const t = FIELD_TEXT[field];
    const val = v || null;
    try {
      await api.post(t.path, { id: cid, [field]: val });
      toast.show(val ? t.saved + val : t.removed, 'ok');
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      toast.show(t.error + errMessage(err), 'error');
    }
  }

  return (
    <select className="tag-select" value={value} onChange={(e) => void onChange(e.target.value)}>
      <option value="">{emptyLabel}</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

function ComplaintTr({
  row,
  data,
  labels,
  colors,
  pickerOpen,
  onPickerOpen,
}: {
  row: ComplaintRow;
  data: DashboardData;
  labels: Record<string, string>;
  colors: Record<string, string>;
  pickerOpen: boolean;
  onPickerOpen: (open: boolean) => void;
}) {
  const { c } = row;
  const statusColor = colors[row.status] ?? '#605E5C';
  const score = c.score;
  return (
    <tr>
      <td className="title-cell">{shortTitle(row.titleFull)}</td>
      <td>
        <FieldSelect
          cid={row.id}
          field="responsavel"
          current={row.responsavel}
          options={data.responsaveis}
          emptyLabel="Sem responsável"
        />
      </td>
      <td className="mono">{createdFmt(c.created ?? '')}</td>
      <td>
        <span className="pill" style={{ background: `${statusColor}22`, color: statusColor }}>
          {labels[row.status] ?? row.status}
        </span>
      </td>
      <td className="mono score-cell">
        {score !== null && score !== undefined ? <span style={{ color: scoreColor(score) }}>{pyFixed(score, 1)}</span> : '—'}
      </td>
      <td>
        <OriginPicker cid={row.id} current={row.origins} options={data.tags} open={pickerOpen} onOpenChange={onPickerOpen} />
      </td>
      <td>
        <FieldSelect cid={row.id} field="categoria" current={row.categoria} options={data.categorias} emptyLabel="Sem motivo" />
      </td>
    </tr>
  );
}

export function ComplaintsTab({ data }: { data: DashboardData }) {
  const [filters, setFilters] = useState<ComplaintFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [openPicker, setOpenPicker] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const labels = useMemo(() => combinedStatusLabels(data.custom_statuses), [data.custom_statuses]);
  const colors = useMemo(() => combinedStatusColors(data.custom_statuses), [data.custom_statuses]);
  const rows = useMemo(() => data.recent.map(toRow), [data.recent]);
  const visible = useMemo(() => filterRows(rows, filters), [rows, filters]);

  const pages = totalPages(visible.length);
  const cur = Math.min(page, pages);
  const shown = visible.slice((cur - 1) * RC_PAGE_SIZE, cur * RC_PAGE_SIZE);

  function setFilter(k: keyof ComplaintFilters, v: string) {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage(1);
  }

  const statusKeys = sortedKeys(data.status);
  const opts = (list: string[]) =>
    list.map((t) => (
      <option key={t} value={t}>
        {t}
      </option>
    ));

  return (
    <>
      <div className="panel">
        <p className="panel-title">Origem interna</p>
        <p className="panel-note">Tags atribuídas manualmente (Suporte Técnico, CSM, Aluno, Comercial, Produto...)</p>
        <BreakdownList counts={data.origin} variant="origin" />
      </div>

      <div className="panel">
        <div className="panel-header-row">
          <div>
            <p className="panel-title">Reclamações</p>
            <p className="panel-note">Todas as ativas · clique numa tag pra classificar origem/motivo</p>
          </div>
          <div className="panel-header-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setExportOpen(true)}>
              Exportar
            </button>
            <button type="button" className="btn" onClick={() => setAddOpen(true)}>
              Adicionar reclamação
            </button>
          </div>
        </div>

        <div className="filter-bar">
          <input
            type="search"
            id="rcFilterTitle"
            placeholder="Buscar por título…"
            value={filters.title}
            onChange={(e) => setFilter('title', e.target.value)}
          />
          <select id="rcFilterStatus" value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">Todos os status</option>
            {statusKeys.map((s) => (
              <option key={s} value={s}>
                {labels[s] ?? s}
              </option>
            ))}
          </select>
          <select id="rcFilterOrigem" value={filters.origem} onChange={(e) => setFilter('origem', e.target.value)}>
            <option value="">Toda origem</option>
            {opts(data.tags)}
          </select>
          <select id="rcFilterCategoria" value={filters.categoria} onChange={(e) => setFilter('categoria', e.target.value)}>
            <option value="">Todo motivo</option>
            {opts(data.categorias)}
          </select>
          <select
            id="rcFilterResponsavel"
            value={filters.responsavel}
            onChange={(e) => setFilter('responsavel', e.target.value)}
          >
            <option value="">Todo responsável</option>
            {opts(data.responsaveis)}
          </select>
        </div>
        <p className="filter-count" id="rcFilterCount">
          {filterCountText(visible.length, cur, pages)}
        </p>

        <table id="rcTable">
          <thead>
            <tr>
              <th>Título</th>
              <th>Responsável</th>
              <th>Criada em</th>
              <th>Status</th>
              <th>Nota</th>
              <th>Origem</th>
              <th>Motivo</th>
            </tr>
          </thead>
          <tbody id="rcTableBody">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty">
                  Nenhuma reclamação ativa.
                </td>
              </tr>
            ) : (
              shown.map((r) => (
                <ComplaintTr
                  key={r.id}
                  row={r}
                  data={data}
                  labels={labels}
                  colors={colors}
                  pickerOpen={openPicker === r.id}
                  onPickerOpen={(o) => setOpenPicker((p) => (o ? r.id : p === r.id ? null : p))}
                />
              ))
            )}
          </tbody>
        </table>
        <div className="pagination" id="rcPagination">
          {paginationItems(cur, pages).map((it, i) =>
            it.kind === 'ellipsis' ? (
              <span key={i} className="pg-ellipsis">
                …
              </span>
            ) : (
              <button
                key={i}
                type="button"
                className={it.active ? 'active' : undefined}
                disabled={it.disabled}
                onClick={() => setPage(it.page)}
              >
                {it.label}
              </button>
            ),
          )}
        </div>
      </div>

      <AddComplaintModal data={data} open={addOpen} onClose={() => setAddOpen(false)} />
      <ExportModal data={data} open={exportOpen} onClose={() => setExportOpen(false)} />
    </>
  );
}
