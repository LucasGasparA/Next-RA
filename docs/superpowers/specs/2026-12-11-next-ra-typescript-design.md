# Next RA em TypeScript — design

**Data:** 2026-12-11

## Objetivo

Reescrever o Next RA (hoje em Python/Flask, cerca de 4.500 linhas) como monorepo TypeScript: React no front, Node no back e Postgres. A stack segue o padrão das ferramentas do Lucas. O comportamento e o visual continuam os mesmos, e entra uma mudança: o login passa a ser feito com Google, e há uma tela de Acessos e permissões.

## Decisões (tomadas com o usuário)

| Tema | Decisão |
| --- | --- |
| Estrutura | Monorepo com npm workspaces: `back/` (Node + Express + TS) e `front/` (React + Vite + TS). É **1 serviço** no Railway: o Express serve a API e o build do React. |
| Banco | Postgres com **Prisma**, migrations versionadas. |
| Visual | **Manter o atual**: o CSS de `main.py` (`CSS`, `FONT_LINKS`) é portado como está. Mesmas abas, cards, tema claro/escuro, menu kebab, modais e toasts. |
| Login | **Só Google** (o login por senha deixa de existir). |
| Docker | Não usar. O Railway faz o build com Railpack/Nixpacks a partir do `package.json`. |

## O que é a especificação das regras de negócio

O código Python atual **é a especificação** das regras. Cada função portada tem que produzir a mesma saída que a original para a mesma entrada. Os pontos principais:

- `main.py:116-276`: integração com o Reclame Aqui (renovação do token, paginação e a flag de coleta completa ou parcial).
- `main.py:336-404`: `merge_complaints`. Uma reclamação só é desativada quando a coleta está completa, e as manuais nunca são desativadas.
- `main.py:407-461`: reclamação manual (validações e mensagens de erro).
- `main.py:467-570`: filtro de exportação, CSV (`;` e BOM) e PDF (paisagem A4, 7 colunas).
- `main.py:576-911`: métricas (IR, MA, IS, IN e AR), faixas de reputação, RA1000, janela do AR com 1 mês de defasagem, projeção, evolução mensal de 7 meses, origens/canais/status e volume diário dos últimos 14 dias com movimento.
- `main.py:918-1069`: relatório de coordenação em Markdown, com o texto exato.
- `main.py:1075-1110`: `score_color`, `pct_color`, rótulos e cores de status.
- `main.py:1116-2107` e `main.py:2108-2900`: CSS, JS e HTML do painel (layout a reproduzir em React).
- `store.py`: listas gerenciadas (origens, motivos e responsáveis), status customizados com a paleta de cores, renomear com propagação, bloqueio de exclusão quando o item está em uso, origens múltiplas.
- `app.py`: rotas da API (os contratos JSON viram a referência das rotas novas), histórico diário do AR (`ar_history.py`: um snapshot por dia, upsert) e token cifrado (`token_store.py`).

## Login com Google e permissões (novo)

- **Super admins** vêm da variável `SUPER_ADMINS` (e-mails separados por vírgula). Em produção: `marcos.borges@nextfit.com.br,lucas.gaspar@nextfit.com.br`. Sempre têm acesso e não aparecem como removíveis.
- **Papéis** na tabela `users`:
  - `admin`: usa o painel e gerencia os acessos.
  - `usuario`: só usa o painel.
- **Tela "Acessos e permissões"** (`/acessos`), só para super e admin:
  - liberar um e-mail com um papel;
  - trocar o papel;
  - remover o acesso;
  - mostrar quem liberou, quando, e o último login.
- Ninguém remove ou rebaixa a si mesmo. Super admins não são alteráveis pela tela.
- A permissão é **conferida no banco a cada request**: remover alguém derruba a sessão na hora.
- Só entra quem tem o e-mail verificado (`email_verified`).
- "Atualizar agora" fica disponível para **todos os papéis** (não há mais token para trocar; ver abaixo).

## Fora de escopo

- Migrar dados: o banco de produção está vazio (o token nunca foi configurado).
- A extensão do navegador (`extensao/`) continua em JavaScript puro (sem build). Ela muda de papel: ver a seção abaixo.
- O CLI local do `main.py` (`--serve`, `--demo`, modo legado) deixa de existir.

