# Next RA em TypeScript — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reescrever o Next RA (Python/Flask) como monorepo TypeScript (React + Express + Prisma/Postgres), com o mesmo comportamento e visual, login com Google, tela de Acessos e conexão ao Reclame Aqui pela própria interface.

**Architecture:** O monorepo usa npm workspaces (`back/` e `front/`). O back é Express 5 em TS: domínio puro em `back/src/domain` (porte 1:1 das regras do `main.py`), persistência via Prisma em `back/src/repos`, rotas em `back/src/routes`. O front é React + Vite. Em produção, o Express serve `front/dist` e a API em `/api`, tudo num único serviço no Railway. A paridade das regras é garantida por **fixtures "golden" geradas pelo Python atual** antes de ele ser removido.

**Tech Stack:**
- Node 22, TypeScript 5 (strict), Express 5, Prisma 6, zod.
- `cookie-session` para a sessão, `google-auth-library` para o login, `pdfkit` para o PDF.
- Testes com vitest e supertest.
- Front: React 18, Vite 6, react-router 7, @tanstack/react-query 5.

**Spec:** `docs/superpowers/specs/2026-12-11-next-ra-typescript-design.md`

## Global Constraints

- **TypeScript estrito** (`"strict": true`) nos dois pacotes. Sem `any` implícito.
- **Proibido Docker** (sem Dockerfile nem compose). Build e start pelos scripts do `package.json` raiz.
- **Textos da interface em pt-BR**, iguais aos do Python (labels, mensagens de erro, toasts, textos do relatório).
- **Arredondamento igual ao `round()` do Python:** usar o helper `pyRound(x, nd)` (Task 2) em toda métrica e cor. Nunca usar `Math.round(x*100)/100`.
- **Meses por string:** chave de mês = `created.slice(0,7)` e dia = `created.slice(0,10)`, como no Python. Sem `Date` para agrupar.
- **"Agora" injetável:** toda função de domínio que depende do tempo recebe `now: Date`. Nas rotas, `now` = horário de `America/Sao_Paulo`, via helper `nowSaoPaulo()`, que devolve um `Date` cujos campos locais (ano, mês, dia) refletem São Paulo.
- **Já configuradas no Railway:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `PUBLIC_URL=https://nextra.up.railway.app`, `SUPER_ADMINS`. O cliente OAuth tem redirects para `https://nextra.up.railway.app`, `https://web-production-313c0903.up.railway.app` e `http://localhost:8080` (todos em `/auth/google/callback`).
- **Variáveis de ambiente:** `DATABASE_URL`, `SESSION_SECRET` (64 hex), `ENCRYPTION_KEY` (32 bytes em base64), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SUPER_ADMINS`, `RADAR_DEMO` (`1` = usa `back/fixtures/sample_response.json`), `PUBLIC_URL` (produção: `https://nextra.up.railway.app`), `RA_EXTENSION_ID`.
- **Postgres local para testes sem Docker:** usar o `pgserver` do venv em `C:\Users\Lucas Gaspar\AppData\Local\Temp\claude\s\249241847217\scratchpad\pgvenv` (`pgrun.py <pasta>` imprime a URI), ou qualquer Postgres que o usuário tenha. Testes de integração leem `TEST_DATABASE_URL`.
- **Cuidado com o caminho:** a pasta do projeto tem um caractere mal codificado ("Ã\x81rea"). Use caminhos relativos a partir da raiz do repo. Nunca digite o caminho absoluto à mão.

## Review Focus

1. **Empate no arredondamento** (ex.: IR = 3,125%). O resultado tem que ser igual ao Python (3.12, half-even em binário). Teste `pyRound` na Task 2.
2. **Coleta parcial da API do RA** (count maior que o recebido, ou sem `count`). Nada pode ser desativado. Teste na Task 3 (`mergeComplaints`) e na Task 4 (`fetchAllComplaints` com `complete=false`).
3. **Título com `<script>`, `&` ou aspas** vindo da API. O React escapa por padrão. Proibido `dangerouslySetInnerHTML` com dado de reclamação. O PDF não pode quebrar com travessão, reticências ou aspas tipográficas (`pdfSafe`, Task 3).
4. **Acesso removido com sessão aberta.** O próximo request recebe 401 (API) ou redirect (página). Teste na Task 6.
5. **Token do RA inválido colado ou entregue pela extensão.** Não pode ficar salvo, e a mensagem de erro do RA é exibida. Teste na Task 4.

