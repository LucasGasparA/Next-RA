import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api';
import { DashboardFooter, HeroStrip, StatusLine } from '../components/DashboardChrome';
import { LoadError } from '../components/LoadError';
import { Dock, loadTab, saveTab, TABS, type TabId } from '../components/Dock';
import { ReportModal } from '../components/ReportModal';
import { SettingsModal } from '../components/SettingsModal';
import { TokenModal } from '../components/TokenModal';
import { ComplaintsTab } from '../tabs/ComplaintsTab';
import { useDashboard } from '../hooks/useMe';
import { GeneralTab } from '../tabs/GeneralTab';
import { MonthlyTab } from '../tabs/MonthlyTab';
import { Ra1000Tab } from '../tabs/Ra1000Tab';
import { VolumeTab } from '../tabs/VolumeTab';
import { isAdmin, type DashboardData, type Snapshot } from '../types';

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
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabId>(loadTab);
  const [tokenOpen, setTokenOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const d = dash.data;
  const needsSetup = d !== undefined && !d.hasToken && !d.demo;
  const admin = d !== undefined && isAdmin(d.user.role);

  useEffect(() => {
    if (needsSetup && admin) navigate('/setup', { replace: true });
  }, [needsSetup, admin, navigate]);

  if (!d) return dash.isError ? <LoadError error={dash.error} onRetry={() => void dash.refetch()} /> : null;

  if (needsSetup) {
    if (admin) return null;
    return (
      <>
        <div className="bg-glow"></div>
        <p className="empty-state">O Next RA ainda não foi conectado ao Reclame Aqui. Peça para um admin conectar.</p>
      </>
    );
  }

  async function refresh() {
    await api.post('/api/refresh');
    await qc.invalidateQueries({ queryKey: ['dashboard'] });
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
        onOpenToken={() => setTokenOpen(true)}
        onOpenReport={() => setReportOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />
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
      <TokenModal open={tokenOpen} onClose={() => setTokenOpen(false)} />
      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} />
      <SettingsModal data={d.data} open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
