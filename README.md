# Next RA

Painel de reputação do Reclame Aqui da Next Fit: métricas, histórico, relatórios em PDF e controle de acesso por e-mail Google. O app lê os dados do Reclame Aqui usando o token capturado pela extensão de navegador em `extensao/`.

## Stack

- Back: Node 22+, Express 5, Prisma (Postgres), TypeScript, Vitest
- Front: React + Vite (servido pelo próprio back em produção)
- Login: Google OAuth; sessão por cookie

## Rodar localmente (sem Docker)

Requisitos: Node 22+ e um Postgres acessível.

```bash
cp .env.example .env     # preencha DATABASE_URL, SESSION_SECRET, ENCRYPTION_KEY...
npm install
npm run dev -w back      # API
npm run dev -w front     # front (outro terminal)
```

Com `DEV_LOGIN=1` no `.env` (apenas local), entre sem Google em `/auth/dev-login?email=voce@exemplo.com`.

## Variáveis de ambiente

| Variável | Descrição |
|---|---|
| `DATABASE_URL` | Conexão Postgres |
| `SESSION_SECRET` | Segredo da sessão (string longa e aleatória) |
| `ENCRYPTION_KEY` | 32 bytes em base64: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Credenciais OAuth do Google |
| `PUBLIC_URL` | URL pública do app, sem barra final |
| `SUPER_ADMINS` | E-mails dos super admins, separados por vírgula |
| `RA_EXTENSION_ID` | ID da extensão (`cfbknkjpoemgbcibhadpolekmhidnnin`) |
| `RADAR_DEMO` | `1` usa dados de exemplo em vez da API real |
| `DEV_LOGIN` | `1` habilita o login de desenvolvimento (só local) |
| `NODE_ENV` | `production` em produção |
| `PORT` | Porta do servidor |

## Google OAuth

No Google Cloud Console, crie um ID de cliente OAuth do tipo "Aplicativo da Web" e cadastre o URI de redirecionamento `<PUBLIC_URL>/auth/google/callback` (por exemplo `http://localhost:8080/auth/google/callback` em dev). Copie o ID e o segredo para `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`.

## Permissões

- **Super admin**: e-mails em `SUPER_ADMINS`; sempre têm acesso e gerenciam todos os demais.
- **Admin**: libera e remove usuários.
- **Usuário**: acessa o painel.

A página `/acessos` lista os e-mails liberados e permite liberar ou remover acessos.

## Conectar ao Reclame Aqui

Instale a extensão da pasta `extensao/` no Chrome (modo desenvolvedor, "Carregar sem compactação") e siga o [extensao/README.md](extensao/README.md). Ela captura o token do Reclame Aqui e o app o usa para buscar os dados.

## Testes

```bash
npm test
```

## Deploy (Railway)

- Build: `npm run build` (front, `prisma generate` e `tsc`)
- Start: `npm start` (`prisma migrate deploy` e `node dist/server.js`)
- Variáveis obrigatórias: `DATABASE_URL`, `SESSION_SECRET`, `ENCRYPTION_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `PUBLIC_URL`, `SUPER_ADMINS`, `NODE_ENV=production`; `RADAR_DEMO=0`.
