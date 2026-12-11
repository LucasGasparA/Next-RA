import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: string;
  wide?: boolean;
  children: ReactNode;
  /** Com onSubmit o corpo vira um <form class="modal-form"> (como nos modais de formulário do Python). */
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
}

export function Modal({ open, onClose, title, wide, children, onSubmit }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  const heading = title && (
    <p className="panel-title" style={{ marginBottom: 6 }}>
      {title}
    </p>
  );

  return (
    <dialog
      ref={ref}
      className={'modal' + (wide ? ' modal--wide' : '')}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open &&
        (onSubmit ? (
          <form className="modal-form" onSubmit={onSubmit}>
            {heading}
            {children}
          </form>
        ) : (
          <div className="modal-form">
            {heading}
            {children}
          </div>
        ))}
    </dialog>
  );
}
