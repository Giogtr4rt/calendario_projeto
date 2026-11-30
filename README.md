# Social Planner

Calendário simples para agendar publicações no Instagram e no TikTok. Feito para o desafio da Swonkie.

Tecnologias: **React + Vite + Bootstrap** no site e **Node.js + Express + SQLite** no servidor.
Cada conta tem o seu calendário e as suas ligações sociais, separados dos restantes utilizadores.

## Os dois modos

O servidor escolhe o modo sozinho, conforme as chaves do Instagram/TikTok no `.env`:

| Modo | Quando | O que faz |
|---|---|---|
| **Demonstração** | sem chaves | Nada sai para as redes. À hora marcada, a publicação passa a «Simulada»; nunca é apresentada como publicada de verdade. |
| **Direto** | chaves do Instagram e/ou do TikTok | **Publica a sério**, com as tuas contas, à hora marcada. É o que o desafio pede. Ver [Publicar a sério](#publicar-a-sério-modo-direto). |
As contas do Instagram e do TikTok são ligadas individualmente por cada utilizador. A integração antiga de perfil Swonkie partilhado não está ativa no modo multiutilizador.

> **Aviso honesto:** o modo direto foi escrito a partir da documentação oficial do Instagram e do TikTok e testado contra
> simulações feitas por mim (as respostas das duas redes, imitadas). **Nunca foi testado com as redes a sério**, porque
> isso precisa das tuas contas e das tuas chaves. Faz primeiro o [teste de 5 minutos](#passo-7-o-primeiro-teste).
> Se algo falhar, a mensagem de erro aparece na publicação (no calendário) e no terminal do servidor.

## Como correr

Precisas do [Node.js](https://nodejs.org) 22.13 ou mais recente (a app usa SQLite integrado no Node).

Para permitir registos com confirmação, configura o envio SMTP no `.env` (exemplo em [Configurar email e domínio](#configurar-email-e-domínio)). Sem SMTP, o servidor mantém login e calendário protegidos, mas não aceita novos registos por email. Sem credenciais OAuth do Instagram/TikTok, o calendário fica em modo de demonstração e não publica nada.

Na pasta do projeto, **uma vez**:

```
npm install
```

Depois abre **dois terminais** (os dois na pasta do projeto):

| Terminal 1: o servidor (porta 3000) | Terminal 2: o site (porta 5173) |
|---|---|
| `npm run servidor` | `npm run dev` |

Abre http://localhost:5173 no browser. Cada pessoa cria uma conta, confirma o email e define a sua palavra-passe. O calendário começa vazio.

**Versão final, sem o Vite:**

```
npm run build
npm start
```

O `npm run build` cria a pasta `dist` com o site pronto e o servidor passa a mostrá-lo. Abre http://localhost:3000.

O `npm install` cria a pasta `node_modules` e o ficheiro `package-lock.json`. São automáticos: não mexas neles
(guarda o `package-lock.json` no Git, a pasta `node_modules` não).

## Configurar email e domínio

O registo público exige um serviço SMTP para enviar o link de confirmação. Copia estes valores para o `.env` e substitui-os pelos dados do teu fornecedor de email:

```
APP_URL=http://localhost:5173
EMAIL_VERIFICATION_REQUIRED=true
SMTP_HOST=smtp.exemplo.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=utilizador-smtp
SMTP_PASSWORD=palavra-passe-smtp
MAIL_FROM=noreply@teudominio.com
```

Em produção, `APP_URL` tem de ser o endereço HTTPS público do site (por exemplo `https://teudominio.com`). Configura também o domínio e os registos DNS exigidos pelo fornecedor SMTP para que os emails não sejam rejeitados. Não publiques as credenciais SMTP.

Por padrão, é obrigatório confirmar o email. Para criar contas imediatamente com email e palavra-passe, sem enviar confirmação, define `EMAIL_VERIFICATION_REQUIRED=false`. Nesse modo não precisas de SMTP para registar utilizadores, mas endereços escritos incorretamente não poderão receber mensagens; mantém HTTPS e limites de tentativas ativos. A palavra-passe da conta continua a ter pelo menos 16 caracteres e deve ser diferente da palavra-passe do email.

Se o Node estiver atrás de um proxy inverso, define `TRUST_PROXY` com o número exato de proxies confiáveis (por exemplo `1` para um proxy). Não configures confiança em cabeçalhos encaminhados se o servidor puder ser acedido diretamente pela internet.

Os tokens sociais são cifrados. A app cria e guarda uma chave local em `server/data/.social-token-key`; mantém esse ficheiro junto da base de dados e inclui ambos nas cópias de segurança. Opcionalmente, define `DATA_ENCRYPTION_KEY` com uma chave própria gerada por `openssl rand -base64 32`; se a definires, guarda-a fora da base de dados. Perder ou trocar a chave impede a leitura das ligações sociais guardadas.

## Publicar a sério (modo direto)

### O que precisas

1. Uma conta **profissional** do Instagram (Empresa ou Criador). Uma conta pessoal não serve para a API.
2. Uma conta do TikTok.
3. Uma conta de programador na Meta ([developers.facebook.com](https://developers.facebook.com)) e no TikTok ([developers.tiktok.com](https://developers.tiktok.com)). É grátis. Vais criar uma «app» em cada uma (é só o nome que a rede dá à tua ligação).
4. Um **endereço público em HTTPS** que aponte para o servidor no teu computador. O Instagram e o TikTok recebem um endereço público para descarregar a imagem ou o vídeo. Para isto usa-se um «túnel», por exemplo o [ngrok](https://ngrok.com) (grátis).

### Passo 1: o endereço público (ngrok)

Cria uma conta no ngrok, instala-o e, no site do ngrok, reserva o teu **domínio grátis** (algo como `o-teu-nome.ngrok-free.app`).
Com o domínio fixo, o endereço não muda de cada vez que arrancas o túnel (e vais copiá-lo para 4 sítios, por isso convém que não mude).

```
ngrok http --url=o-teu-nome.ngrok-free.app 3000
```

(Nas versões antigas do ngrok o parâmetro chama-se `--domain`.) Deixa este terminal aberto sempre que quiseres que as publicações saiam:
sem o túnel, o Instagram e o TikTok não conseguem buscar as imagens.
Alternativa: o Cloudflare Tunnel (`cloudflared`). O importante é o endereço ser **HTTPS** e **fixo**.

### Passo 2: o ficheiro `.env`

Na pasta do projeto (ao lado do `package.json`) cria um ficheiro chamado `.env`, com uma linha por chave, **sem aspas e sem espaços**:

```
PUBLIC_BASE_URL=https://o-teu-nome.ngrok-free.app
APP_URL=https://o-teu-nome.ngrok-free.app
SMTP_HOST=smtp.exemplo.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=utilizador-smtp
SMTP_PASSWORD=palavra-passe-smtp
MAIL_FROM=noreply@teudominio.com
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=https://o-teu-nome.ngrok-free.app/api/auth/google/callback

META_APP_ID=...
META_APP_SECRET=...
INSTAGRAM_UNIFIED_CONFIG_ID=...

TIKTOK_CLIENT_KEY=...
TIKTOK_CLIENT_SECRET=...
```

- `PUBLIC_BASE_URL`: o endereço do passo 1, **sem** a barra no fim.
- `APP_URL`: endereço público HTTPS do site; em desenvolvimento local usa `http://localhost:5173`.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` e `MAIL_FROM`: necessários para enviar confirmações e abrir registos por email. Usa `SMTP_SECURE=true` se o teu fornecedor exigir TLS direto (normalmente porta 465).
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `GOOGLE_REDIRECT_URI`: opcionais; ativam o acesso Google e permitem criar uma conta com email verificado pelo Google. Em desenvolvimento, o callback costuma ser `http://localhost:3000/api/auth/google/callback`; em produção regista exatamente o endereço HTTPS público terminado em `/api/auth/google/callback`.
- `DATA_ENCRYPTION_KEY`: opcional; se não for fornecida, a app cria a chave em `server/data/.social-token-key`.
- `META_APP_ID`, `META_APP_SECRET` e `INSTAGRAM_UNIFIED_CONFIG_ID`: necessários para o Instagram Unified Login. O ID e o segredo são os da app Meta em **App settings → Basic**, não as credenciais antigas do Instagram Login.
- As chaves vêm dos passos 3 e 4. Podes começar só com uma das redes: a outra aparece como «Faltam as chaves no ficheiro .env».
- Opcionais: `TIKTOK_VISIBILIDADE` (por defeito `SELF_ONLY`, só tu vês; as outras, `FOLLOWER_OF_CREATOR`, `MUTUAL_FOLLOW_FRIENDS` e `PUBLIC_TO_EVERYONE`, só funcionam depois de o TikTok auditar a app) e `INSTAGRAM_GRAPH_VERSION` (por defeito `v27.0`; só muda se a Meta tirar essa versão do ar).

O `.env` tem segredos: nunca o partilhes nem o ponhas no Git (já está no `.gitignore`).

### Passo 3: a app do Instagram

Os menus da Meta mudam muitas vezes, por isso confia mais nos **valores** do que nos nomes exatos dos botões.

1. Em [developers.facebook.com](https://developers.facebook.com), cria/abre uma app Meta do tipo **Business** e usa o caso de uso **Manage messaging & content on Instagram**. A app tem de pertencer a um portfólio comercial.
2. Em **Instagram API → API setup with Unified Login**, seleciona **Create new configuration**. A configuração tem de pedir uma conta Instagram e as permissões `instagram_basic` e `instagram_content_publish`. Para este servidor, escolhe o token de sistema (SUAT) com validade **Never**.
3. Usa **Use this configuration**. Regista como Redirect URL o endereço exato:
   `https://o-teu-nome.ngrok-free.app/api/connections/instagram/callback`
   Guarda a URL e copia o `config_id` da configuração.
4. Em **App settings → Basic**, copia o **Meta App ID** e o **Meta App Secret** (não as credenciais antigas do Instagram Login) para `META_APP_ID` e `META_APP_SECRET`. Copia o `config_id` para `INSTAGRAM_UNIFIED_CONFIG_ID` no `.env`.
5. Guarda as três variáveis e reinicia o servidor. O backend constrói o URL de login usando a configuração e o callback acima.
6. Para testar em modo Development, adiciona a conta Instagram profissional como **Instagram Tester** em **Generate access tokens** e aceita o convite no Instagram (Definições → Website permissions → Apps and websites → Tester Invites). Test users não são suportados pelo Unified Login.
7. Standard Access permite testar com pessoas que têm um papel na app. Para ligar contas de clientes sem papel na app, pede Advanced Access/App Review e muda a app para Live.

### Passo 4: a app do TikTok

1. Em [developers.tiktok.com](https://developers.tiktok.com) → **Manage apps** → **Connect an app** (preenche nome, categoria, descrição e um ícone).
2. Adiciona os produtos **Login Kit** e **Content Posting API**. Na Content Posting API, liga o **Direct Post**.
3. No Login Kit, em **Redirect URI**, escreve:
   `https://o-teu-nome.ngrok-free.app/api/connections/tiktok/callback`
4. Permissões (scopes): `user.info.basic` e `video.publish`.
5. **Verificar o endereço das imagens.** Nas propriedades de URL da Content Posting API, pede para verificar o **prefixo de URL**:
   `https://o-teu-nome.ngrok-free.app/uploads/`
   O TikTok dá-te um ficheiro de texto (algo como `tiktokAbC123.txt`). **Põe esse ficheiro na pasta `server/uploads/`** do projeto
   (o servidor mostra-o em `/uploads/`, que é onde o TikTok o vai procurar) e carrega em «Verify». Para isto, o servidor e o túnel têm de estar a correr (passo 5).
6. Copia a **Client key** e o **Client secret** para o `.env` (`TIKTOK_CLIENT_KEY` e `TIKTOK_CLIENT_SECRET`).
7. Em modo **Sandbox** (de testes), adiciona a tua conta do TikTok em **Target users**.

**Importante:** enquanto o TikTok não auditar a tua app, **só se pode publicar em privado** («Só eu»), e a conta do TikTok tem de estar definida como **privada**.
A auditoria pede-se no portal de programadores do TikTok e pode demorar. Para a demonstração do desafio, publicações privadas chegam para mostrar que funciona.

### Passo 5: arrancar

```
npm install
npm run build
npm start
```

Neste modo **não** uses o `npm run dev`: o túnel aponta para a porta 3000, e é aí que o servidor mostra o site já compilado.
Com Docker é o mesmo `.env`: `docker compose up --build` (ver [Com Docker](#com-docker)).

No terminal tem de aparecer «Modo direto: as publicações vão para o Instagram/TikTok a sério, à hora marcada.» (e, se faltar alguma coisa no `.env`, uma linha «Aviso: ...» a dizer o quê).

### Passo 6: ligar as contas

1. Abre o **endereço público** (`https://o-teu-nome.ngrok-free.app`), e não o `localhost`. Cria uma conta e confirma o email, ou continua com Google se estiver configurado.
2. No cabeçalho aparecem dois cartões, Instagram e TikTok. Carrega em **Ligar Instagram**, entra com Instagram ou Facebook, escolhe o portfólio comercial e partilha uma única conta profissional do Instagram. Depois de aceitar as permissões, voltas ao site com «Instagram ligado.». Repete com o TikTok.
3. O cartão passa a mostrar «Ligada: @a-tua-conta». Para desligar, carrega em «Desligar» (no TikTok, o servidor também revoga a permissão; no Instagram, remove a app nas definições da conta).

As chaves de acesso de cada utilizador ficam cifradas na base SQLite. No Unified Login, a validade é definida pela configuração Meta; usa **Never** para este servidor. Se a Meta revogar o acesso ou a conta sair do portfólio, será preciso ligar novamente.

### Passo 7: o primeiro teste

1. «Nova publicação» → Instagram → escreve uma legenda → escolhe uma imagem ou vídeo MP4 → marca a hora para **daqui a 2 ou 3 minutos** → «Agendar publicação».
2. Espera. O servidor vê de 30 em 30 segundos se alguma hora chegou. A publicação passa a «A publicar» e depois a «Publicada», com o link «Ver na rede social». O calendário atualiza o estado automaticamente.
3. Se aparecer «Erro», carrega na publicação: a janela explica o que falhou. Corrige e carrega em **Agendar outra vez**.

**Cuidado:** no Instagram a publicação sai **a sério e pública**. Para o primeiro teste, usa uma conta de teste (ou apaga a publicação logo a seguir, na app do Instagram).

### O que acontece à hora marcada

Nenhuma das duas APIs sabe agendar, por isso é o nosso servidor que espera pela hora (`server/index.js`) e depois chama `server/redes.js`:

- **Instagram:** pede à API para preparar a publicação (ela vai buscar o ficheiro ao teu endereço público), espera que o processe, publica e guarda o link.
- **TikTok:** pergunta à conta o que ela permite, pede a publicação direta do vídeo ou da foto (o TikTok vai buscar o ficheiro ao teu endereço), espera pelo resultado e guarda o link.
- Se falhar por um motivo **temporário** (a rede estava ocupada, a internet caiu), tenta outra vez passado um minuto, até 3 vezes.
- Se **não souber se a publicação saiu** (por exemplo, a resposta nunca chegou), **não repete**: marca «Erro» com «pode ter saído» e pede-te para confirmares na rede. Preferi isto a arriscar publicar duas vezes.
- Se o servidor esteve desligado e a hora passou há **mais de 60 minutos**, não publica (já seria tarde demais) e marca «Erro». Se passou há menos, publica logo que arrancar.

### Limites do modo direto

- **Uma imagem ou um vídeo MP4 por publicação**; carrosséis e stories não estão incluídos. As imagens são convertidas para **JPEG** e o fundo transparente fica branco. Os vídeos têm limite local de 100 MB.
- **Instagram:** os vídeos são publicados como Reels. A plataforma valida duração, proporções e codecs quando processa o vídeo.
- **TikTok:** os vídeos usam o endpoint de publicação direta de vídeos. O formulário inclui os rótulos de conteúdo de marca e parceria paga; a app TikTok pode exigir auditoria e verificação do domínio antes de permitir publicações públicas.
- **Instagram:** a imagem tem de ter uma proporção entre 4:5 e 1,91:1 (o site avisa logo ao escolher a imagem), no mínimo 320 px de largura e no máximo 8 MB. Legenda: até 2200 caracteres, 30 hashtags e 20 menções.
- **TikTok:** só em privado até o TikTok auditar a app (ver passo 4). As imagens podem ter entre 360 e 4096 px de lado; os vídeos têm de cumprir as regras atuais da API e da conta.
- **O servidor e o túnel têm de estar ligados** à hora da publicação. Se desligares o computador, não sai nada.
- Uma publicação já **publicada** não se edita nem se elimina aqui (faz-se na app da rede).
- Cada rede tem limites diários próprios; se os atingires, a mensagem de erro diz.
- Não lê «curtidas», comentários nem estatísticas.

### Segurança

O túnel põe o teu servidor na internet, por isso:

- **As contas são independentes.** Cada pessoa só consulta e altera as suas publicações, ficheiros associados e ligações sociais. As palavras-passe são armazenadas com hash e salt; as sessões ficam na SQLite e usam cookie `HttpOnly`, `SameSite=Lax` e `Secure` quando `APP_URL` usa HTTPS em produção.
- O registo e o login têm limites de tentativas. Por padrão, o registo só é ativado com SMTP e a conta só é criada após a confirmação por email. Se `EMAIL_VERIFICATION_REQUIRED=false`, qualquer visitante pode criar uma conta diretamente com email e palavra-passe; o email não é confirmado.
- **Os ficheiros em `/uploads/` são públicos por URL**, porque Instagram e TikTok têm de os descarregar para publicar. Não carregues ficheiros privados ou sensíveis.
- A base e a chave local (`server/data/social-planner.sqlite` e `server/data/.social-token-key`) contêm dados privados e tokens cifrados. Guarda-os em backups protegidos e nunca os ponhas no Git.
- Antes de abrir o site ao público, configura HTTPS, SMTP, os OAuth callbacks reais, uma política de privacidade e um processo para pedidos de eliminação de conta/dados.

## Com Docker

Precisas do [Docker Desktop](https://www.docker.com/products/docker-desktop/) aberto. Na pasta do projeto:

```
docker compose up --build
```

Abre http://localhost:3000 (no modo direto, abre o endereço público do ngrok). A primeira vez demora uns minutos (o Docker compila o site).
O Docker lê o ficheiro `.env` que está ao lado do `docker-compose.yml`. Configura SMTP antes de aceitar registos e aponta o túnel para a porta 3000.

- **Parar:** `Ctrl+C` (ou `docker compose down` noutro terminal). A base SQLite, a chave de cifragem e as imagens ficam guardadas em volumes do Docker.
- **Voltar ao início** (apaga contas, publicações, ligações e imagens): `docker compose down -v`.
- **Mudaste o `.env`?** Corre `docker compose up --build` outra vez (ou `docker compose up -d --force-recreate`).
- **A porta 3000 está ocupada?** No `docker-compose.yml` troca `"3000:3000"` por `"8080:3000"` e abre http://localhost:8080 (e aponta o túnel para a porta 8080).

## Como se usa

- **Mudar de mês:** botões `‹` e `›`. O botão "Hoje" volta ao mês atual.
- **Filtrar:** "Todas", "Instagram" ou "TikTok" (por cima do calendário).
- **Criar:** botão "Nova publicação" ou, no computador, um clique num dia (os dias que já passaram não deixam).
  Escolhe a rede, escreve a legenda (máximo 2200 caracteres), junta uma imagem ou vídeo, escolhe a data e a hora e carrega em "Agendar publicação".
  (No modo direto o ficheiro é obrigatório. Nos outros é opcional.)
- **Editar ou eliminar:** clica na publicação no calendário. Eliminar pede confirmação.
- **Imagens:** JPG, PNG ou WebP, até 8 MB.
- **No telemóvel:** cada dia mostra bolinhas (uma por publicação). Toca num dia para ver a lista dele por baixo do calendário.
- **Horas:** escolhes a hora do teu computador. O servidor guarda em UTC e o site volta a mostrar na tua hora.

### Estados de uma publicação

| Estado | Quer dizer | Posso editar? |
|---|---|---|
| **Agendada** | À espera da hora. | Sim, e posso eliminar. |
| **A publicar** | A hora chegou e o servidor está a falar com a rede (só no modo direto). | Não (é rápido). |
| **Publicada** | Saiu. No modo direto, só passa a «Publicada» depois de a rede confirmar, e a janela tem o link para a ver. | Não: só ver. |
| **Simulada** | A hora passou no modo de demonstração; nada foi enviado à rede. | Sim, posso alterar ou eliminar. |
| **Erro** | Não saiu. A janela explica porquê (só no modo direto). | Sim: corrige e carrega em «Agendar outra vez». Também se pode eliminar. |

## Para que serve cada ficheiro

| Ficheiro | Para que serve |
|---|---|
| `server/index.js` | API multiutilizador, autenticação, publicações, uploads e agendador. Depois do `npm run build`, também mostra o site. |
| `server/auth.js` | Registo, confirmação de email, hash de palavra-passe, sessões e OAuth Google. |
| `server/db.js` | Base SQLite, esquema, permissões e cifragem dos tokens sociais. |
| `server/store.js` | Operações de calendário sempre limitadas ao utilizador autenticado. |
| `server/mail.js` | Envio SMTP dos links de confirmação. |
| `server/redes.js` | **Tudo o que fala com o Instagram e o TikTok:** OAuth por utilizador, tokens cifrados, renovação e publicação. |
| `server/swonkie.js` | Integração antiga, não ativada no modo público multiutilizador. |
| `src/main.jsx` | Arranca o React, carrega o Bootstrap e mostra o `App`. |
| `src/AuthPage.jsx` | Ecrãs de entrada, criação de conta e definição da palavra-passe após confirmação de email. |
| `src/App.jsx` | O ecrã principal: guarda as publicações e o mês, fala com o servidor (todos os `fetch` estão aqui), mostra as contas ligadas e junta o calendário com o formulário. |
| `src/Calendario.jsx` | Desenha a grelha do mês (segunda a domingo) e as publicações em cada dia. No telemóvel desenha as bolinhas e a lista do dia. |
| `src/Formulario.jsx` | A janela para criar, editar ou ver uma publicação (e para ver o erro de uma que falhou). |
| `src/Pecas.jsx` | Pequenas peças usadas em vários sítios: ícones, o quadradinho do Instagram/TikTok, a etiqueta do estado e o logótipo. |
| `src/App.css` | O aspeto do site (cores, letra, calendário, janela). Está dividido em secções com comentários. |
| `index.html` | A página onde o React aparece (e a letra Plus Jakarta Sans, do Google Fonts). |
| `package.json` | Lista as bibliotecas (`react`, `express`, `nodemailer`, etc.) e os comandos `npm run ...`. |
| `vite.config.js` | Configura o Vite e reencaminha `/api` e `/uploads` para o servidor. |
| `Dockerfile` | A "receita" do Docker: compila o site e deixa só o que é preciso para correr. |
| `docker-compose.yml` | Arranca a app no Docker (porta 3000), passa-lhe as chaves do `.env` e guarda os dados em volumes. |
| `.dockerignore` | Diz ao Docker o que não deve copiar para dentro da imagem (nunca copia o `.env`). |
| `.gitignore` | Diz ao Git o que não deve guardar (`node_modules`, `dist`, `.env`, dados, ligações e imagens criados pela app). |
| `README.md` | Este ficheiro. |

Criados sozinhos: `server/data/social-planner.sqlite` (utilizadores, sessões, calendários e ligações cifradas), `server/data/.social-token-key` (chave local) e `server/uploads/` (imagens e vídeos).

## Como funciona

```
Browser (React) --> /api/...  --> Express (server/index.js) --> SQLite (dados separados por user_id)
                                                            --> server/uploads/   (media; as redes vão buscá-la a /uploads/...)
                                                            --> server/redes.js   --> Instagram e TikTok   (modo direto)
```

- O React nunca mexe nos ficheiros: pede tudo ao servidor com `fetch`.
- Em desenvolvimento, o Vite (porta 5173) passa os pedidos `/api` e `/uploads` para o servidor (porta 3000).
- Cada publicação tem: `id`, `rede` ("Instagram" ou "TikTok"), `legenda`, `imagem` (endereço ou `null`), `dataHora` (em UTC) e `estado` ("agendada", "a-publicar", "publicada" ou "erro"). No modo direto tem também o `link` (depois de publicada) e o `erroMensagem` (se falhou).
- O campo `tipoMidia` identifica imagem ou vídeo. A API associa publicações, media e tokens ao ID do utilizador autenticado; as redes sociais são ligadas individualmente.
- O servidor confere sempre os dados (rede, legenda, data no futuro, imagem) e responde com uma mensagem de erro em português, que o site mostra. No modo direto confere também as regras de cada rede **antes de agendar**, para o erro aparecer logo no formulário.
- O design é o da primeira versão do projeto (azul, letra Plus Jakarta Sans), feito por cima do Bootstrap 5 em `src/App.css`.

## Integração Swonkie

A integração antiga com um perfil Swonkie partilhado está desativada: numa app pública, os perfis e credenciais têm de pertencer a cada utilizador. Atualmente, cada pessoa liga diretamente a sua própria conta do Instagram/TikTok através do OAuth da app.

## Problemas comuns

- **"Não consegui falar com o servidor. Está a correr?"** O servidor (terminal 1) não está a correr. Se no terminal do Vite aparecer `http proxy error`, é o mesmo problema.
- **"Não consegui arrancar o servidor na porta 3000":** essa porta já está a ser usada (por exemplo, o servidor ainda aberto noutro terminal, ou a versão antiga do projeto). Fecha-o e tenta outra vez.
- **O registo diz que o email não pode ser enviado:** configura `SMTP_HOST`, `MAIL_FROM` e os restantes valores SMTP no `.env`, e reinicia o servidor.
- **O botão Google não aparece:** configura `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `GOOGLE_REDIRECT_URI`. O callback tem de coincidir exatamente com o configurado no Google Cloud.
- **O aviso azul diz «Falta o PUBLIC_BASE_URL»:** põe no `.env` o endereço do túnel (com `https://`), sem a barra no fim, e reinicia o servidor.
- **A Meta diz que Instagram Login não está disponível ou mostra «no compatible configurations»:** usa **Instagram API → API setup with Unified Login**, cria uma configuração e regista nela exatamente `PUBLIC_BASE_URL/api/connections/instagram/callback`. O servidor precisa de `META_APP_ID`, `META_APP_SECRET` e `INSTAGRAM_UNIFIED_CONFIG_ID`; as variáveis antigas `INSTAGRAM_APP_ID`/`INSTAGRAM_APP_SECRET` não funcionam neste fluxo.
- **Ao ligar o Instagram: erro de «redirect_uri» ou o login não abre:** a URL guardada na configuração Unified Login tem de ser exatamente `PUBLIC_BASE_URL/api/connections/instagram/callback`. Em Development, adiciona a conta como Instagram Tester e aceita o convite. O mesmo para o TikTok com `/tiktok/callback`.
- **Agendei, mas o Instagram diz que não consegue aceder à imagem:** o túnel está desligado ou o `PUBLIC_BASE_URL` está errado. Teste: abre `PUBLIC_BASE_URL/uploads/` seguido do nome de uma imagem, numa janela anónima do browser, e a imagem tem de aparecer.
- **TikTok: «não confia no endereço das imagens»:** falta a verificação do prefixo `PUBLIC_BASE_URL/uploads/` no portal do TikTok (passo 4.5). Se mudaste de endereço, tens de a repetir.
- **TikTok: «app ainda não foi auditada»:** normal. Só publica em privado e a conta do TikTok tem de estar privada (ver passo 4).
- **«A publicação pode ter saído: confirma na app»:** a rede não respondeu e o servidor não sabe se saiu. Vê na app do Instagram/TikTok **antes** de agendares outra vez.
- **Uma publicação ficou em «Erro» porque o computador estava desligado:** o servidor só publica até 60 minutos depois da hora. Carrega na publicação e em «Agendar outra vez».
- **`vite` não é reconhecido / `vite: not found`:** falta o `npm install`.
- **Erro com a versão do Node:** atualiza o Node para a versão 22.13 ou mais recente.
- **Docker: "Cannot connect to the Docker daemon" / "docker daemon is not running":** abre o Docker Desktop e espera que fique a verde.
- **Docker: "port is already allocated":** a porta 3000 está ocupada. Fecha o servidor que a usa ou muda a porta no `docker-compose.yml`.

## Créditos

- Logótipos do Instagram e do TikTok: [Font Awesome Free](https://fontawesome.com) (licença CC BY 4.0). Os restantes ícones são desenhos simples feitos à mão, ao estilo Feather.
- Letra: [Plus Jakarta Sans](https://fonts.google.com/specimen/Plus+Jakarta+Sans) (Google Fonts).

## Próximos passos

1. ~~Calendário, publicações, imagens, datas e estados~~ (feito)
2. ~~Docker~~ (feito, mas por testar no teu computador)
3. ~~Publicar a sério no Instagram e no TikTok~~ (feito, mas por testar com as tuas contas)
4. Pedir a auditoria da app ao TikTok, para publicar em público
5. Aceitar vídeos e carrosséis
6. Ler da rede as estatísticas de cada publicação
