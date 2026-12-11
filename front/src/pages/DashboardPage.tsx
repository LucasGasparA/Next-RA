import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { DashboardFooter, HeroStrip, StatusLine } from '../components/DashboardChrome';
import { LoadError } from '../components/LoadError';
import { Dock, loadTab, saveTab, TABS, type TabId } from '../components/Dock';
import { ExtensionInstallModal } from '../components/ExtensionInstallModal';
import { ReportModal } from '../components/ReportModal';
import { SettingsModal } from '../components/SettingsModal';
import { useToast } from '../components/Toast';
import { ComplaintsTab } from '../tabs/ComplaintsTab';
import { useDashboard } from '../hooks/useMe';
import { GeneralTab } from '../tabs/GeneralTab';
import { MonthlyTab } from '../tabs/MonthlyTab';
import { Ra1000Tab } from '../tabs/Ra1000Tab';
import { VolumeTab } from '../tabs/VolumeTab';
import { ExtensionMissingError, ExtensionOutdatedError, updateNow } from '../lib/updateNow';
import type { DashboardData, Snapshot } from '../types';

export const EMPTY_STATE_TEXT =
  'Ainda não há dados. Clique em ⋮ → Atualizar agora (precisa da extensão do Next RA e do Reclame Aqui logado neste navegador).';

function TabContent({ id, data, snapshots }: { id: TabId; data: DashboardData; snapshots: Snapshot[] }) {
  switch (id) {
    case 'geral':
      return <GeneralTab data={data} snapshots={snapshots} />;
    case 'mensal':
      return <MonthlyTab data={data} />;
    case 'volume':
      return <VolumeTab data={data} />;
    case 'ra1000':
      return <Ra1000Tab data={data} />;
    case 'reclamacoes':
      return <ComplaintsTab data={data} />;
  }
}

export function DashboardPage() {
  const dash = useDashboard();
  const qc = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<TabId>(loadTab);
  const [install, setInstall] = useState<null | 'missing' | 'outdated'>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  // A ref (não o estado) barra um segundo clique antes do re-render.
  const inFlight = useRef(false);

  const d = dash.data;
  if (!d) return dash.isError ? <LoadError error={dash.error} onRetry={() => void dash.refetch()} /> : null;

  async function refresh() {
    if (inFlight.current || !d) return;
    inFlight.current = true;
    setSyncing(true);
    try {
      const total = await updateNow(d.demo);
      await qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.show(`Atualizado: ${total} ${total === 1 ? 'reclamação' : 'reclamações'}`, 'ok');
    } catch (err) {
      if (err instanceof ExtensionMissingError) setInstall('missing');
      else if (err instanceof ExtensionOutdatedError) setInstall('outdated');
      else toast.show(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      inFlight.current = false;
      setSyncing(false);
    }
  }

  function selectTab(id: TabId) {
    setTab(id);
    saveTab(id);
  }

  return (
    <>
      <div className="bg-glow"></div>
      <Dock
        tab={tab}
        onTab={selectTab}
        user={d.user}
        onRefresh={refresh}
        onOpenReport={() => setReportOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      {syncing && (
        <p className="panel-note sync-note" role="status">
          Atualizando a partir do Reclame Aqui…
        </p>
      )}
      {d.hasData ? (
        <div className="wrap">
          <StatusLine data={d.data} />
          <HeroStrip data={d.data} />
          {TABS.map((t) => (
            <div key={t.id} className="tab-panel" data-tab={t.id} hidden={t.id !== tab}>
              <TabContent id={t.id} data={d.data} snapshots={d.snapshots} />
            </div>
          ))}
          <DashboardFooter />
        </div>
      ) : (
        <p className="empty-state">{EMPTY_STATE_TEXT}</p>
      )}
      <ExtensionInstallModal open={install !== null} outdated={install === 'outdated'} onClose={() => setInstall(null)} />
      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} />
      <SettingsModal data={d.data} open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
