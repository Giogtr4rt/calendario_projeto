# Social Planner

Planeador de publicações com calendário, contas ligadas e agendamento.

## Tecnologias

- React e Vite
- Node.js e Express
- SQLite
- APIs do Instagram e do YouTube

## Executar

```bash
npm install
npm run servidor
npm run dev
```

Abra `http://localhost:5173`.

Para usar o site já compilado:

```bash
npm run build
npm start
```

Abra `http://localhost:3000`.

## Configuração

Configure o ficheiro `.env` na raiz do projeto:

```dotenv
PUBLIC_BASE_URL=https://seu-dominio.app.github.dev
APP_URL=https://seu-dominio.app.github.dev

META_APP_ID=
META_APP_SECRET=
INSTAGRAM_UNIFIED_CONFIG_ID=

YOUTUBE_CLIENT_ID=
YOUTUBE_CLIENT_SECRET=
YOUTUBE_PRIVACY=private
```

`YOUTUBE_PRIVACY` pode ser `private`, `unlisted` ou `public`.

O callback do YouTube deve ser:

```text
https://seu-dominio.app.github.dev/api/connections/youtube/callback
```

O `.env` contém segredos e não deve ser enviado ao Git.

## Funcionalidades

- calendário mensal;
- criação e edição de publicações;
- ligação às contas Instagram e YouTube;
- imagens para Instagram;
- vídeos MP4 para YouTube;
- agendamento pelo servidor;
- filtros por rede;
- estados de agendada, publicada e erro.

## Docker

```bash
docker compose up --build
```

Abra `http://localhost:3000`.

## Estrutura

- `src/`: interface React;
- `server/index.js`: servidor e API;
- `server/redes.js`: integrações com Instagram e YouTube;
- `server/store.js`: publicações;
- `server/db.js`: base de dados SQLite;
- `server/uploads/`: ficheiros enviados;
- `server/data/`: dados da aplicação.