---

### Task 1: Gerar as fixtures golden a partir do Python (antes de qualquer porte)

**Files:**
- Create: `scripts/golden/make_golden.py`
- Create: `back/test/golden/*.json` e `back/test/golden/*.md`, `*.csv`

**Interfaces:**
- Produces: `back/test/golden/db.json` (o dict `db` de entrada), mais `dashboard_<caso>.json`, `report_<caso>.md` e `export_<caso>.csv` para dois casos de `now`: `2026-09-20T12:00:00` (caso `sep`) e `2026-12-11T09:00:00` (caso `dec`).

- [ ] **Step 1:** Escrever `make_golden.py`. Ele importa `main` do repo, monta o `db` a partir de `sample_response.json` via `main.merge_complaints(db_vazio, data, complete=True)`, onde `db_vazio` é o dict padrão de `main.load_db()` sem arquivo (`main.py:322-331`). Travar o relógio substituindo `main.datetime` por uma subclasse cuja `now()` devolve `2026-09-20T12:00:00`, e acrescenta:
  - 2 reclamações manuais via `main.build_manual_complaint`: uma com nota 7.5, `solved` true e origens `["CSM","Aluno"]`; outra sem nota, status `"Moderada"`;
  - 1 reclamação desativada (`deactivated_at` preenchido);
  - `tag_origem`, `categoria` e `responsavel` em 5 reclamações;
  - `monthly_overrides["2026-08"] = {"sla": "8 dias e 5 horas"}`.

  Para cada caso, salvar: `build_dashboard_data(db, now)` (com datetime serializado em ISO), `generate_coordinator_report_markdown(db, now)`, `generate_complaints_csv(filter_complaints_for_export(db, "2026-04-01", None, None, None, None), combined_status_labels(...))`. Salvar também `score_color` e `pct_color` para os valores `[None, 0, 2.5, 5, 7.25, 10]`, e `round` para `[3.125, 2.675, 0.5, 1.5, 12.345]` com 2 casas, em `misc.json`.
- [ ] **Step 2:** Rodar `python scripts/golden/make_golden.py` e conferir que os arquivos existem e que `dashboard_sep.json` tem `total_active` > 0 e `ar.ar` diferente de null.
- [ ] **Step 3:** Commit: `chore: fixtures golden geradas do Python para validar o porte`.

### Task 2: Scaffold do monorepo, Prisma e utilitários de base

**Files:**
- Create: `package.json` (workspaces `back` e `front`; scripts `dev`, `build`, `start`, `test`), `.nvmrc` (`22`), `.gitignore` (mais `node_modules`, `dist`, `.env`)
- Create: `back/package.json`, `back/tsconfig.json`, `back/vitest.config.ts`, `back/prisma/schema.prisma`, `back/src/env.ts`, `back/src/db.ts`, `back/src/server.ts`, `back/src/app.ts`, `back/src/lib/pyRound.ts`, `back/src/lib/time.ts`
- Test: `back/test/lib/pyRound.test.ts`, `back/test/health.test.ts`

**Interfaces:**
- Produces: `pyRound(x: number, nd?: number): number`; `nowSaoPaulo(): Date`; `env` (objeto zod-validado); `prisma` (PrismaClient singleton); `createApp(): express.Express` (sem `listen`, para supertest); `GET /api/health` → `{ ok: true }`.
- Prisma models (nomes exatos):
  - `Complaint { id String @id; data Json; origins String[]; categoria String?; responsavel String?; firstSeen DateTime; lastSeen DateTime; deactivatedAt DateTime? }`
  - `Tag`, `Categoria`, `Responsavel`: `{ name String @id; position Int }`
  - `CustomStatus { name String @id; color String; position Int }`
  - `MonthlyOverride { monthKey String @id; sla String? }`
  - `ArSnapshot { date DateTime @id @db.Date; at DateTime; ar Decimal?; ma Decimal?; ir Decimal?; isPct Decimal?; inPct Decimal?; label String?; labelColor String?; windowStart String?; windowEnd String?; nEvaluated Int?; total Int? }`
  - `Setting { key String @id; value String }`
  - `User { email String @id; role String; addedBy String?; addedAt DateTime @default(now()); lastLogin DateTime? }`

