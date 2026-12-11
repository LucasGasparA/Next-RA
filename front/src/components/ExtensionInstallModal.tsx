import { Modal } from './Modal';

/** Passos para instalar a extensão do Next RA (precisa dela para o "Atualizar agora"). */
export function ExtensionInstallModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Instale a extensão do Next RA">
      <p className="panel-note" style={{ marginBottom: 6 }}>
        Não encontrei a extensão neste navegador. Ela busca as reclamações no Reclame Aqui (logado neste navegador) quando
        você clica em Atualizar agora. Para instalar:
      </p>
      <ol style={{ margin: '0 0 14px', paddingLeft: 18, fontSize: 13, lineHeight: 1.6 }}>
        <li>
          Baixe a pasta <code>extensao</code> do{' '}
          <a href="https://github.com/LucasGasparA/Next-RA/tree/main/extensao" target="_blank" rel="noopener noreferrer">
            repositório
          </a>
          .
        </li>
        <li>
          Abra <code>chrome://extensions</code> e ative o Modo do desenvolvedor.
        </li>
        <li>Clique em Carregar sem compactação e escolha a pasta.</li>
        <li>Faça login no Reclame Aqui (área da empresa) e clique em Atualizar agora de novo.</li>
      </ol>
      <div>
        <button type="button" className="btn" onClick={onClose}>
          Entendi
        </button>
      </div>
    </Modal>
  );
}
