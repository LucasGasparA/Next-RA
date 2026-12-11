# Extensão do Next RA (Chromium)

Busca as reclamações da Next Fit no Reclame Aqui **de dentro do seu navegador**,
quando alguém clica em **Atualizar agora** no Next RA. Não há token para copiar
nem atualização automática.

## Por que uma extensão

O Reclame Aqui coloca toda chamada feita por servidor atrás de um desafio do
Cloudflare ("Just a moment…", HTTP 403). Então o servidor do Next RA não consegue
buscar nada. Dentro de uma aba do RA já logada, porém, o próprio site guarda um
token válido (`localStorage` `tk`) e a busca de reclamações funciona normalmente.

## Como funciona

1. No Next RA, menu ⋮ → **Atualizar agora**. A página manda `{type: "sync"}` para a
   extensão (só as origens `https://nextra.up.railway.app` e `http://localhost`
   são aceitas).
2. A extensão usa uma aba `https://www.reclameaqui.com.br/*` aberta. Se não houver
   (ou se o token dela estiver vencido), abre
   `https://www.reclameaqui.com.br/area-da-empresa/` em segundo plano.
3. Nessa aba, no contexto da página, roda `fetchAllInPage` (`sync-logic.js`): lê o
   `tk` do site e pagina a API de reclamações do jeito que o site faz.
4. Devolve `{ok: true, items, complete}` para a página do Next RA, que envia ao
   servidor. Se ela mesma abriu a aba, fecha no fim.

Se o RA não estiver logado, a resposta é `{error: "not_logged_in"}` e o Next RA
pede para você fazer login na área da empresa e tentar de novo.

## Instalar (modo desenvolvedor)

1. Baixe esta pasta (`extensao/`) do
   [repositório](https://github.com/LucasGasparA/Next-RA/tree/main/extensao).
2. Abra `chrome://extensions` (no Edge: `edge://extensions`, no Brave: `brave://extensions`).
3. Ative o **Modo do desenvolvedor** (canto superior direito).
4. Clique em **Carregar sem compactação** e selecione a pasta `extensao/`.

Se você já tinha a versão antiga ("RA Token Capturer"), clique em **Recarregar**
nela (ou remova e carregue de novo): o ID continua o mesmo.

O ID da extensão é fixo (campo `key` do `manifest.json`):
`cfbknkjpoemgbcibhadpolekmhidnnin`. O servidor do Next RA precisa ter esse
valor na variável `RA_EXTENSION_ID`.

## Uso

1. Faça login no Reclame Aqui como empresa (área da empresa) neste navegador.
2. No Next RA, menu ⋮ → **Atualizar agora**. Pronto.

O popup da extensão só mostra a versão; toda a ação começa no Next RA.

## Arquivos

- `manifest.json`: MV3, permissão `scripting` e acesso a `*.reclameaqui.com.br` (sem `tabs`).
- `background.js`: recebe `ping`/`sync`, escolhe ou abre a aba e roda a busca.
- `sync-logic.js`: `fetchAllInPage`, autocontida (é serializada pelo `executeScript`).
- `token-logic.js`: lista de origens que podem falar com a extensão.
- Testes: `back/test/extension/`.