- [ ] **Step 1:** Teste de `pyRound`: cada valor de `misc.json` (`round`) bate exatamente.
- [ ] **Step 2:** Rodar `npm test -w back` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar `pyRound`. Usar a representação decimal exata do double: `x.toPrecision(20)`, decidir pelo dígito seguinte e fazer half-even só quando a sobra for exatamente 5 seguido de zeros.
- [ ] **Step 4:** Teste de health com supertest e `createApp()` → `200 { ok: true }`. Implementar o app (o JSON parser já vem no Express 5) e `server.ts` (`listen(env.PORT ?? 8080)`; em produção, `express.static('front/dist')` mais fallback SPA para rotas que não comecem com `/api` nem `/auth`).
- [ ] **Step 5:** `npx prisma migrate dev --name init` contra o Postgres local; a migration é gerada em `back/prisma/migrations`.
- [ ] **Step 6:** `npm test -w back` → PASS. Commit: `feat: scaffold do monorepo TS com Prisma`.

### Task 3: Domínio — métricas, merge, manual, exportação e relatório (puro)

**Files:**
- Create: `back/src/domain/types.ts`, `back/src/domain/constants.ts`, `back/src/domain/metrics.ts`, `back/src/domain/merge.ts`, `back/src/domain/manual.ts`, `back/src/domain/export.ts`, `back/src/domain/report.ts`, `back/src/domain/colors.ts`
- Copy: `sample_response.json` → `back/fixtures/sample_response.json`
- Test: `back/test/domain/*.test.ts`

**Interfaces:**
- Consumes: `pyRound`.
- Produces (o `Db` replica o dict do Python; os nomes de campos JSON ficam iguais aos do Python, em snake_case, porque o front consome esse formato):
  - `type ComplaintRecord` (campos da API + `id`, `tag_origem: string[]`, `categoria`, `responsavel`, `first_seen`, `last_seen`, `deactivated_at`, `source?`)
  - `type Db = { tags: string[]; categorias: string[]; responsaveis: string[]; custom_statuses: {name:string;color:string}[]; complaints: Record<string, ComplaintRecord>; monthly_overrides: Record<string,{sla:string|null}>; last_sync?: {at:string;complete:boolean;fetched:number} }`
  - `buildDashboardData(db: Db, now: Date): DashboardData` (mesmas chaves do Python; `updated_at` em ISO string)
  - `mergeComplaints(db: Db, fetched: RawComplaint[], complete: boolean, now: Date): Db`
  - `buildManualComplaint(fields: unknown, knownStatuses: Set<string>, now: Date, newId: () => string): ComplaintRecord` (lança `ManualComplaintError` com as mensagens do Python)
  - `filterComplaintsForExport(db, {start,end,status,origem,categoria,responsavel}): ComplaintRecord[]`
  - `generateComplaintsCsv(rows, statusLabels): string`
  - `pdfSafe(s: string): string`
  - `generateCoordinatorReportMarkdown(db: Db, now: Date): string`
  - `scoreColor(v: number|null): string`, `pctColor`, `STATUS_LABELS`, `STATUS_COLORS`, `combinedStatusLabels`, `combinedStatusColors`
  - `originsOf(c): string[]`

- [ ] **Step 1:** Testes golden. Carregar `db.json` e, para `sep` e `dec`:
  - `expect(buildDashboardData(db, now)).toEqual(golden)`;
  - `expect(generateCoordinatorReportMarkdown(db, now)).toBe(goldenMd)`;
  - CSV igual ao golden.

  Cores iguais às de `misc.json`.
- [ ] **Step 2:** Testes de `mergeComplaints`:
  - (a) `complete=false` nunca preenche `deactivated_at`;
  - (b) `complete=true` desativa quem sumiu, menos `source:"manual"`;
  - (c) reclamação que reaparece fica com `deactivated_at=null` e mantém `tag_origem`, `categoria`, `responsavel` e `first_seen`.
- [ ] **Step 3:** Testes de `buildManualComplaint` com as mensagens exatas: "Título é obrigatório.", "Status inválido.", "Data de criação inválida.", "Nota inválida.", "Nota precisa estar entre 0 e 10.". Teste de `pdfSafe("a—b…“c”")` === `'a-b..."c"'`.
- [ ] **Step 4:** `npm test -w back` → FAIL.
- [ ] **Step 5:** Portar `main.py:336-461`, `467-505`, `576-911`, `918-1110` mantendo a ordem das chaves e as regras. `statistics.mean` vira soma/len; `Counter` vira objeto com contagem na ordem de inserção. Atenção ao `sorted` estável do Python nas ordenações por `created`.
- [ ] **Step 6:** `npm test -w back` → PASS (todas as fixtures golden). Commit: `feat: domínio portado com paridade golden`.

