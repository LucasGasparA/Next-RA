import { useQueryClient } from '@tanstack/react-query';
import { ConnectRaButton } from './ConnectRaButton';
import { Modal } from './Modal';
import { useToast } from './Toast';
import { TokenForm } from './TokenForm';

export function TokenModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  return (
    <Modal open={open} onClose={onClose} title="Trocar token">
      <p className="panel-note">
        Cole o novo refresh_token — ele substitui o atual e dispara uma atualização imediata.
      </p>
      <ConnectRaButton
        onConnected={() => {
          void qc.invalidateQueries({ queryKey: ['dashboard'] });
          onClose();
        }}
      />
      <p className="panel-note" style={{ marginTop: 14 }}>
        Ou cole o token manualmente:
      </p>
      <TokenForm
        autoFocus
        onCancel={onClose}
        onSuccess={() => {
          toast.show('Token atualizado com sucesso.', 'ok');
          void qc.invalidateQueries({ queryKey: ['dashboard'] });
          onClose();
        }}
      />
    </Modal>
  );
}
