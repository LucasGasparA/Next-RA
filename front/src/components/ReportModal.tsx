/** Modal "Relatório de coordenação" — main.py reportModal + openReportModal/copyReportMarkdown. */
import { useEffect, useRef, useState } from 'react';
import { Modal } from './Modal';

export function ReportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const outRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setText('');
    setError(null);
    setCopied(false);
    (async () => {
      try {
        const r = await fetch('/api/report/markdown', { credentials: 'same-origin' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const body = await r.text();
        if (alive) setText(body);
      } catch (e) {
        if (alive) setError('Erro ao gerar relatório: ' + String(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      outRef.current?.select();
      document.execCommand('copy');
    }
    setCopied(true);
  }

  return (
    <Modal open={open} onClose={onClose} title="Relatório de coordenação" wide>
      <p className="panel-note">
        Markdown pronto pra colar no Notion — campos sem dado no RA ficam com <code>_(preencher)_</code>.
      </p>
      <p style={{ color: 'var(--coral)', fontSize: 12, margin: '0 0 10px' }} id="reportModalError" hidden={error === null}>
        {error}
      </p>
      <textarea
        ref={outRef}
        id="reportModalOutput"
        className="report-output"
        readOnly
        placeholder="Carregando..."
        value={text}
      ></textarea>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Fechar
        </button>
        <button type="button" className="btn" id="reportModalCopy" onClick={() => void copy()}>
          {copied ? 'Copiado!' : 'Copiar'}
        </button>
      </div>
    </Modal>
  );
}
