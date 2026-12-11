import { Link } from 'react-router';

/** Tela de Acessos e permissões: o conteúdo entra na Task 11. */
export function AccessPage() {
  return (
    <>
      <div className="bg-glow"></div>
      <div className="acc-wrap">
        <div className="acc-head">
          <h1 className="acc-title">Acessos e permissões</h1>
          <Link className="acc-back" to="/">
            ← Voltar
          </Link>
        </div>
      </div>
    </>
  );
}