### Task 4: Integração com o Reclame Aqui, token cifrado e ciclo de atualização

**Files:**
- Create: `back/src/ra/client.ts`, `back/src/ra/tokenCrypto.ts`, `back/src/services/refreshCycle.ts`, `back/src/lib/mutex.ts`
- Test: `back/test/ra/*.test.ts`, `back/test/services/refreshCycle.test.ts`

**Interfaces:**
- Produces:
  - `refreshAccessToken(refreshToken: string): Promise<{accessToken:string; refreshToken:string}>`. Em erro HTTP, lança `RaError` com a mesma mensagem do Python, sem a menção ao `refresh_token.txt`.
  - `fetchAllComplaints(accessToken: string): Promise<{items: RawComplaint[]; complete: boolean}>`. Mesmos URL, headers, body, `PAGE_SIZE=10`, dedupe e limite de 200000.
  - `encryptToken(plain: string): string` e `decryptToken(enc: string): string` (AES-256-GCM, formato `base64(iv|tag|ciphertext)`).
  - `runRefreshCycle(now: Date): Promise<DashboardData>`. Sob `dbMutex`, faz `loadDb`, `mergeComplaints`, `saveDb`, `buildDashboardData` e por fim `appendSnapshot`. A chamada HTTP fica fora do mutex. Em demo, usa `back/fixtures/sample_response.json` com `complete=true`.
  - `applyNewToken(token: string, now: Date): Promise<string|null>`. Salva, roda o ciclo, e em erro limpa o token e devolve a mensagem.
  - `dbMutex.run<T>(fn: () => Promise<T>): Promise<T>`.

- [ ] **Step 1:** Testes com `fetch` mockado (`vi.stubGlobal`):
  - paginação com `count=25` em 3 páginas → 25 itens e `complete=true`;
  - resposta sem `count` → `complete=false`;
  - página repetida (ids iguais) → para;
  - `refreshAccessToken` com 401 → `RaError` cuja mensagem contém "Falha ao renovar o token (401)";
  - token rotacionado é salvo cifrado.
- [ ] **Step 2:** Teste de ida e volta da criptografia; `decryptToken` de um texto adulterado lança erro.
- [ ] **Step 3:** Teste de `applyNewToken("invalido")` com o RA mockado em 400 → devolve a mensagem e `Setting refresh_token_enc` não existe. Usa os repos da Task 5: escrever este teste depois da Task 5, ou marcá-lo `it.todo` até lá.
- [ ] **Step 4:** Implementar. Rodar `npm test -w back` → PASS. Commit: `feat: cliente do Reclame Aqui e ciclo de atualização`.

### Task 5: Repositórios Prisma

**Files:**
- Create: `back/src/repos/complaints.ts`, `back/src/repos/lists.ts`, `back/src/repos/statuses.ts`, `back/src/repos/settings.ts`, `back/src/repos/snapshots.ts`, `back/src/repos/users.ts`, `back/src/repos/seed.ts`
- Test: `back/test/repos/*.test.ts` (usa `TEST_DATABASE_URL`; `beforeEach` trunca as tabelas)

**Interfaces:**
- Produces:
  - `loadDb(): Promise<Db>` e `saveDb(db: Db): Promise<void>`, equivalentes a `store.py:134-280`. `saveDb` faz upsert numa transação.
  - `ensureSeed()`: tags padrão `["Suporte Técnico","CSM","Aluno","Comercial","Produto"]` e status `Moderada #8B7FA3`, `Removida #FF6B6D`, só quando as tabelas estão vazias.
  - `type ListKind = "tags"|"categorias"|"responsaveis"`; `listNames(kind)`, `addName(kind, name)` (devolve a lista), `renameName(kind, old, new): Promise<boolean>`, `deleteName(kind, name)`.
  - `listStatuses()`; `addStatus(name)`, com cor `STATUS_COLOR_PALETTE[count % 7]` e paleta `["#8B7FA3","#FF6B6D","#5AC8C8","#D68C45","#6C8CD5","#B88BD6","#4FB0E0"]`; `renameStatus`; `deleteStatus`.
  - `setOrigins(id, origins): Promise<boolean>`, `setCategoria`, `setResponsavel`. Cada um adiciona o nome à lista gerenciada, como no Python.
  - `propagateRename(field: "tag_origem"|"categoria"|"responsavel"|"status", old, new): Promise<number>`. Para `tag_origem`, troca o valor e remove duplicata.
  - `countUsage(field, name): Promise<number>`; `insertManualComplaint(rec)`.
  - `getSetting`, `setSetting`, `deleteSetting`.
  - `appendSnapshot(ar, now)` (upsert por data) e `loadSnapshots()` (números como `number`).
  - `getUser(email)`, `listUsers()`, `addUser(email, role, addedBy): Promise<boolean>`, `setUserRole(email, role): Promise<boolean>`, `deleteUser(email)`, `touchLastLogin(email)`.

