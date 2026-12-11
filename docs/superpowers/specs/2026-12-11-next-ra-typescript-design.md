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
- Trocar o token do Reclame Aqui (`/setup` e "Trocar token") fica restrito a **admin e super**.

## Fora de escopo

- Migrar dados: o banco de produção está vazio (o token nunca foi configurado).
- A extensão do navegador (`extensao/`), que já é JavaScript e não fala com o app, fica como está.
- O CLI local do `main.py` (`--serve`, `--demo`, modo legado) deixa de existir.

## Conectar ao Reclame Aqui pelo próprio sistema (novo)

**Limite técnico.** O token de longa duração (`refresh_token` com `scope=openid offline_access`) só é emitido quando a **requisição de login** do RA pede esse escopo. A extensão atual (`extensao/content-main.js`) faz isso: ela intercepta o `/auth/token` na página do RA e injeta o `scope`. Uma página em outro domínio, como o Next RA no Railway, não consegue ler cookies, storage nem respostas do `reclameaqui.com.br`, nem alterar o login de lá: o navegador bloqueia. Por isso a extensão continua necessária, instalada **uma única vez**.

**Fluxo novo** (sem copiar e colar token):
1. Em `/setup` e em "Trocar token", o botão **"Conectar ao Reclame Aqui"** (só para admin e super):
   - pergunta à extensão se ela está instalada, via `chrome.runtime.sendMessage(EXTENSION_ID, {type: "ping"})`;
   - se não estiver, mostra as instruções de instalação;
   - se estiver, abre `https://www.reclameaqui.com.br/` (login da empresa) numa aba nova e fica esperando.
2. O usuário faz login no RA. A extensão captura o `refresh_token` como hoje.
3. A página do Next RA consulta a extensão (`{type: "getToken"}`, a cada 2 s por até 5 min). A extensão só responde a mensagens do domínio do Next RA (`externally_connectable`) e só entrega um token capturado **depois** do clique em "Conectar" (o `requestedAt` vem na mensagem). Ao receber, a página faz `POST /api/token`, o fluxo atual, que valida o token renovando-o com o RA, e mostra "Conectado".
4. Depois de entregue, a extensão apaga o token do `chrome.storage`.

A extensão ganha um `key` fixo no manifest (ID estável), `externally_connectable.matches` com o domínio do Next RA (mais `http://localhost:*/*` para desenvolvimento) e o handler `onMessageExternal`. O popup continua funcionando como alternativa manual, e o campo de colar o token também continua.
