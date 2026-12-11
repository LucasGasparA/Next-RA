import { Modal } from './Modal';

/** Passos para instalar a extensão do Next RA (precisa dela para o "Atualizar agora"). */
export function ExtensionInstallModal({ open, outdated, onClose }: { open: boolean; outdated?: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title={outdated ? 'Atualize a extensão do Next RA' : 'Instale a extensão do Next RA'}>
      {outdated ? (
        <p className="panel-note" style={{ marginBottom: 6 }} role="alert">
          Atualize a extensão: em chrome://extensions remova a antiga e carregue a pasta extensao (versão 1.2).
        </p>
      ) : (
        <p className="panel-note" style={{ marginBottom: 6 }}>
          Não encontrei a extensão neste navegador. Ela busca as reclamações no Reclame Aqui (logado neste navegador)
          quando você clica em Atualizar agora. Para instalar:
        </p>
      )}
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