- [ ] **Step 1:** Testes:
  - `saveDb(golden db)` e depois `loadDb()` devolve o mesmo `db`;
  - renomear uma origem propaga sem duplicar (`["CSM","Aluno"]`, renomeando `Aluno`→`CSM`, vira `["CSM"]`);
  - `renameName` para um nome existente devolve false;
  - `countUsage` conta as origens múltiplas;
  - `appendSnapshot` duas vezes no mesmo dia deixa 1 linha;
  - `addUser` duplicado devolve false.
- [ ] **Step 2:** Implementar e rodar `npm test -w back` → PASS. Commit: `feat: repositórios Prisma`.

### Task 6: Login com Google, sessão e permissões

**Files:**
- Create: `back/src/auth/google.ts`, `back/src/auth/session.ts`, `back/src/auth/middleware.ts`, `back/src/routes/auth.ts`
- Test: `back/test/auth/*.test.ts`

**Interfaces:**
- Produces:
  - `type Role = "super"|"admin"|"usuario"`; `superAdmins(): Set<string>` (de `SUPER_ADMINS`, em minúsculas); `resolveRole(email): Promise<Role|null>`.
  - `requireAuth` middleware. Lê `req.session.email`, resolve o papel no banco **a cada request** e preenche `req.user = {email, name, role}`. Sem papel: limpa a sessão e devolve `401 {ok:false,error:"Acesso removido."}`.
  - `requireAdmin` → `403 {ok:false,error:"Você não tem permissão para isso."}` se o papel não for super nem admin.
  - Rotas:
    - `GET /auth/google` (state na sessão, `prompt=select_account`, scopes `openid email profile`, `redirect_uri = PUBLIC_URL + "/auth/google/callback"`);
    - `GET /auth/google/callback` (valida o state, troca o code, `verifyIdToken` com audience `GOOGLE_CLIENT_ID`, exige `email_verified`, resolve o papel e chama `touchLastLogin` se não for super; erros redirecionam para `/login?error=<state|google|unverified|not_allowed|config>`);
    - `POST /api/logout`;
    - `GET /api/me` → `{email,name,role}`.
    - `GET /auth/dev-login?email=` (para o desenvolvimento local sem Google): **só registrada quando `NODE_ENV !== "production"` e `DEV_LOGIN === "1"`**; mesmo assim passa por `resolveRole`.
  - `google.ts` exporta `exchangeCodeForIdentity(code, redirectUri): Promise<{email:string; emailVerified:boolean; name:string}>`, que é a função mockada nos testes.
  - Cookie da sessão: `httpOnly`, `sameSite:"lax"`, `secure` em produção, `maxAge` de 30 dias, chave `SESSION_SECRET`. Em produção, `app.set("trust proxy", 1)`.

- [ ] **Step 1:** Testes com `exchangeCodeForIdentity` mockado:
  - callback com state errado → redirect `/login?error=state`;
  - e-mail não liberado → `?error=not_allowed`;
  - `emailVerified=false` → `?error=unverified`;
  - super admin entra e `/api/me` devolve `role:"super"`;
  - usuário liberado entra; depois de `deleteUser`, o próximo `/api/me` dá 401;
  - `usuario` chamando uma rota com `requireAdmin` dá 403;
  - com `NODE_ENV=production`, `GET /auth/dev-login` dá 404.
- [ ] **Step 2:** Implementar, rodar os testes → PASS. Commit: `feat: login com Google e permissões`.

### Task 7: API completa (paridade com o app.py) e Acessos

**Files:**
- Create: `back/src/routes/dashboard.ts`, `back/src/routes/complaints.ts`, `back/src/routes/lists.ts`, `back/src/routes/token.ts`, `back/src/routes/exports.ts`, `back/src/routes/access.ts`, `back/src/export/pdf.ts`
- Test: `back/test/routes/*.test.ts`

