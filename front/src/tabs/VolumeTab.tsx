/** Aba "Volume & canais" — main.py render_dashboard. */
import { BreakdownList, StatusList } from '../components/BreakdownList';
import { DailyBars } from '../components/DailyBars';
import type { DashboardData } from '../types';

export function VolumeTab({ data }: { data: DashboardData }) {
  return (
    <>
      <div className="panel">
        <p className="panel-title">Volume diário de reclamações</p>
        <p className="panel-note">Últimos 14 dias com movimento · cor = nota média das avaliações do dia</p>
        <div className="bars">
          <DailyBars daily={data.daily} />
        </div>
      </div>

      <div className="two-col">
        <div className="panel">
          <p className="panel-title">Status</p>
          <p className="panel-note">Distribuição das reclamações ativas</p>
          <StatusList status={data.status} customStatuses={data.custom_statuses} />
        </div>
        <div className="panel">
          <p className="panel-title">Canal de abertura</p>
          <p className="panel-note">site / app / mobile (campo da API)</p>
          <BreakdownList counts={data.channel} variant="channel" />
        </div>
      </div>
    </>
  );
}
