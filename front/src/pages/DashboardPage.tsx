import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api';
import { Dock, loadTab, saveTab, TABS, type TabId } from '../components/Dock';
import { TokenModal } from '../components/TokenModal';
import { useDashboard } from '../hooks/useMe';
import { isAdmin } from '../types';

export function DashboardPage() {
  const dash = useDashboard();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabId>(loadTab);
  const [tokenOpen, setTokenOpen] = useState(false);

  const d = dash.data;
  const needsSetup = d !== undefined && !d.hasToken && !d.demo;
  const admin = d !== undefined && isAdmin(d.user.role);

  useEffect(() => {
    if (needsSetup && admin) navigate('/setup', { replace: true });
  }, [needsSetup, admin, navigate]);

  if (!d) return null;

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
      <Dock tab={tab} onTab={selectTab} user={d.user} onRefresh={refresh} onOpenToken={() => setTokenOpen(true)} />
      <div className="wrap">
        {TABS.map((t) => (
          <div key={t.id} className="tab-panel" data-tab={t.id} hidden={t.id !== tab}></div>
        ))}
      </div>
      <TokenModal open={tokenOpen} onClose={() => setTokenOpen(false)} />
    </>
  );
}
