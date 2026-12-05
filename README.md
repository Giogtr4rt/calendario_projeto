# Social Planner

Calendário para planear publicações no Instagram e no YouTube. Cada pessoa tem a sua conta e vê apenas as próprias publicações. A interface está disponível em português e inglês.

O projeto usa Next.js, React e Bootstrap. Contas, publicações e ligações ficam em ficheiros locais; imagens e vídeos ficam em `server/uploads/`.

## Executar

Requer Node.js 22.13 ou mais recente:

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) e cria uma conta.

Para produção:

```bash
npm run build
npm start
```

Com Docker: `docker compose up --build`.

## Modos

O modo é escolhido automaticamente pelas chaves do `.env`:

- **Demonstração:** sem chaves; não publica nas redes.
- **Direto:** publica no Instagram e/ou YouTube.
- **Swonkie:** agenda através da Swonkie (apenas Instagram); define `SWONKIE_API_ID` e `SWONKIE_API_KEY` no `.env`.

## Publicar diretamente

Cria `.env` na raiz do projeto:

```env
PUBLIC_BASE_URL=https://o-teu-dominio
INSTAGRAM_APP_ID=
INSTAGRAM_APP_SECRET=
YOUTUBE_CLIENT_ID=
YOUTUBE_CLIENT_SECRET=
YOUTUBE_VISIBILIDADE=private
```

`PUBLIC_BASE_URL` tem de ser um endereço HTTPS acessível pelo Instagram e pela Google. Define-o como endereço de callback nas respetivas consolas:

- Instagram: `/api/connections/instagram/callback`
- YouTube: `/api/connections/youtube/callback`

É necessária uma conta profissional do Instagram e um canal do YouTube. Ativa a YouTube Data API v3; o servidor pede automaticamente as permissões necessárias. `YOUTUBE_VISIBILIDADE` aceita `private`, `unlisted` ou `public` (por omissão, `private`).

Liga as contas no site depois de configurar as chaves. Enquanto as aplicações não forem aprovadas, usa contas de teste da Meta e da Google. Mantém o servidor ligado à hora das publicações.

## Limites e agendamento

- Instagram: uma imagem por publicação; é convertida para JPEG. Legenda até 2200 caracteres.
- YouTube: vídeos MP4, MOV ou WebM até 100 MB; título até 100 caracteres e descrição até 5000.
- O servidor verifica as publicações a cada 30 segundos. Em falhas temporárias, tenta novamente até três vezes; se não souber se a publicação foi enviada, não repete para evitar duplicados.

## Migrar uma conta antiga

Para contas da versão SQLite anterior, para o servidor e executa:

```bash
npm run data:migrate
npm run password:reset -- email@exemplo.com
```

O segundo comando pede uma nova palavra-passe sem a mostrar no terminal.
