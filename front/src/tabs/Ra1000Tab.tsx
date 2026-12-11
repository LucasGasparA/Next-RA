/** Aba "RA1000" — main.py render_dashboard. */
import type { DashboardData } from '../types';

export function Ra1000Tab({ data }: { data: DashboardData }) {
  const ra = data.ar.ra1000;
  const eligible = ra.eligible_numerically;
  const summary =
    `${ra.met}/${ra.total} critérios numéricos batem` +
    (eligible ? ' · elegível ao RA1000 (falta auditoria/cadastro do RA)' : '');
  return (
    <>
      <div className="panel">
        <div className="ra1000-hero">
          <div className={eligible ? 'ra1000-hero-badge ra1000-hero-badge--ok' : 'ra1000-hero-badge'}>{'\u{1F3C6}'}</div>
          <div>
            <div className="ra1000-hero-value">
              {ra.met}/{ra.total}
            </div>
            <div className="ra1000-hero-label">critérios do Selo RA1000 batendo</div>
            <div style={{ marginTop: 8 }}>
              {eligible ? (
                <span className="pill" style={{ background: 'var(--mint)', color: '#05230F' }}>
                  Elegível numericamente
                </span>
              ) : (
                <span className="pill" style={{ background: 'var(--border-strong)', color: 'var(--ink-soft)' }}>
                  Ainda não elegível
                </span>
              )}
            </div>
          </div>
        </div>
        <p className="panel-note" style={{ margin: '16px 0 0' }}>
          calculado na mesma janela de 6 meses do AR (blog.reclameaqui.com.br/selo-ra1000) · falta auditoria e cadastro
          pelo próprio Reclame Aqui pra confirmar o selo
        </p>
      </div>

      <div className="panel">
        <p className="panel-title">Critérios</p>
        <p className="panel-note">{summary}</p>
        <div className="ra1000-grid">
          {ra.criteria.map((crit) => (
            <div key={crit.label} className={crit.ok ? 'ra1000-card ra1000-card--ok' : 'ra1000-card'}>
              {crit.ok ? (
                <span className="ra1000-icon ra1000-icon--ok">✓</span>
              ) : (
                <span className="ra1000-icon ra1000-icon--pending">–</span>
              )}
              <div className="ra1000-card-value">{crit.value}</div>
              <div className="ra1000-card-label">{crit.label}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
