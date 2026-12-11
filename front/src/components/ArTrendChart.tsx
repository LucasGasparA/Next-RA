/** "Histórico da nota AR" — app.py render_ar_trend_panel + tooltip `.chart-tooltip` do TABS_JS. */
import { Fragment, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { pyFixed, scoreColor } from '../lib/format';
import type { Snapshot } from '../types';

const WIDTH = 640;
const HEIGHT = 160;
const PAD = 24;

interface Tip {
  text: string;
  clientX: number;
  clientY: number;
}

function ChartTooltip({ tip }: { tip: Tip | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !tip) return;
    let x = tip.clientX + 14;
    const y = tip.clientY + 14;
    if (x + 220 > window.innerWidth) x = tip.clientX - 14 - el.offsetWidth;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }, [tip]);
  return createPortal(
    <div ref={ref} className="chart-tooltip" hidden={tip === null}>
      {tip?.text}
    </div>,
    document.body,
  );
}

export function ArTrendChart({ snapshots }: { snapshots: Snapshot[] }) {
  const [tip, setTip] = useState<Tip | null>(null);
  const usable = snapshots.filter((s): s is Snapshot & { ar: number } => s.ar !== null);
  const n = usable.length;
  // Python: len(snapshots) < 2 → mensagem; com 0 pontos usáveis o Python quebraria (usable[0]).
  const enough = snapshots.length >= 2 && n > 0;

  const x = (i: number): number => (n > 1 ? PAD + (WIDTH - 2 * PAD) * (i / (n - 1)) : WIDTH / 2);
  const y = (v: number): number => HEIGHT - PAD - (HEIGHT - 2 * PAD) * (v / 10); // AR é sempre 0-10

  function onMove(e: MouseEvent<SVGSVGElement>) {
    const target = e.target instanceof Element ? e.target.closest('[data-tip]') : null;
    const text = target?.getAttribute('data-tip');
    setTip(text ? { text, clientX: e.clientX, clientY: e.clientY } : null);
  }

  return (
    <div className="panel">
      <p className="panel-title">Histórico da nota AR</p>
      <p className="panel-note">Um ponto por dia em que o painel foi atualizado · eixo fixo de 0 a 10</p>
      {enough ? (
        <>
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
            style={{ width: '100%', height: 'auto', display: 'block' }}
            onMouseMove={onMove}
            onMouseLeave={() => setTip(null)}
          >
            <polyline
              points={usable.map((s, i) => `${pyFixed(x(i), 1)},${pyFixed(y(s.ar), 1)}`).join(' ')}
              fill="none"
              stroke="var(--violet)"
              strokeWidth="2"
            />
            {usable.map((s, i) => {
              const cx = pyFixed(x(i), 1);
              const cy = pyFixed(y(s.ar), 1);
              return (
                <Fragment key={s.date}>
                  <circle cx={cx} cy={cy} r="3.5" fill={scoreColor(s.ar)} style={{ pointerEvents: 'none' }}></circle>
                  {/* círculo invisível maior por cima só pra facilitar acertar o hover */}
                  <circle
                    className="chart-point"
                    cx={cx}
                    cy={cy}
                    r="9"
                    fill="transparent"
                    style={{ cursor: 'pointer' }}
                    data-tip={`${s.date} · AR ${pyFixed(s.ar, 2)} · ${s.label ?? 'None'}`}
                  ></circle>
                </Fragment>
              );
            })}
          </svg>
          <div className="proj-progress-top">
            <span>{usable[0]?.date}</span>
            <span>{usable[n - 1]?.date}</span>
          </div>
          <ChartTooltip tip={tip} />
        </>
      ) : (
        <p className="empty">
          Ainda não há histórico suficiente — volte depois de atualizações em pelo menos dois dias diferentes.
        </p>
      )}
    </div>
  );
}