**Interfaces:**
- Consumes: os repos (Task 5), o domínio (Task 3), `runRefreshCycle` e `applyNewToken` (Task 4), `requireAuth` e `requireAdmin` (Task 6).
- Produces (todas exigem `requireAuth`; os corpos e as respostas iguais ao `app.py` salvo onde indicado):
  - `GET /api/dashboard` → `{ data: DashboardData, snapshots, hasToken: boolean, demo: boolean }` (substitui o HTML renderizado)
  - `POST /api/refresh` → `{ok, total_ativas}` ou `500 {ok:false,error}`
  - `POST /api/token` (**admin**) `{refresh_token}` → `{ok}` ou `400 {ok:false,error}`
  - `POST /api/tag` `{id, tags[]}`, `POST /api/categoria` `{id, categoria}`, `POST /api/responsavel` `{id, responsavel}` → `{ok}` ou `404`
  - `GET|POST /api/tags|categorias|responsaveis` (POST `{name}`, com corte em 60 caracteres); `POST /api/<lista>/rename` `{old,new}`; `POST /api/<lista>/delete` `{name}`. Excluir algo em uso devolve `400` com "N reclamação(ões) usam isso — reatribua antes de excluir."
  - `GET|POST /api/statuses` (recusa nome de status nativo: "Esse nome já é um status nativo da API."), `/rename` (propaga `status`; recusa nativo), `/delete` (recusa nativo: "Status nativo não pode ser excluído.")
  - `POST /api/complaints/manual`
  - `GET /api/export/complaints?format=csv|pdf&start&end&status&origem&categoria&responsavel` (mesmos nomes de arquivo `reclamacoes_<inicio|start>_a_<fim|end>.<ext>`). PDF com pdfkit, A4 paisagem, título "Next RA - Reclamações", larguras de coluna `[90,35,30,32,15,35,35]` mm convertidas em pt, textos passados por `pdfSafe`.
  - `GET /api/report/markdown` (`text/markdown; charset=utf-8`)
  - Acessos (**admin**): `GET /api/access` → `{superAdmins: string[], users: User[]}`; `POST /api/access` `{email, role}`; `POST /api/access/role` `{email, role}`; `POST /api/access/delete` `{email}`. Mensagens de erro:
    - "Informe um e-mail válido.";
    - "Esse e-mail já tem acesso.";
    - "Super admins são definidos no servidor e não podem ser alterados aqui.";
    - "Você não pode remover nem rebaixar o seu próprio acesso.".

- [ ] **Step 1:** Testes supertest (com a sessão de teste criada por um helper que assina o cookie):
  - fluxo demo: `POST /api/refresh` dá `total_ativas` 20; `GET /api/dashboard` tem `data.total_active` 20;
  - CRUD de listas: renomear propaga e excluir em uso dá 400;
  - manual: válido dá ok; título vazio dá 400 com a mensagem;
  - export CSV começa com BOM e tem o cabeçalho `Título;Responsável;Criada em;Status;Nota;Origem;Motivo`;
  - PDF começa com `%PDF-`;
  - markdown começa com `## ➡️ Takeaways da reunião anterior`;
  - acessos: os 4 erros acima, `usuario` recebe 403 e admin consegue liberar e remover;
  - `/api/token` como `usuario` dá 403.
- [ ] **Step 2:** Implementar e rodar → PASS. Commit: `feat: API completa e acessos`.

### Task 8: Front — base, estilos, login, setup e shell

**Files:**
- Create: `front/package.json`, `front/vite.config.ts` (proxy de `/api` e `/auth` para `localhost:8080`), `front/index.html`, `front/src/main.tsx`, `front/src/App.tsx`, `front/src/api.ts`, `front/src/styles/app.css`, `front/src/components/{Dock,KebabMenu,Toast,InfoIcon,Modal}.tsx`, `front/src/pages/{LoginPage,SetupPage}.tsx`, `front/src/hooks/{useMe,useTheme}.ts`

**Interfaces:**
- Consumes: `/api/me`, `/api/dashboard`, `/api/token`, `/auth/google`.
- Produces:
  - `api.get<T>(path)` e `api.post<T>(path, body)` (redirecionam para `/login` em 401);
  - `<Modal open onClose title>` (baseado em `<dialog>`, como hoje);
  - `useToast()` (mantém a chave `sessionStorage` `nextRaToast`);
  - `useTheme()` (mantém a chave `localStorage` `nextRaTheme`);
  - rotas `/login`, `/setup`, `/`, `/acessos`.

