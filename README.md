# Next RA

Painel de reputação do Reclame Aqui da Next Fit: métricas, histórico, relatórios em PDF e controle de acesso por e-mail Google. Os dados do Reclame Aqui chegam pelo navegador: a extensão em `extensao/` busca as reclamações numa aba logada do RA quando alguém clica em **Atualizar agora**.

## Stack

- Back: Node 22+, Express 5, Prisma (Postgres), TypeScript, Vitest
- Front: React + Vite (servido pelo próprio back em produção)
- Login: Google OAuth; sessão por cookie

## Rodar localmente (sem Docker)

Requisitos: Node 22+ e um Postgres acessível.

```bash
cp .env.example .env     # preencha DATABASE_URL, SESSION_SECRET, GOOGLE_*...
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
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Credenciais OAuth do Google |
| `PUBLIC_URL` | URL pública do app, sem barra final |
| `SUPER_ADMINS` | E-mails dos super admins, separados por vírgula |
| `RA_EXTENSION_ID` | ID da extensão (`cfbknkjpoemgbcibhadpolekmhidnnin`) |
| `RADAR_DEMO` | `1` = "Atualizar agora" carrega os dados de exemplo (`back/fixtures/sample_response.json`), sem extensão |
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

## Atualizar os dados do Reclame Aqui

O Reclame Aqui bloqueia (Cloudflare) qualquer chamada feita por servidor, então o servidor do Next RA **não** fala com o RA e não guarda token nenhum. A atualização é feita pelo navegador de quem clica, e só quando alguém clica:

1. Requisito: Chrome (ou Edge/Brave) com a extensão do Next RA instalada (pasta `extensao/`, modo desenvolvedor, "Carregar sem compactação"; veja [extensao/README.md](extensao/README.md)) e o Reclame Aqui (área da empresa) logado nesse navegador.
2. No Next RA, menu ⋮ → **Atualizar agora** (qualquer papel).
3. A extensão usa uma aba do RA aberta (ou abre uma em segundo plano), busca todas as reclamações com o token do próprio site e devolve para a página, que as envia ao servidor (`POST /api/ingest`). As edições feitas no painel (origens, categoria, responsável) são preservadas.

Não há atualização automática. Se a extensão não estiver instalada, o app mostra os passos de instalação.

## Testes

```bash
npm test
```

## Deploy (Railway)

- Build: `npm run build` (front, `prisma generate` e `tsc`)
- Start: `npm start` (`prisma migrate deploy` e `node dist/server.js`)
- Variáveis obrigatórias: `DATABASE_URL`, `SESSION_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `PUBLIC_URL`, `SUPER_ADMINS`, `RA_EXTENSION_ID`, `NODE_ENV=production`; `RADAR_DEMO=0`. (`ENCRYPTION_KEY` não é mais usada.)