## Conectar ao Reclame Aqui pelo próprio sistema (revisado em 2026-12-11)

**Por que mudou.** O Reclame Aqui põe todas as chamadas feitas por servidor atrás de um desafio gerenciado do Cloudflare (HTTP 403 "Just a moment…"): tanto a renovação do token (`www.reclameaqui.com.br/auth/token` e `auth.reclameaqui.com.br/.../openid-connect/token`) quanto a busca de reclamações. O servidor do Next RA, portanto, **nunca** consegue renovar o token nem buscar dados. Não tentamos contornar o Cloudflare (nada de imitar TLS, navegador headless ou repassar cookies ao servidor). O fluxo antigo (`refresh_token` capturado pela extensão, guardado cifrado no banco, `/api/token`, `/setup`, "Trocar token", `ENCRYPTION_KEY`) foi removido.

**O que funciona.** Dentro de uma aba logada do RA (`https://www.reclameaqui.com.br/area-da-empresa/…`), no contexto da página, `localStorage.getItem('tk')` tem o access token do próprio site (JWT do realm `reclameaqui-company`, ~1 h, renovado pelo site). Com ele, a mesma chamada que o site faz a `iosearch.reclameaqui.com.br/raichu-io-site-search-v1/complains/company` responde normalmente.

**Decisão do usuário.** A atualização acontece **só quando alguém clica em "Atualizar agora"**. Não há atualização periódica nem automática, e o servidor não faz nenhuma chamada ao Reclame Aqui.

**Fluxo:**
1. No menu ⋮ (todos os papéis), "Atualizar agora": a página lê `GET /api/config` (`raExtensionId`) e faz `ping` na extensão. Sem extensão: modal com os passos de instalação. Com extensão: manda `{type: "sync"}` (espera até 3 min) e mostra "Atualizando a partir do Reclame Aqui…".
2. A extensão (1.2, mesmo ID `cfbknkjpoemgbcibhadpolekmhidnnin` pelo `key` do manifest; só aceita mensagens das origens do Next RA) procura uma aba `https://www.reclameaqui.com.br/*`. Se não houver (ou se o token dela estiver vencido), abre `https://www.reclameaqui.com.br/area-da-empresa/` em segundo plano e espera carregar. Roda `fetchAllInPage` (`extensao/sync-logic.js`) com `chrome.scripting.executeScript` no world `MAIN`: lê `tk`, devolve `{error: "not_logged_in"}` se faltar ou estiver vencido, senão pagina como o antigo `fetchAllComplaints` (index de 10 em 10, sem duplicadas por `id || legacyId`, para em página vazia ou sem nada novo, `complete` quando atinge `count`). Fecha a aba só se foi ela que abriu.
3. A página manda `POST /api/ingest {items, complete}` (qualquer papel logado; até 20 000 itens, corpo até 10 MB). O servidor faz o mesmo merge de antes, sob o `dbMutex`, sem tocar nos campos do usuário (origens, categoria, responsável), grava `last_sync` e o snapshot do AR, e responde `{ok: true, total_ativas}`. A página recarrega o painel e mostra "Atualizado: N reclamações".
4. Erros: `not_logged_in` → "Faça login no Reclame Aqui (área da empresa) neste navegador e tente de novo."; `http` → "O Reclame Aqui recusou a busca (status X). Tente de novo em instantes."; sem resposta em 3 min → "O Reclame Aqui demorou para responder. Tente de novo."

**Requisito de uso:** Chrome (ou Edge/Brave) com a extensão instalada e o Reclame Aqui (área da empresa) logado nesse navegador. Sem dados ainda, o painel mostra: "Ainda não há dados. Clique em ⋮ → Atualizar agora (precisa da extensão do Next RA e do Reclame Aqui logado neste navegador)."

**Modo demo** (`RADAR_DEMO=1`): "Atualizar agora" chama `POST /api/refresh`, que carrega `back/fixtures/sample_response.json` pelo mesmo caminho do ingest, sem extensão. Fora do demo, `/api/refresh` responde `410 {ok: false, error: "Use Atualizar agora com a extensão."}`.