- [ ] **Step 1:** Copiar `main.CSS` e o `AUTH_CSS` do `app.py` para `app.css` sem alterar nada, e acrescentar as classes `acc-*` (tela de Acessos) e `.google-btn` (botão de login) usando as variáveis de tema já existentes. Carregar as fontes de `main.FONT_LINKS` no `index.html`.
- [ ] **Step 2:** `LoginPage` igual à tela atual: botão "Entrar com Google" e mensagem por `?error=`, com os textos de `LOGIN_ERRORS` do `app.py` mais `revoked`.
- [ ] **Step 3:** `SetupPage`: textarea do token (como hoje) e o botão "Conectar ao Reclame Aqui" (Task 11). Shell: `Dock` com as 5 abas (`geral`, `mensal`, `volume`, `reclamacoes`, `ra1000`, aba salva em `localStorage nextRaTab`) e o menu kebab (tema, atualizar, relatório, configurações, e-mail + papel, "Acessos e permissões" só para admin, "Trocar token" só para admin, Sair).
- [ ] **Step 4:** Verificar com `npm run dev` e o back em modo demo: login (em dev, via `GET /auth/dev-login?email=` da Task 6, com `DEV_LOGIN=1`), troca de tema e de aba persistem. `npm run build -w front` sem erros de tipo. Commit: `feat: base do front`.

### Task 9: Front — abas Visão geral, Evolução mensal, Volume & canais e RA1000

**Files:**
- Create: `front/src/tabs/{GeneralTab,MonthlyTab,VolumeTab,Ra1000Tab}.tsx`, `front/src/components/{ArTrendChart,DailyBars,BreakdownList,MonthCompare}.tsx`, `front/src/lib/format.ts`

**Interfaces:**
- Consumes: `DashboardData` (tipo compartilhado: `front/src/types.ts` copiado de `back/src/domain/types.ts`) e `snapshots`.
- Produces: o markup e as classes iguais a `main.py:2600-2800` (o HTML de cada `tab-panel`), com os mesmos textos dos `info_icon`.

- [ ] **Step 1:** Portar painel por painel a partir de `render_dashboard` (`main.py:2108-2900`): hero do AR, KPIs, Projeção (virada de mês), Histórico da nota AR (SVG 640×160, eixo fixo 0–10, tooltip `data-tip`), Volume diário, Origem interna, Canal de abertura, Status, Evolução mensal, Comparar dois meses, Critérios do RA1000. `format.ts`: `fmt(v, suffix)`, `brNum`.
- [ ] **Step 2:** Verificar no navegador, lado a lado com o Python rodando em demo (antes da remoção na Task 12): mesmos números e cores em cada aba. Commit: `feat: abas do painel`.

### Task 10: Front — aba Reclamações e modais

**Files:**
- Create: `front/src/tabs/ComplaintsTab.tsx`, `front/src/components/{OriginPicker,AddComplaintModal,ExportModal,SettingsModal,ReportModal,TokenModal}.tsx`

**Interfaces:**
- Consumes: as rotas da Task 7.
- Produces: filtros (status, origem, motivo, responsável), paginação, edição inline de origens (múltiplas), motivo e responsável, e os modais com o comportamento atual (`main.py:1733-2100` para o JS e `2446-2600` para o HTML dos modais).

- [ ] **Step 1:** Portar a tabela e os filtros. Toda edição chama a rota e invalida a query `dashboard` (react-query).
- [ ] **Step 2:** Portar os modais:
  - Adicionar reclamação;
  - Exportar (abre `/api/export/complaints?...`);
  - Configurações (CRUD de origens, motivos, responsáveis e status, com cor);
  - Relatório (busca o markdown e oferece botão de copiar);
  - Trocar token.
- [ ] **Step 3:** Verificar no navegador em demo: criar e renomear origem reflete na tabela; excluir em uso mostra o toast de erro; exportar CSV e PDF baixa os arquivos. Commit: `feat: aba Reclamações e modais`.

### Task 11: Tela de Acessos e conexão ao Reclame Aqui via extensão

**Files:**
- Create: `front/src/pages/AccessPage.tsx`, `front/src/lib/raExtension.ts`, `front/src/components/ConnectRaButton.tsx`
- Modify: `extensao/manifest.json`, `extensao/background.js`, `extensao/README.md`
- Create: `back/src/routes/config.ts` (`GET /api/config` → `{raExtensionId}`)

