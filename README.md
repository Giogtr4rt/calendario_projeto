# Social Planner

Calendário simples para agendar publicações no Instagram e no TikTok. Feito para o desafio da Swonkie.

Tecnologias (as mesmas do REACTAPP1): **React + Vite + Bootstrap** no site e **Node.js + Express** no servidor.
Sem base de dados: as publicações ficam num ficheiro JSON e as imagens numa pasta.

## Os três modos

O servidor escolhe o modo sozinho, conforme as chaves que existirem no ficheiro `.env`:

| Modo | Quando | O que faz |
|---|---|---|
| **Demonstração** | sem chaves | Nada sai para as redes. À hora marcada, a publicação passa a «Publicada» a fingir. Bom para ver como funciona. |
| **Direto** | chaves do Instagram e/ou do TikTok | **Publica a sério**, com as tuas contas, à hora marcada. É o que o desafio pede. Ver [Publicar a sério](#publicar-a-sério-modo-direto). |
| **Swonkie** | só chaves da Swonkie | Agenda na Swonkie, que publica por ti. Alternativa (ver [no fim](#alternativa-ligar-à-swonkie-ainda-não-testado)). |

Se houver chaves do Instagram/TikTok **e** da Swonkie, ganha o modo direto (o terminal avisa que as da Swonkie são ignoradas).

> **Aviso honesto:** o modo direto foi escrito a partir da documentação oficial do Instagram e do TikTok e testado contra
> simulações feitas por mim (as respostas das duas redes, imitadas). **Nunca foi testado com as redes a sério**, porque
> isso precisa das tuas contas e das tuas chaves. Faz primeiro o [teste de 5 minutos](#passo-7-o-primeiro-teste).
> Se algo falhar, a mensagem de erro aparece na publicação (no calendário) e no terminal do servidor.

## Como correr (modo demonstração)

Precisas do [Node.js](https://nodejs.org) 20.19 ou mais recente (o Vite 8 pede isso).

Na pasta do projeto, **uma vez**:

```
npm install
```

Depois abre **dois terminais** (os dois na pasta do projeto):

| Terminal 1: o servidor (porta 3000) | Terminal 2: o site (porta 5173) |
|---|---|
| `npm run servidor` | `npm run dev` |

Abre http://localhost:5173 no browser. Na primeira vez aparecem 9 publicações de demonstração.

**Versão final, sem o Vite:**

```
npm run build
npm start
```

O `npm run build` cria a pasta `dist` com o site pronto e o servidor passa a mostrá-lo. Abre http://localhost:3000.

O `npm install` cria a pasta `node_modules` e o ficheiro `package-lock.json`. São automáticos: não mexas neles
(guarda o `package-lock.json` no Git, a pasta `node_modules` não).

## Publicar a sério (modo direto)

### O que precisas

1. Uma conta **profissional** do Instagram (Empresa ou Criador). Uma conta pessoal não serve para a API.
2. Uma conta do TikTok.
3. Uma conta de programador na Meta ([developers.facebook.com](https://developers.facebook.com)) e no TikTok ([developers.tiktok.com](https://developers.tiktok.com)). É grátis. Vais criar uma «app» em cada uma (é só o nome que a rede dá à tua ligação).
4. Um **endereço público em HTTPS** que aponte para o servidor no teu computador. O Instagram e o TikTok **não recebem a imagem**: recebem um endereço e vão buscá-la lá. E depois de aceitares o login, também é para esse endereço que eles te mandam de volta. Para isto usa-se um «túnel», por exemplo o [ngrok](https://ngrok.com) (grátis).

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
PALAVRA_PASSE=escolhe-uma-palavra-passe-comprida

INSTAGRAM_APP_ID=...
INSTAGRAM_APP_SECRET=...

TIKTOK_CLIENT_KEY=...
TIKTOK_CLIENT_SECRET=...
```

- `PUBLIC_BASE_URL`: o endereço do passo 1, **sem** a barra no fim.
- `PALAVRA_PASSE`: obrigatória no modo direto (o servidor fica na internet; sem ela, o servidor nem arranca). Ver [Segurança](#segurança).
- As chaves vêm dos passos 3 e 4. Podes começar só com uma das redes: a outra aparece como «Faltam as chaves no ficheiro .env».
- Opcionais: `TIKTOK_VISIBILIDADE` (por defeito `SELF_ONLY`, só tu vês; as outras, `FOLLOWER_OF_CREATOR`, `MUTUAL_FOLLOW_FRIENDS` e `PUBLIC_TO_EVERYONE`, só funcionam depois de o TikTok auditar a app) e `INSTAGRAM_GRAPH_VERSION` (por defeito `v27.0`; só muda se a Meta tirar essa versão do ar).

O `.env` tem segredos: nunca o partilhes nem o ponhas no Git (já está no `.gitignore`).

### Passo 3: a app do Instagram

Os menus da Meta mudam muitas vezes, por isso confia mais nos **valores** do que nos nomes exatos dos botões.

1. Em [developers.facebook.com](https://developers.facebook.com) → **My Apps** → **Create App**. Tipo: **Business** (se perguntar o caso de uso, escolhe «Outro»).
2. Adiciona o produto **Instagram** e abre **API setup with Instagram login** (configuração da API com início de sessão no Instagram).
3. Copia o **Instagram app ID** e o **Instagram app secret** para o `.env` (`INSTAGRAM_APP_ID` e `INSTAGRAM_APP_SECRET`).
   Atenção: são os do Instagram, **não** o «App ID» da Meta que aparece no topo.
4. Em **Business login settings**, nos **Valid OAuth redirect URIs**, escreve (com o teu endereço):
   `https://o-teu-nome.ngrok-free.app/api/connections/instagram/callback`
5. As permissões que a app pede são `instagram_business_basic` e `instagram_business_content_publish`.
6. Enquanto a app estiver em modo de desenvolvimento, **só as contas com um papel na app** conseguem ligar-se. Em **App roles → Roles**, adiciona a tua conta como **Instagram Tester**
   e aceita o convite no Instagram (Definições → Apps e sites → Convites de testadores). Não é preciso pedir revisão da Meta para publicar na tua própria conta.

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

1. Abre o **endereço público** (`https://o-teu-nome.ngrok-free.app`), e não o `localhost`. O browser pede um utilizador e uma palavra-passe: o utilizador pode ser qualquer coisa (por exemplo `eu`) e a palavra-passe é a `PALAVRA_PASSE` do `.env`.
2. No cabeçalho aparecem dois cartões, Instagram e TikTok. Carrega em **Ligar Instagram**, entra, aceita as permissões e voltas ao site com «Instagram ligado.». Repete com o TikTok.
3. O cartão passa a mostrar «Ligada: @a-tua-conta». Para desligar, carrega em «Desligar» (no TikTok, o servidor também revoga a permissão; no Instagram, remove a app nas definições da conta).

As chaves de acesso ficam guardadas em `server/data/ligacoes.json` e o servidor renova-as sozinho (no Instagram duram 60 dias, e o servidor renova-as quando faltam menos de 10).

### Passo 7: o primeiro teste

1. «Nova publicação» → Instagram → escreve uma legenda → escolhe uma imagem → marca a hora para **daqui a 2 ou 3 minutos** → «Agendar publicação».
2. Espera. O servidor vê de 30 em 30 segundos se alguma hora chegou. A publicação passa a «A publicar» e depois a «Publicada», com o link «Ver na rede social».
3. Se aparecer «Erro», carrega na publicação: a janela explica o que falhou. Corrige e carrega em **Agendar outra vez**.

**Cuidado:** no Instagram a publicação sai **a sério e pública**. Para o primeiro teste, usa uma conta de teste (ou apaga a publicação logo a seguir, na app do Instagram).

### O que acontece à hora marcada

Nenhuma das duas APIs sabe agendar, por isso é o nosso servidor que espera pela hora (`server/index.js`) e depois chama `server/redes.js`:

- **Instagram:** pede à API para preparar a publicação (ela vai buscar a imagem ao teu endereço público), espera que a processe, publica e guarda o link.
- **TikTok:** pergunta à conta o que ela permite, pede a publicação direta de uma foto (o TikTok vai buscar a imagem ao teu endereço), espera pelo resultado e guarda o link.
- Se falhar por um motivo **temporário** (a rede estava ocupada, a internet caiu), tenta outra vez passado um minuto, até 3 vezes.
- Se **não souber se a publicação saiu** (por exemplo, a resposta nunca chegou), **não repete**: marca «Erro» com «pode ter saído» e pede-te para confirmares na rede. Preferi isto a arriscar publicar duas vezes.
- Se o servidor esteve desligado e a hora passou há **mais de 60 minutos**, não publica (já seria tarde demais) e marca «Erro». Se passou há menos, publica logo que arrancar.

### Limites do modo direto

- **Só imagens** (uma por publicação), sem vídeo, carrosséis nem stories. O site converte qualquer imagem (JPG, PNG, WebP) para **JPEG** (o Instagram só aceita JPEG) e o fundo transparente fica branco.
- **Instagram:** a imagem tem de ter uma proporção entre 4:5 e 1,91:1 (o site avisa logo ao escolher a imagem), no mínimo 320 px de largura e no máximo 8 MB. Legenda: até 2200 caracteres, 30 hashtags e 20 menções.
- **TikTok:** só em privado até o TikTok auditar a app (ver passo 4). A imagem pode ter entre 360 e 4096 px de lado.
- **O servidor e o túnel têm de estar ligados** à hora da publicação. Se desligares o computador, não sai nada.
- Uma publicação já **publicada** não se edita nem se elimina aqui (faz-se na app da rede).
- Cada rede tem limites diários próprios; se os atingires, a mensagem de erro diz.
- Não lê «curtidas», comentários nem estatísticas.

### Segurança

O túnel põe o teu servidor na internet, por isso:

- **O site e a API estão protegidos pela `PALAVRA_PASSE`** (o browser pede-a). Usa uma comprida e não a partilhes.
- **Estão abertas, de propósito, só duas coisas:** `/uploads/` (o Instagram e o TikTok têm de conseguir descarregar as imagens, por isso **as imagens que agendas ficam acessíveis a quem tiver o link**) e a página de regresso do login de cada rede (protegida por um código aleatório de uso único).
- `server/data/ligacoes.json` guarda as chaves de acesso às tuas contas e `.env` guarda os segredos das apps. **Trata os dois como palavras-passe.** Ambos estão no `.gitignore` e no `.dockerignore`.
- Quando não estiveres a usar a app, fecha o túnel.

## Com Docker

Precisas do [Docker Desktop](https://www.docker.com/products/docker-desktop/) aberto. Na pasta do projeto:

```
docker compose up --build
```

Abre http://localhost:3000 (no modo direto, abre o endereço público do ngrok). A primeira vez demora uns minutos (o Docker compila o site).
O Docker lê o ficheiro `.env` que está ao lado do `docker-compose.yml`, por isso o modo direto funciona da mesma maneira (o túnel do ngrok corre no teu computador e aponta para a porta 3000).

- **Parar:** `Ctrl+C` (ou `docker compose down` noutro terminal). As publicações, as ligações às contas e as imagens ficam guardadas em volumes do Docker.
- **Voltar ao início** (apaga as publicações, as ligações e as imagens): `docker compose down -v`.
- **Mudaste o `.env`?** Corre `docker compose up --build` outra vez (ou `docker compose up -d --force-recreate`).
- **A porta 3000 está ocupada?** No `docker-compose.yml` troca `"3000:3000"` por `"8080:3000"` e abre http://localhost:8080 (e aponta o túnel para a porta 8080).

## Como se usa

- **Mudar de mês:** botões `‹` e `›`. O botão "Hoje" volta ao mês atual.
- **Filtrar:** "Todas", "Instagram" ou "TikTok" (por cima do calendário).
- **Criar:** botão "Nova publicação" ou, no computador, um clique num dia (os dias que já passaram não deixam).
  Escolhe a rede, escreve a legenda (máximo 2200 caracteres), junta uma imagem, escolhe a data e a hora e carrega em "Agendar publicação".
  (No modo direto a imagem é obrigatória. Nos outros é opcional.)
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
| **Erro** | Não saiu. A janela explica porquê (só no modo direto). | Sim: corrige e carrega em «Agendar outra vez». Também se pode eliminar. |

## Para que serve cada ficheiro

São 17 ficheiros.

| Ficheiro | Para que serve |
|---|---|
| `server/index.js` | O servidor: a API (ver, criar, editar, eliminar publicações e receber imagens), grava no ficheiro JSON e mostra as imagens. Tem a palavra-passe e o **agendador** que publica à hora marcada. Depois do `npm run build`, mostra também o site. |
| `server/redes.js` | **Tudo o que fala com o Instagram e o TikTok:** ligar a conta (login), guardar e renovar as chaves de acesso, verificar uma publicação e publicá-la. Só se usa no modo direto. |
| `server/swonkie.js` | A ligação à API da Swonkie. Só se usa no modo Swonkie. |
| `src/main.jsx` | Arranca o React, carrega o Bootstrap e mostra o `App`. |
| `src/App.jsx` | O ecrã principal: guarda as publicações e o mês, fala com o servidor (todos os `fetch` estão aqui), mostra as contas ligadas e junta o calendário com o formulário. |
| `src/Calendario.jsx` | Desenha a grelha do mês (segunda a domingo) e as publicações em cada dia. No telemóvel desenha as bolinhas e a lista do dia. |
| `src/Formulario.jsx` | A janela para criar, editar ou ver uma publicação (e para ver o erro de uma que falhou). |
| `src/Pecas.jsx` | Pequenas peças usadas em vários sítios: ícones, o quadradinho do Instagram/TikTok, a etiqueta do estado e o logótipo. |
| `src/App.css` | O aspeto do site (cores, letra, calendário, janela). Está dividido em secções com comentários. |
| `index.html` | A página onde o React aparece (e a letra Plus Jakarta Sans, do Google Fonts). |
| `package.json` | Lista as bibliotecas (`react`, `react-dom`, `bootstrap`, `express` e, só para desenvolver, `vite`) e os comandos `npm run ...`. |
| `vite.config.js` | Configura o Vite e reencaminha `/api` e `/uploads` para o servidor. |
| `Dockerfile` | A "receita" do Docker: compila o site e deixa só o que é preciso para correr. |
| `docker-compose.yml` | Arranca a app no Docker (porta 3000), passa-lhe as chaves do `.env` e guarda os dados em volumes. |
| `.dockerignore` | Diz ao Docker o que não deve copiar para dentro da imagem (nunca copia o `.env`). |
| `.gitignore` | Diz ao Git o que não deve guardar (`node_modules`, `dist`, `.env`, dados, ligações e imagens criados pela app). |
| `README.md` | Este ficheiro. |

Criados sozinhos quando o servidor corre: `server/data/publicacoes.json` (as publicações), `server/data/ligacoes.json` (as chaves de acesso às contas, só no modo direto) e `server/uploads/` (as imagens).
Para voltar às publicações de demonstração, pára o servidor, apaga `server/data/publicacoes.json` e arranca outra vez (no modo demonstração).

## Como funciona

```
Browser (React) --> /api/...  --> Express (server/index.js) --> server/data/publicacoes.json
                                                            --> server/uploads/   (as imagens; no modo direto o Instagram e o TikTok vão buscá-las a /uploads/...)
                                                            --> server/redes.js   --> Instagram e TikTok   (modo direto)
                                                            --> server/swonkie.js --> API da Swonkie       (modo Swonkie)
```

- O React nunca mexe nos ficheiros: pede tudo ao servidor com `fetch`.
- Em desenvolvimento, o Vite (porta 5173) passa os pedidos `/api` e `/uploads` para o servidor (porta 3000).
- Cada publicação tem: `id`, `rede` ("Instagram" ou "TikTok"), `legenda`, `imagem` (endereço ou `null`), `dataHora` (em UTC) e `estado` ("agendada", "a-publicar", "publicada" ou "erro"). No modo direto tem também o `link` (depois de publicada) e o `erroMensagem` (se falhou).
- O servidor confere sempre os dados (rede, legenda, data no futuro, imagem) e responde com uma mensagem de erro em português, que o site mostra. No modo direto confere também as regras de cada rede **antes de agendar**, para o erro aparecer logo no formulário.
- O design é o da primeira versão do projeto (azul, letra Plus Jakarta Sans), feito por cima do Bootstrap 5 em `src/App.css`.

## Alternativa: ligar à Swonkie (ainda não testado)

Se não quiseres usar as tuas contas diretamente, a app também sabe agendar através da Swonkie ([documentação](https://docs.swonkie.dev)):

1. Precisas de uma **API ID** e de uma **API Key** da Swonkie.
2. No `.env` (e **sem** chaves do Instagram/TikTok, senão ganha o modo direto):

   ```
   SWONKIE_API_ID=o-teu-id
   SWONKIE_API_KEY=a-tua-chave
   ```

3. Reinicia o servidor. O aviso azul passa a dizer «Ligado à Swonkie».
4. Se já tiveres publicações de demonstração guardadas, apaga `server/data/publicacoes.json` (no Docker: `docker compose down -v`).

Opcional: `SWONKIE_PERFIL_INSTAGRAM=...` e/ou `SWONKIE_PERFIL_TIKTOK=...` (o id do perfil) se a conta tiver vários perfis.
Limites: **nunca foi testado com a Swonkie a sério** (foi escrito a partir da documentação e testado contra uma simulação minha), a imagem é obrigatória, e o estado «Publicada» ainda é calculado pela hora.

## Problemas comuns

- **"Não consegui falar com o servidor. Está a correr?"** O servidor (terminal 1) não está a correr. Se no terminal do Vite aparecer `http proxy error`, é o mesmo problema.
- **"Não consegui arrancar o servidor na porta 3000":** essa porta já está a ser usada (por exemplo, o servidor ainda aberto noutro terminal, ou a versão antiga do projeto). Fecha-o e tenta outra vez.
- **O servidor sai logo com «No modo direto o servidor precisa de uma palavra-passe»:** falta a linha `PALAVRA_PASSE=...` no `.env`. No modo direto é obrigatória.
- **O browser pede utilizador e palavra-passe:** é normal no modo direto. O utilizador é qualquer coisa; a palavra-passe é a do `.env`.
- **O aviso azul diz «Falta o PUBLIC_BASE_URL»:** põe no `.env` o endereço do túnel (com `https://`), sem a barra no fim, e reinicia o servidor.
- **Ao ligar o Instagram: erro de «redirect_uri» ou o login não abre:** o endereço no painel da Meta tem de ser **exatamente** `PUBLIC_BASE_URL/api/connections/instagram/callback` (e a conta tem de ser Instagram Tester da app e ter aceitado o convite). O mesmo para o TikTok com `/tiktok/callback`.
- **Agendei, mas o Instagram diz que não consegue aceder à imagem:** o túnel está desligado ou o `PUBLIC_BASE_URL` está errado. Teste: abre `PUBLIC_BASE_URL/uploads/` seguido do nome de uma imagem, numa janela anónima do browser, e a imagem tem de aparecer.
- **TikTok: «não confia no endereço das imagens»:** falta a verificação do prefixo `PUBLIC_BASE_URL/uploads/` no portal do TikTok (passo 4.5). Se mudaste de endereço, tens de a repetir.
- **TikTok: «app ainda não foi auditada»:** normal. Só publica em privado e a conta do TikTok tem de estar privada (ver passo 4).
- **«A publicação pode ter saído: confirma na app»:** a rede não respondeu e o servidor não sabe se saiu. Vê na app do Instagram/TikTok **antes** de agendares outra vez.
- **Uma publicação ficou em «Erro» porque o computador estava desligado:** o servidor só publica até 60 minutos depois da hora. Carrega na publicação e em «Agendar outra vez».
- **`vite` não é reconhecido / `vite: not found`:** falta o `npm install`.
- **Erro com a versão do Node:** atualiza o Node para a versão 20.19 ou mais recente.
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
