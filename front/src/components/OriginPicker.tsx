/** Seletor de múltiplas origens da tabela de reclamações — `build_origin_picker` + `onOriginCheckboxChange`. */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, errMessage } from '../api';
import { originSummary } from '../lib/complaints';
import { useToast } from './Toast';

interface Props {
  cid: string;
  current: string[];
  options: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const MENU_WIDTH = 200;

export function OriginPicker({ cid, current, options, open, onOpenChange }: Props) {
  const [checked, setChecked] = useState<string[]>(current);
  const [pos, setPos] = useState({ top: 0, left: 8 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const qc = useQueryClient();

  // Dados novos do servidor substituem o estado otimista.
  const currentKey = current.join('\u0000');
  useEffect(() => {
    setChecked(current);
  }, [currentKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || btnRef.current?.parentElement?.contains(t)) return;
      onOpenChange(false);
    };
    const onScroll = () => onOpenChange(false);
    document.addEventListener('click', onClick);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, onOpenChange]);

  function toggle() {
    if (!open && btnRef.current) {
      // positionFloatingMenu(menu, btn, {align: 'left', width: 200})
      const r = btnRef.current.getBoundingClientRect();
      let left = Math.max(8, r.left);
      if (left + MENU_WIDTH > window.innerWidth - 8) left = window.innerWidth - MENU_WIDTH - 8;
      setPos({ top: r.bottom + 8, left });
    }
    onOpenChange(!open);
  }

  async function onBoxChange(name: string, isChecked: boolean) {
    // Mantém a ordem das opções, como o Python lê os checkboxes do menu.
    const next = options.filter((o) => (o === name ? isChecked : checked.includes(o)));
    setChecked(next);
    try {
      await api.post('/api/tag', { id: cid, tags: next });
      toast.show('Origem salva', 'ok');
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      toast.show('Erro ao salvar origem: ' + errMessage(err), 'error');
    }
  }

  const pickerId = `op-${cid}`;
  return (
    <div className="origin-picker">
      <button ref={btnRef} type="button" className="origin-picker-btn" data-picker-id={pickerId} onClick={toggle}>
        {originSummary(checked)}
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="origin-picker-menu"
            data-for={pickerId}
            style={{ top: pos.top, left: pos.left, right: 'auto' }}
          >
            {options.map((t) => (
              <label key={t}>
                <input
                  type="checkbox"
                  value={t}
                  checked={checked.includes(t)}
                  onChange={(e) => void onBoxChange(t, e.target.checked)}
                />{' '}
                {t}
              </label>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
