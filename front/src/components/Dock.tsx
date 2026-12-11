import { KebabMenu } from './KebabMenu';
import type { Me } from '../types';

export const TABS = [
  { id: 'geral', label: 'Visão geral' },
  { id: 'mensal', label: 'Evolução mensal' },
  { id: 'volume', label: 'Volume & canais' },
  { id: 'reclamacoes', label: 'Reclamações' },
  { id: 'ra1000', label: 'RA1000' },
] as const;
export type TabId = (typeof TABS)[number]['id'];

export function loadTab(): TabId {
  try {
    const saved = localStorage.getItem('nextRaTab');
    const hit = TABS.find((t) => t.id === saved);
    if (hit) return hit.id;
  } catch {
    /* sem storage */
  }
  return 'geral';
}

export function saveTab(id: TabId): void {
  try {
    localStorage.setItem('nextRaTab', id);
  } catch {
    /* sem storage */
  }
}

interface Props {
  tab: TabId;
  onTab: (id: TabId) => void;
  user: Me;
  onRefresh: () => Promise<void>;
  onOpenToken: () => void;
  onOpenReport: () => void;
  onOpenSettings: () => void;
}

export function Dock({ tab, onTab, user, onRefresh, onOpenToken, onOpenReport, onOpenSettings }: Props) {
  return (
    <div className="dock-wrap">
      <nav className="dock">
        <div className="dock-tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={'tab-btn' + (t.id === tab ? ' active' : '')}
              onClick={() => onTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="dock-actions">
          <KebabMenu
            user={user}
            onRefresh={onRefresh}
            onOpenToken={onOpenToken}
            onOpenReport={onOpenReport}
            onOpenSettings={onOpenSettings}
          />
        </div>
      </nav>
    </div>
  );
}