**Interfaces:**
- `raExtension.ts`: `pingExtension(id): Promise<boolean>` (timeout de 1,5 s) e `pollToken(id, requestedAt: number, signal): Promise<string>` (a cada 2 s, até 5 min).
- Extensão: `onMessageExternal`.
  - `{type:"ping"}` → `{ok:true, version}`.
  - `{type:"getToken", requestedAt}` → `{refresh_token}` só se `captured_at >= requestedAt`. Depois de entregar, apaga `ra_last_tokens`.
  - `manifest.json` ganha `"key"` (gerar o par RSA uma vez; o ID derivado vai na variável `RA_EXTENSION_ID`) e `"externally_connectable": {"matches": ["https://nextra.up.railway.app/*", "http://localhost/*"]}`.

- [ ] **Step 1:** `AccessPage`, com as classes `acc-*` do `app.css` e a estrutura descrita na spec (seção Login com Google e permissões): formulário Liberar (e-mail + papel), tabela (super admins fixos; select de papel; Remover com confirmação; "você" para a própria linha), quem liberou, quando e último login, e a legenda das permissões.
- [ ] **Step 2:** `ConnectRaButton` ("Conectar ao Reclame Aqui"):
  - sem extensão: mostra os passos de instalação, com link para o README;
  - com extensão: `window.open("https://www.reclameaqui.com.br/")` e o estado "Aguardando login no Reclame Aqui…";
  - ao receber o token, faz `POST /api/token` e mostra o toast "Conectado ao Reclame Aqui";
  - se o tempo esgotar, mostra mensagem para tentar de novo.
- [ ] **Step 3:** Verificar:
  - instalar a extensão sem compactação;
  - no front local, `ping` dá true;
  - simular a captura chamando `chrome.storage.local.set` no console da extensão e conferir que o front recebe o token e chama `/api/token` (em demo, `ok:true`).

  Commit: `feat: tela de Acessos e conexão ao Reclame Aqui pela interface`.

### Task 12: Remover o Python, configurar o Railway e publicar

**Files:**
- Delete: `app.py`, `main.py`, `store.py`, `ar_history.py`, `token_store.py`, `requirements.txt`, `Procfile`, `.python-version`, `dashboard.html`, `sample_response.json` (já copiado), `scripts/golden/make_golden.py` (as fixtures ficam)
- Create/Modify: `README.md` (rodar local sem Docker, variáveis, Google OAuth, extensão), `.env.example`

**Interfaces:**
- Scripts do `package.json` raiz:
  - `"build": "npm run build -w front && npm run build -w back"` (o build do back roda `prisma generate && tsc`);
  - `"start": "npm run start -w back"` (o start do back roda `prisma migrate deploy && node dist/server.js`).

- [ ] **Step 1:** `npm test` (tudo PASS) e `npm run build`. Rodar `npm start` local com `NODE_ENV=production` e conferir que `/` serve o React e `/api/health` responde.
- [ ] **Step 2:** Railway (projeto `c3ac2880-…`, serviço `web`):
  - remover `APP_PASSWORD` e `FLASK_SECRET_KEY`;
  - gerar um `ENCRYPTION_KEY` novo (32 bytes base64, **sem `\r`**: gerar com `node -e` e conferir pelo tamanho) e um `SESSION_SECRET`;
  - definir `SUPER_ADMINS`, `PUBLIC_URL`, `RA_EXTENSION_ID`, `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` (fornecidos pelo usuário) e `RADAR_DEMO=0`.

  Bloqueante: sem as credenciais do Google, ninguém entra. Não publicar antes de tê-las.
- [ ] **Step 3:** Como a tabela `settings` do banco atual é do Python (schema diferente), recriar o Postgres de produção, que está vazio, ou rodar a migration do zero com `prisma migrate reset --force` contra ele, **com confirmação do usuário**.
- [ ] **Step 4:** `railway up --service web --ci`. Verificar:
  - `/api/health` responde 200;
  - `/` leva ao login;
  - o login Google com um super admin funciona;
  - `/acessos` lista os dois super admins;
  - liberar e remover um e-mail de teste funciona.
- [ ] **Step 5:** Commit: `chore: remove a versão Python e publica a versão TypeScript`. Push só com autorização do usuário. O serviço está ligado ao GitHub, então o push dispara o deploy.
