// PUBLICAR A SÉRIO NO INSTAGRAM E NO TIKTOK
// Tudo o que fala diretamente com o Instagram e com o TikTok fica neste ficheiro. O resto do servidor só usa as
// funções do fim (ligar a conta, ver o estado das ligações, verificar uma publicação e publicá-la).
//
// COMO FUNCIONA
//   1. LIGAR A CONTA (uma vez por rede). Carregas em «Ligar» no site, entras no Instagram/TikTok e aceitas as permissões.
//      A rede devolve um "token" (uma chave que deixa esta app publicar em teu nome). Fica cifrado na base SQLite,
//      associado exclusivamente à conta do utilizador que fez a ligação.
//   2. PUBLICAR (à hora marcada). O servidor chama publicar() e a rede publica a imagem.
//      Nenhuma das duas APIs sabe agendar: quem espera pela hora é o nosso servidor (ver o agendador no index.js).
//   3. AS IMAGENS. O Instagram e o TikTok não recebem o ficheiro: recebem um endereço e vão buscar a imagem a esse
//      endereço. Por isso o servidor tem de estar na internet, em HTTPS (PUBLIC_BASE_URL no .env; ver README).
//
// ATENÇÃO: este ficheiro ainda NÃO FOI TESTADO com o Instagram e o TikTok a sério (precisa das tuas contas). Foi escrito
// a partir da documentação oficial e testado contra simulações feitas por mim. Se algo falhar, a mensagem de erro
// aparece na publicação (no calendário) e no terminal do servidor.

import crypto from 'node:crypto';
import { cifrarDados, db, decifrarDados } from './db.js';
import fs from 'node:fs';
import path from 'node:path';

// As chaves podem estar num ficheiro chamado .env.
if (fs.existsSync('.env')) process.loadEnvFile('.env');

const env = (nome) => (process.env[nome] || '').trim();

const REDES = ['Instagram', 'TikTok'];
const MINUTO = 60_000;
const DIA = 24 * 60 * MINUTO;
const MAX_VIDEO = 100 * 1024 * 1024;

// O endereço público do servidor, em HTTPS e sem a barra final. Por exemplo: https://abc123.ngrok-free.app
const BASE_PUBLICA = env('PUBLIC_BASE_URL').replace(/\/+$/, '');

// O Instagram Unified Login usa as credenciais da app Meta e uma configuração de Facebook Login for Business.
const CHAVES = {
  Instagram: {
    id: env('META_APP_ID'),
    segredo: env('META_APP_SECRET'),
    configId: env('INSTAGRAM_UNIFIED_CONFIG_ID'),
  },
  TikTok: { id: env('TIKTOK_CLIENT_KEY'), segredo: env('TIKTOK_CLIENT_SECRET') },
};

const instagramAntigo = Boolean(env('INSTAGRAM_APP_ID') || env('INSTAGRAM_APP_SECRET'));
const instagramIniciado = Boolean(CHAVES.Instagram.id || CHAVES.Instagram.segredo || CHAVES.Instagram.configId || instagramAntigo);
const configurada = (rede) =>
  rede === 'Instagram'
    ? Boolean(CHAVES.Instagram.id && CHAVES.Instagram.segredo && CHAVES.Instagram.configId)
    : Boolean(CHAVES[rede].id && CHAVES[rede].segredo);

// Uma configuração parcial mantém o modo direto ativo e mostra um aviso, em vez de simular publicações.
export const modoDireto = instagramIniciado || Boolean(CHAVES.TikTok.id || CHAVES.TikTok.segredo);

// Unified Login usa a Graph API da Meta.
const GRAPH = `https://graph.facebook.com/${env('INSTAGRAM_GRAPH_VERSION') || 'v27.0'}`;
const TIKTOK = 'https://open.tiktokapis.com';

// TikTok: quem pode ver a publicação. Enquanto a tua app não for auditada pelo TikTok, só «SELF_ONLY» (só eu) funciona.
const VISIBILIDADES = ['SELF_ONLY', 'FOLLOWER_OF_CREATOR', 'MUTUAL_FOLLOW_FRIENDS', 'PUBLIC_TO_EVERYONE'];
const VISIBILIDADE_TIKTOK = VISIBILIDADES.includes(env('TIKTOK_VISIBILIDADE')) ? env('TIKTOK_VISIBILIDADE') : 'SELF_ONLY';

const agora = () => new Date().toISOString();
const esperar = (milissegundos) => new Promise((continuar) => setTimeout(continuar, milissegundos));
const resumir = (texto, maximo = 280) => {
  const limpo = String(texto ?? '').replace(/\s+/g, ' ').trim();
  return limpo.length > maximo ? `${limpo.slice(0, maximo - 1)}…` : limpo;
};

// Um erro com uma mensagem já pronta para mostrar no site. Os campos dizem ao agendador o que fazer a seguir:
//   temporario    vale a pena tentar outra vez daqui a um minuto (a rede estava ocupada, a internet falhou...)
//   incerto       o pedido pode ter chegado à rede mesmo sem resposta: NUNCA se repete (podia publicar duas vezes)
//   autenticacao  o token já não serve: é preciso ligar a conta outra vez
export class ErroDaRede extends Error {
  constructor(mensagem, { temporario = false, incerto = false, autenticacao = false } = {}) {
    super(mensagem);
    this.temporario = temporario;
    this.incerto = incerto;
    this.autenticacao = autenticacao;
  }
}

// ---------- Pedidos à internet ----------

// Faz um pedido e devolve { status, ok, dados (o JSON), texto }. Só lança erro se não houver internet (ou se demorar).
async function pedir(endereco, { metodo = 'GET', consulta = {}, json, formulario, cabecalhos = {} } = {}) {
  const url = new URL(endereco);
  for (const [chave, valor] of Object.entries(consulta)) url.searchParams.set(chave, valor);

  const opcoes = { method: metodo, headers: { Accept: 'application/json', ...cabecalhos }, signal: AbortSignal.timeout(30_000) };
  if (json) {
    opcoes.body = JSON.stringify(json);
    opcoes.headers['Content-Type'] = 'application/json; charset=UTF-8';
  } else if (formulario) {
    opcoes.body = new URLSearchParams(formulario); // o fetch põe sozinho o Content-Type certo
  }

  let resposta;
  let texto;
  try {
    resposta = await fetch(url, opcoes);
    texto = await resposta.text();
  } catch {
    throw new ErroDaRede('Não consegui falar com o Instagram/TikTok. Tens internet?', { temporario: true, incerto: true });
  }
  let dados = null;
  try {
    dados = JSON.parse(texto);
  } catch {
    // a resposta não era JSON
  }
  return { status: resposta.status, ok: resposta.ok, dados, texto };
}

// ---------- Mensagens de erro (em português) ----------

const ERROS_INSTAGRAM = {
  2207001: 'O Instagram teve um problema temporário ao processar a imagem.',
  2207003: 'O Instagram demorou demasiado a descarregar a imagem do teu servidor.',
  2207004: 'A imagem é demasiado grande para o Instagram (máximo 8 MB).',
  2207005: 'O Instagram só aceita imagens JPEG.',
  2207006: 'O Instagram perdeu a publicação em preparação.',
  2207008: 'A publicação em preparação expirou no Instagram.',
  2207009: 'A proporção da imagem não é aceite pelo Instagram (tem de estar entre 4:5 e 1,91:1).',
  2207010: 'A legenda excede os limites do Instagram (2200 caracteres, 30 hashtags e 20 menções).',
  2207020: 'A imagem expirou no Instagram antes de ser publicada.',
  2207023: 'O Instagram não reconheceu o tipo de ficheiro.',
  2207027: 'O Instagram ainda não terminou de preparar a imagem.',
  2207032: 'O Instagram não conseguiu criar a publicação.',
  2207040: 'Há demasiadas menções na legenda (o Instagram aceita 20 no máximo).',
  2207042: 'Atingiste o limite diário de publicações do Instagram. Volta a tentar amanhã.',
  2207050: 'A conta do Instagram está restringida. Abre a app do Instagram e conclui o que for pedido.',
  2207051: 'O Instagram restringiu esta ação (suspeita de spam). Abre a app do Instagram para verificar a conta.',
  2207052: 'O Instagram não conseguiu aceder à imagem. Confirma que o PUBLIC_BASE_URL está certo e que o túnel está ligado.',
  2207053: 'O Instagram teve um erro desconhecido a receber a imagem.',
};
// Destes erros, os que costumam passar sozinhos (volta-se a tentar passado um minuto).
const TEMPORARIOS_INSTAGRAM = [2207001, 2207003, 2207006, 2207008, 2207020, 2207027, 2207032, 2207052, 2207053];
const LIGACAO_INVALIDA = 'a ligação deixou de ser válida (o token expirou, foi revogado ou faltam permissões). Volta a ligar a conta.';

function erroDoInstagram(resposta) {
  const erro = resposta.dados?.error || {};
  const codigo = Number(erro.code);
  const subcodigo = Number(erro.error_subcode);

  if (ERROS_INSTAGRAM[subcodigo]) return new ErroDaRede(ERROS_INSTAGRAM[subcodigo], { temporario: TEMPORARIOS_INSTAGRAM.includes(subcodigo) });
  if (codigo === 190 || codigo === 10 || resposta.status === 401) return new ErroDaRede(`No Instagram, ${LIGACAO_INVALIDA}`, { autenticacao: true });
  if ([4, 17, 32, 613, 80002].includes(codigo)) {
    return new ErroDaRede('O Instagram limitou temporariamente os pedidos desta app. Tenta outra vez daqui a pouco.', { temporario: true });
  }
  if (resposta.status >= 500) return new ErroDaRede('O Instagram teve um erro temporário.', { temporario: true, incerto: true });
  return new ErroDaRede(`O Instagram recusou o pedido: ${resumir(erro.error_user_msg || erro.message || resposta.texto || `erro ${resposta.status}`)}`);
}

const ERROS_TIKTOK = {
  access_token_invalid: { texto: `No TikTok, ${LIGACAO_INVALIDA}`, autenticacao: true },
  scope_not_authorized: { texto: 'Falta a permissão de publicação (video.publish). Volta a ligar a conta e aceita todas as permissões.', autenticacao: true },
  rate_limit_exceeded: { texto: 'O TikTok limitou temporariamente os pedidos desta app. Tenta outra vez daqui a pouco.', temporario: true },
  internal_error: { texto: 'O TikTok teve um erro temporário.', temporario: true, incerto: true },
  spam_risk_too_many_posts: { texto: 'Esta conta atingiu o limite diário de publicações do TikTok. Volta a tentar amanhã.' },
  spam_risk_too_many_pending_share: { texto: 'Esta conta atingiu o limite diário de envios do TikTok. Volta a tentar amanhã.' },
  spam_risk_user_banned_from_posting: { texto: 'O TikTok impediu esta conta de publicar novos conteúdos.' },
  reached_active_user_cap: { texto: 'A app TikTok atingiu a quota diária de utilizadores a publicar. Volta a tentar amanhã.' },
  unaudited_client_can_only_post_to_private_accounts: {
    texto: 'A tua app TikTok ainda não foi auditada pelo TikTok: só pode publicar em privado («Só eu») e a conta tem de estar privada.',
  },
  url_ownership_unverified: {
    texto: 'O TikTok não confia no endereço das imagens. Verifica o prefixo PUBLIC_BASE_URL/uploads/ no portal de programadores do TikTok (ver README).',
  },
  privacy_level_option_mismatch: { texto: 'A visibilidade escolhida não está disponível nesta conta do TikTok. Muda o TIKTOK_VISIBILIDADE no .env.' },
};

// Motivos de falha (fail_reason) que o TikTok indica ao perguntarmos o estado da publicação.
const FALHAS_TIKTOK = {
  picture_size_check_failed: 'O TikTok não aceita a resolução da imagem (entre 360 e 4096 píxeis de lado).',
  file_format_check_failed: 'O TikTok não aceita o formato do ficheiro.',
  photo_pull_failed:
    'O TikTok não conseguiu descarregar a imagem. O endereço tem de ser público, em HTTPS, sem redireções e de um prefixo verificado no portal do TikTok.',
  publish_cancelled: 'A publicação foi cancelada no TikTok.',
  auth_removed: 'A autorização da app foi removida no TikTok. Volta a ligar a conta.',
  internal: 'O TikTok teve um erro interno ao publicar.',
  spam_risk_too_many_posts: 'Esta conta atingiu o limite diário de publicações do TikTok. Volta a tentar amanhã.',
  spam_risk_user_banned_from_posting: 'O TikTok impediu esta conta de publicar novos conteúdos.',
  spam_risk_text: 'O TikTok sinalizou o texto da publicação como possível spam.',
  spam_risk: 'O TikTok bloqueou a publicação por risco de spam.',
};

function erroDoTikTok(resposta) {
  const erro = resposta.dados?.error && typeof resposta.dados.error === 'object' ? resposta.dados.error : {};
  const conhecido = ERROS_TIKTOK[erro.code];
  if (conhecido) {
    const { texto, ...marcas } = conhecido;
    return new ErroDaRede(texto, marcas);
  }
  if (resposta.status === 401) return new ErroDaRede(ERROS_TIKTOK.access_token_invalid.texto, { autenticacao: true });
  if (resposta.status === 429) return new ErroDaRede(ERROS_TIKTOK.rate_limit_exceeded.texto, { temporario: true });
  if (resposta.status >= 500) return new ErroDaRede(ERROS_TIKTOK.internal_error.texto, { temporario: true, incerto: true });
  return new ErroDaRede(`O TikTok recusou o pedido: ${resumir(erro.message || resposta.texto || `erro ${resposta.status}`)}`);
}

// Erros do pedido de tokens do TikTok: { error, error_description }.
function erroDeLoginTikTok(resposta, aRenovar) {
  const descricao = resumir(resposta.dados?.error_description || resposta.dados?.error || resposta.texto || `erro ${resposta.status}`);
  if (resposta.status >= 500) return new ErroDaRede('O TikTok teve um erro temporário. Tenta outra vez.', { temporario: true });
  if (aRenovar) return new ErroDaRede(`No TikTok, a ligação já não é válida (${descricao}). Volta a ligar a conta.`, { autenticacao: true });
  return new ErroDaRede(`O TikTok recusou o login: ${descricao}`);
}

// Cada ligação pertence a uma conta da app; os tokens nunca são partilhados entre utilizadores.
function lerLigacao(userId, rede) {
  const row = db.prepare('SELECT data FROM social_connections WHERE user_id = ? AND network = ?').get(userId, rede);
  return row ? JSON.parse(decifrarDados(row.data)) : null;
}

function todasAsLigacoes(userId) {
  const rows = db.prepare('SELECT network, data FROM social_connections WHERE user_id = ?').all(userId);
  return Object.fromEntries(rows.map(({ network, data }) => [network, JSON.parse(decifrarDados(data))]));
}

function guardarLigacao(userId, rede, ligacao) {
  db.prepare(`
    INSERT INTO social_connections (user_id, network, data) VALUES (?, ?, ?)
    ON CONFLICT(user_id, network) DO UPDATE SET data = excluded.data
  `).run(userId, rede, cifrarDados(JSON.stringify(ligacao)));
}

function mudarLigacao(userId, rede, mudancas) {
  if (mudancas === null) {
    db.prepare('DELETE FROM social_connections WHERE user_id = ? AND network = ?').run(userId, rede);
    return;
  }
  guardarLigacao(userId, rede, { ...lerLigacao(userId, rede), ...mudancas });
}

const depoisDe = (segundos) => new Date(Date.now() + Number(segundos) * 1000).toISOString();

// ---------- 1. Ligar a conta ----------

const loginsPendentes = new Map(); // state -> { userId, rede, criadoEm }

const enderecoDeRetorno = (rede) => `${BASE_PUBLICA}/api/connections/${rede.toLowerCase()}/callback`;

function exigirConfigurada(rede) {
  if (!configurada(rede)) {
    if (rede === 'Instagram') {
      throw new ErroDaRede('O Instagram Unified Login precisa de META_APP_ID, META_APP_SECRET e INSTAGRAM_UNIFIED_CONFIG_ID no ficheiro .env.');
    }
    const [id, segredo] = ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET'];
    throw new ErroDaRede(`O ${rede} não está configurado: faltam ${id} e ${segredo} no ficheiro .env.`);
  }
}

// Devolve o endereço do site da rede onde a pessoa entra e aceita as permissões. O servidor leva o browser para lá.
export function comecarLigacao(rede, userId) {
  exigirConfigurada(rede);
  if (!BASE_PUBLICA.startsWith('https://')) {
    throw new ErroDaRede('Falta um PUBLIC_BASE_URL público com HTTPS no ficheiro .env para receber o retorno da Meta.');
  }

  const state = crypto.randomUUID();
  for (const [antigo, pendente] of loginsPendentes) if (Date.now() - pendente.criadoEm > 15 * MINUTO) loginsPendentes.delete(antigo);
  loginsPendentes.set(state, { userId, rede, criadoEm: Date.now() });

  const url = new URL(rede === 'Instagram' ? 'https://www.facebook.com/dialog/oauth' : 'https://www.tiktok.com/v2/auth/authorize/');
  url.searchParams.set(rede === 'Instagram' ? 'client_id' : 'client_key', CHAVES[rede].id);
  url.searchParams.set('redirect_uri', enderecoDeRetorno(rede));
  url.searchParams.set('response_type', 'code');
  if (rede === 'Instagram') {
    url.searchParams.set('config_id', CHAVES.Instagram.configId);
    url.searchParams.set('display', 'popup');
    url.searchParams.set('override_default_response_type', 'true');
    url.searchParams.set('prompt', 'login');
  } else {
    url.searchParams.set('scope', 'user.info.basic,video.publish');
  }
  url.searchParams.set('state', state);
  return url.toString();
}

// A rede traz a pessoa de volta com um "código". Trocamo-lo por tokens e guardamos a ligação.
export async function terminarLigacao(rede, { code, state }, userId) {
  const pendente = loginsPendentes.get(state);
  loginsPendentes.delete(state); // cada "state" só serve uma vez
  if (!pendente || pendente.userId !== userId || pendente.rede !== rede || Date.now() - pendente.criadoEm > 15 * MINUTO) {
    throw new ErroDaRede('O pedido de ligação expirou ou não foi feito por esta app. Carrega em «Ligar» outra vez.');
  }
  const ligacao = rede === 'Instagram' ? await ligarInstagram(code) : await ligarTikTok(code);
  mudarLigacao(userId, rede, { ...ligacao, precisaReligar: false });
}

async function ligarInstagram(codigo) {
  const tokenRes = await pedir(`${GRAPH}/oauth/access_token`, {
    consulta: {
      client_id: CHAVES.Instagram.id,
      client_secret: CHAVES.Instagram.segredo,
      redirect_uri: enderecoDeRetorno('Instagram'),
      code: codigo,
    },
  });
  if (!tokenRes.ok || !tokenRes.dados?.access_token) throw erroDoInstagram(tokenRes);
  const token = tokenRes.dados.access_token;

  const negocio = await pedir(`${GRAPH}/me`, { consulta: { fields: 'client_business_id', access_token: token } });
  if (!negocio.ok) throw erroDoInstagram(negocio);
  const businessId = negocio.dados?.client_business_id;
  if (!businessId) throw new ErroDaRede('A Meta não devolveu o portfólio comercial autorizado. Tenta ligar novamente e seleciona o portfólio.');

  const contasRes = await pedir(`${GRAPH}/me/assigned_instagram_accounts`, {
    consulta: { fields: 'id,username', access_token: token },
  });
  if (!contasRes.ok) throw erroDoInstagram(contasRes);
  const contas = contasRes.dados?.data;
  if (!Array.isArray(contas) || contas.length === 0) {
    throw new ErroDaRede('A Meta não partilhou uma conta profissional do Instagram. No ecrã de autorização, seleciona a conta e permite instagram_basic e instagram_content_publish.');
  }
  if (contas.length > 1) {
    throw new ErroDaRede('A Meta partilhou mais de uma conta Instagram. Desliga a ligação e escolhe apenas uma conta ao autorizar.');
  }

  const conta = contas[0];
  if (!conta?.id || !conta?.username) {
    throw new ErroDaRede('A Meta não devolveu os dados da conta Instagram. Confirma que selecionaste uma conta profissional.');
  }
  const segundosExpiracao = Number(tokenRes.dados.expires_in);
  const expira = Number.isFinite(segundosExpiracao) && segundosExpiracao > 0 ? depoisDe(segundosExpiracao) : null;
  return {
    idConta: String(conta.id),
    nome: `@${conta.username}`,
    token,
    businessId: String(businessId),
    configId: CHAVES.Instagram.configId,
    expira,
    renovadoEm: agora(),
  };
}

async function ligarTikTok(codigo) {
  const resposta = await pedir(`${TIKTOK}/v2/oauth/token/`, {
    metodo: 'POST',
    formulario: {
      client_key: CHAVES.TikTok.id,
      client_secret: CHAVES.TikTok.segredo,
      code: codigo,
      grant_type: 'authorization_code',
      redirect_uri: enderecoDeRetorno('TikTok'),
    },
  });
  const dados = resposta.dados;
  if (!resposta.ok || !dados?.access_token) throw erroDeLoginTikTok(resposta, false);
  if (!String(dados.scope || '').split(',').includes('video.publish')) {
    throw new ErroDaRede('Falta a permissão para publicar (video.publish). Volta a ligar a conta e aceita todas as permissões pedidas.');
  }

  // O nome da conta vem das "opções do criador" (o TikTok obriga a pedi-las antes de publicar). Se falhar, liga-se na mesma.
  let nome = 'Conta TikTok';
  try {
    const criador = await opcoesDoCriador(dados.access_token);
    nome = criador.creator_username ? `@${criador.creator_username}` : criador.creator_nickname || nome;
  } catch {
    // o nome é só um extra
  }
  return {
    idConta: String(dados.open_id),
    nome,
    token: dados.access_token,
    expira: depoisDe(dados.expires_in),
    tokenRenovacao: dados.refresh_token || null,
    expiraRenovacao: dados.refresh_expires_in ? depoisDe(dados.refresh_expires_in) : null,
    renovadoEm: agora(),
  };
}

export async function desligar(rede, userId) {
  const ligacao = lerLigacao(userId, rede);
  if (rede === 'TikTok' && ligacao) {
    // O TikTok deixa-nos cancelar o token. O Instagram não: para o cancelar, vai às definições do Instagram.
    await pedir(`${TIKTOK}/v2/oauth/revoke/`, {
      metodo: 'POST',
      formulario: { client_key: CHAVES.TikTok.id, client_secret: CHAVES.TikTok.segredo, token: ligacao.token },
    }).catch(() => {});
  }
  mudarLigacao(userId, rede, null);
}

// ---------- 2. Manter o token válido ----------

const caducou = (data) => Number.isFinite(Date.parse(data)) && Date.parse(data) < Date.now();

// Os tokens Unified Login seguem a validade escolhida na configuração Meta; a configuração recomendada usa «Never».
// TikTok: o token de acesso dura pouco; renovamos quando faltam menos de 5 minutos (e o de renovação, aos 30 dias).
function precisaRenovar(rede, ligacao) {
  if (rede === 'Instagram') return false;
  const faltam = Date.parse(ligacao.expira) - Date.now();
  const faltamRenovacao = Date.parse(ligacao.expiraRenovacao) - Date.now();
  return faltam < 5 * MINUTO || faltamRenovacao < 30 * DIA;
}

const renovacoesEmCurso = new Map();

function renovar(rede, userId) {
  const chave = `${userId}:${rede}`;
  if (!renovacoesEmCurso.has(chave)) {
    renovacoesEmCurso.set(chave, fazerRenovacao(rede, userId).finally(() => renovacoesEmCurso.delete(chave)));
  }
  return renovacoesEmCurso.get(chave);
}

async function fazerRenovacao(rede, userId) {
  const antiga = lerLigacao(userId, rede);
  if (!antiga) throw new ErroDaRede(`O ${rede} ainda não está ligado.`, { autenticacao: true });
  let mudancas;

  if (rede === 'Instagram') {
    throw new ErroDaRede(`No Instagram, ${LIGACAO_INVALIDA}`, { autenticacao: true });
  }
  if (!antiga.tokenRenovacao) throw new ErroDaRede(`No TikTok, ${LIGACAO_INVALIDA}`, { autenticacao: true });
  const resposta = await pedir(`${TIKTOK}/v2/oauth/token/`, {
    metodo: 'POST',
    formulario: { client_key: CHAVES.TikTok.id, client_secret: CHAVES.TikTok.segredo, grant_type: 'refresh_token', refresh_token: antiga.tokenRenovacao },
  });
  if (!resposta.ok || !resposta.dados?.access_token) throw erroDeLoginTikTok(resposta, true);
  // O TikTok devolve um token de renovação novo e deixa de aceitar o antigo: guardar o novo é obrigatório.
  mudancas = {
    token: resposta.dados.access_token,
    expira: depoisDe(resposta.dados.expires_in),
    tokenRenovacao: resposta.dados.refresh_token || antiga.tokenRenovacao,
    expiraRenovacao: resposta.dados.refresh_expires_in ? depoisDe(resposta.dados.refresh_expires_in) : antiga.expiraRenovacao,
    renovadoEm: agora(),
  };

  // Se entretanto a conta foi desligada (ou trocada por outra), não se volta a guardar a ligação antiga.
  if (lerLigacao(userId, rede)?.idConta === antiga.idConta) mudarLigacao(userId, rede, mudancas);
  return { ...antiga, ...mudancas };
}

// Devolve a ligação pronta a usar (renovando o token se for preciso).
async function ligacaoAtual(userId, rede) {
  const ligacao = lerLigacao(userId, rede);
  if (!ligacao) throw new ErroDaRede(`O ${rede} ainda não está ligado. Carrega em «Ligar ${rede}» na barra do lado.`, { autenticacao: true });
  if (ligacao.precisaReligar) throw new ErroDaRede(`No ${rede}, ${LIGACAO_INVALIDA}`, { autenticacao: true });
  if (!precisaRenovar(rede, ligacao)) return ligacao;
  try {
    return await renovar(rede, userId);
  } catch (erro) {
    if (Date.parse(ligacao.expira) > Date.now() + MINUTO) return ligacao; // o token ainda serve: tenta-se com ele
    throw erro;
  }
}

// Chamada de vez em quando pelo servidor, para os tokens não caducarem mesmo que não se publique nada durante semanas.
export async function manterLigacoes() {
  const rows = db.prepare('SELECT user_id AS userId, network, data FROM social_connections').all();
  for (const { userId, network: rede, data } of rows) {
    const ligacao = JSON.parse(decifrarDados(data));
    if (!ligacao.precisaReligar && precisaRenovar(rede, ligacao)) {
      await renovar(rede, userId).catch((erro) => console.error(`Não consegui renovar uma ligação ao ${rede}: ${erro.message}`));
    }
  }
}

// ---------- 3. O que o site precisa de saber ----------

export function estadoDasLigacoes(userId) {
  const guardadas = todasAsLigacoes(userId);
  const contas = {};
  for (const rede of REDES) {
    const ligacao = guardadas[rede];
    const expirou = rede === 'Instagram' ? caducou(ligacao?.expira) : caducou(ligacao?.expiraRenovacao);
    contas[rede] = {
      configurada: configurada(rede),
      ligada: Boolean(ligacao),
      nome: ligacao?.nome || null,
      precisaReligar: Boolean(ligacao) && (ligacao.precisaReligar === true || expirou),
    };
  }
  return contas;
}

// Coisas que faltam ou estão mal no .env (o site mostra-as por baixo do aviso azul).
export function avisosDeConfiguracao() {
  const avisos = [];
  if (!BASE_PUBLICA) avisos.push('Falta o PUBLIC_BASE_URL no .env: sem um endereço público em HTTPS não dá para ligar contas nem publicar.');
  else if (!BASE_PUBLICA.startsWith('https://')) avisos.push('O PUBLIC_BASE_URL devia começar por https:// (o TikTok só aceita HTTPS).');
  if (instagramAntigo && !configurada('Instagram')) {
    avisos.push('INSTAGRAM_APP_ID/INSTAGRAM_APP_SECRET são do login antigo e não funcionam com apps Meta novas. Usa META_APP_ID, META_APP_SECRET e INSTAGRAM_UNIFIED_CONFIG_ID.');
  } else if (instagramIniciado && !configurada('Instagram')) {
    avisos.push('O Instagram Unified Login precisa de META_APP_ID, META_APP_SECRET e INSTAGRAM_UNIFIED_CONFIG_ID no .env.');
  }
  if ((CHAVES.TikTok.id || CHAVES.TikTok.segredo) && !configurada('TikTok')) {
    avisos.push('As chaves do TikTok estão incompletas no .env (são precisas TIKTOK_CLIENT_KEY e TIKTOK_CLIENT_SECRET).');
  }
  if (env('TIKTOK_VISIBILIDADE') && !VISIBILIDADES.includes(env('TIKTOK_VISIBILIDADE'))) {
    avisos.push(`TIKTOK_VISIBILIDADE inválida. Usa uma destas: ${VISIBILIDADES.join(', ')}. Por agora, usa SELF_ONLY.`);
  }
  return avisos;
}

// ---------- 4. Verificar uma publicação antes de a agendar ----------
// Assim o erro aparece logo no formulário e não só à hora de publicar. Devolve a mensagem de erro, ou null se estiver bem.

const MAX_IMAGEM = 8 * 1024 * 1024;

// Um ficheiro JPEG começa sempre pelos bytes FF D8 FF.
export const eJpeg = (bytes) => bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

// Lê a largura e a altura de um JPEG (procura o marcador "start of frame"). Devolve null se não conseguir.
function tamanhoDoJpeg(bytes) {
  let posicao = 2;
  while (posicao + 9 < bytes.length) {
    if (bytes[posicao] !== 0xff) {
      posicao += 1;
      continue;
    }
    const marcador = bytes[posicao + 1];
    if (marcador === 0xff) {
      posicao += 1; // preenchimento
    } else if (marcador === 0xd8 || marcador === 0x01 || (marcador >= 0xd0 && marcador <= 0xd7)) {
      posicao += 2; // marcadores sem tamanho
    } else if (marcador >= 0xc0 && marcador <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marcador)) {
      return { altura: bytes.readUInt16BE(posicao + 5), largura: bytes.readUInt16BE(posicao + 7) };
    } else {
      posicao += 2 + bytes.readUInt16BE(posicao + 2);
    }
  }
  return null;
}

const contar = (texto, regra) => (texto.match(regra) || []).length;

export function verificarAntes(publicacao, userId) {
  const rede = publicacao.rede;
  if (!configurada(rede)) return `O ${rede} não está configurado: faltam as chaves dele no ficheiro .env.`;
  if (!lerLigacao(userId, rede)) return `O ${rede} ainda não está ligado. Carrega em «Ligar ${rede}» na barra do lado.`;
  if (estadoDasLigacoes(userId)[rede].precisaReligar) return `A ligação ao ${rede} deixou de ser válida. Carrega em «Religar ${rede}» na barra do lado.`;
  if (!BASE_PUBLICA) return 'Falta o PUBLIC_BASE_URL no ficheiro .env (o endereço público em HTTPS). Sem ele a rede não consegue ir buscar o ficheiro.';
  if (!publicacao.imagem) return `O ${rede} não publica só texto: junta uma imagem ou vídeo.`;

  let bytes;
  try {
    bytes = fs.readFileSync(path.join(import.meta.dirname, 'uploads', path.basename(publicacao.imagem)));
  } catch {
    return 'Não encontro o ficheiro no servidor. Junta-o outra vez.';
  }
  if (publicacao.tipoMidia === 'video') {
    if (!publicacao.imagem.endsWith('.mp4') || bytes.toString('ascii', 4, 8) !== 'ftyp') return 'O vídeo tem de ser um ficheiro MP4 válido.';
    if (bytes.length > MAX_VIDEO) return 'O vídeo é demasiado grande: o limite é 100 MB.';
    return null;
  }
  if (!eJpeg(bytes)) return `O ${rede} só aceita imagens JPEG.`;
  if (bytes.length > MAX_IMAGEM) return `A imagem é demasiado grande: o ${rede} aceita no máximo 8 MB.`;

  if (rede === 'Instagram') {
    const tamanho = tamanhoDoJpeg(bytes);
    if (tamanho && tamanho.largura > 0 && tamanho.altura > 0) {
      const proporcao = tamanho.largura / tamanho.altura;
      if (proporcao < 0.795 || proporcao > 1.915) return `A imagem tem ${tamanho.largura}×${tamanho.altura} px; o Instagram só aceita proporções entre 4:5 e 1,91:1.`;
      if (tamanho.largura < 320) return `A imagem é demasiado pequena (${tamanho.largura} px de largura; o mínimo é 320 px).`;
    }
    if (contar(publicacao.legenda, /(?<![\p{L}\p{N}_&])#[\p{L}\p{N}_]+/gu) > 30) return 'O Instagram aceita no máximo 30 hashtags por publicação.';
    if (contar(publicacao.legenda, /(?<![\p{L}\p{N}_.@])@[A-Za-z0-9._]+/gu) > 20) return 'O Instagram aceita no máximo 20 menções (@) por publicação.';
  }
  return null;
}

// ---------- 5. Publicar ----------

// Publica já. Devolve { link } (o endereço da publicação, se a rede o disser). Lança um ErroDaRede se falhar.
export async function publicar(publicacao, userId) {
  const rede = publicacao.rede;
  try {
    return rede === 'Instagram' ? await publicarNoInstagram(publicacao, userId) : await publicarNoTikTok(publicacao, userId);
  } catch (erro) {
    if (erro.autenticacao && lerLigacao(userId, rede)) mudarLigacao(userId, rede, { precisaReligar: true }); // o site passa a mostrar «Religar»
    throw erro;
  }
}

async function publicarNoInstagram(publicacao, userId) {
  const ligacao = await ligacaoAtual(userId, 'Instagram');

  // Um pedido à API do Instagram: leva sempre o token. Se a resposta não for boa, lança o erro já em português.
  async function chamar(metodo, caminho, parametros) {
    const resposta =
      metodo === 'GET'
        ? await pedir(GRAPH + caminho, { consulta: { ...parametros, access_token: ligacao.token } })
        : await pedir(GRAPH + caminho, { metodo, json: { ...parametros, access_token: ligacao.token } });
    if (!resposta.ok) throw erroDoInstagram(resposta);
    return resposta.dados || {};
  }

  const video = publicacao.tipoMidia === 'video';
  const media = video
    ? { media_type: 'REELS', video_url: BASE_PUBLICA + publicacao.imagem, caption: publicacao.legenda, share_to_feed: true }
    : { image_url: BASE_PUBLICA + publicacao.imagem, caption: publicacao.legenda };
  // 1. Pede ao Instagram para preparar a publicação: ele vai buscar o ficheiro ao nosso endereço público.
  const contentor = await chamar('POST', `/${ligacao.idConta}/media`, media);
  if (!contentor.id) throw new ErroDaRede('Resposta inesperada do Instagram ao preparar a publicação.', { temporario: true });

  // 2. Espera que o Instagram acabe de processar a imagem (normalmente são poucos segundos).
  let estado = 'IN_PROGRESS';
  for (const espera of [1500, 3000, 5000, 8000, 12000, 15000, 0]) {
    estado = (await chamar('GET', `/${contentor.id}`, { fields: 'status_code' })).status_code || 'IN_PROGRESS';
    if (estado !== 'IN_PROGRESS') break;
    await esperar(espera);
  }
  if (estado === 'ERROR') throw new ErroDaRede('O Instagram não conseguiu processar o ficheiro (formato, tamanho ou proporção não suportados).');
  if (estado === 'EXPIRED') throw new ErroDaRede('O ficheiro expirou no Instagram antes de ser publicado.', { temporario: true });
  if (estado !== 'FINISHED') throw new ErroDaRede('O Instagram está a demorar a processar o ficheiro.', { temporario: true });

  // 3. Publica. A partir daqui, se não houver resposta não se sabe se saiu: nunca se repete o pedido.
  let publicada;
  try {
    publicada = await chamar('POST', `/${ligacao.idConta}/media_publish`, { creation_id: contentor.id });
  } catch (erro) {
    if (erro.incerto) throw new ErroDaRede('Não recebi resposta do Instagram ao publicar. A publicação pode ter saído: confirma no Instagram antes de agendares outra vez.');
    throw erro;
  }

  // 4. O endereço da publicação é um extra: se falhar, a publicação já saiu na mesma.
  let link = null;
  try {
    link = (await chamar('GET', `/${publicada.id}`, { fields: 'permalink' })).permalink || null;
  } catch {
    // não faz mal
  }
  return { link };
}

// Pergunta ao TikTok o que esta conta permite (visibilidades, comentários...). O TikTok obriga a fazê-lo antes de publicar.
async function opcoesDoCriador(token) {
  const resposta = await pedir(`${TIKTOK}/v2/post/publish/creator_info/query/`, {
    metodo: 'POST',
    cabecalhos: { Authorization: `Bearer ${token}` },
    json: {},
  });
  if (!resposta.ok || (resposta.dados?.error?.code ?? 'ok') !== 'ok') throw erroDoTikTok(resposta);
  return resposta.dados?.data || {};
}

async function publicarNoTikTok(publicacao, userId) {
  const ligacao = await ligacaoAtual(userId, 'TikTok');

  // Um pedido à API do TikTok: leva sempre o token. Devolve o campo "data" da resposta (e o texto, para os ids grandes).
  async function chamar(caminho, corpo) {
    const resposta = await pedir(TIKTOK + caminho, { metodo: 'POST', cabecalhos: { Authorization: `Bearer ${ligacao.token}` }, json: corpo });
    if (!resposta.ok || (resposta.dados?.error?.code ?? 'ok') !== 'ok') throw erroDoTikTok(resposta);
    return { dados: resposta.dados?.data || {}, texto: resposta.texto };
  }

  // 1. O que esta conta permite? Só se pode usar uma visibilidade que a conta ofereça.
  const criador = await opcoesDoCriador(ligacao.token);
  if (!(criador.privacy_level_options || []).includes(VISIBILIDADE_TIKTOK)) {
    throw new ErroDaRede(
      `Esta conta do TikTok não permite a visibilidade ${VISIBILIDADE_TIKTOK}. Permite: ${(criador.privacy_level_options || []).join(', ') || 'nenhuma'}. Muda o TIKTOK_VISIBILIDADE no .env.`,
    );
  }

  const video = publicacao.tipoMidia === 'video';
  // 2. Pede a publicação: o TikTok vai buscar o ficheiro ao nosso endereço (que tem de estar verificado no portal).
  const primeiraLinha = publicacao.legenda.split('\n')[0].trim();
  const postInfo = video
    ? {
        title: publicacao.legenda.slice(0, 2200),
        privacy_level: VISIBILIDADE_TIKTOK,
        disable_comment: Boolean(criador.comment_disabled),
        disable_duet: Boolean(criador.duet_disabled),
        disable_stitch: Boolean(criador.stitch_disabled),
        brand_content_toggle: Boolean(publicacao.parceriaPaga),
        brand_organic_toggle: Boolean(publicacao.promoveMarca),
      }
    : {
        ...(primeiraLinha ? { title: primeiraLinha.slice(0, 90) } : {}),
        description: publicacao.legenda.slice(0, 4000),
        privacy_level: VISIBILIDADE_TIKTOK,
        disable_comment: Boolean(criador.comment_disabled),
        auto_add_music: true,
      };
  const endpoint = video ? '/v2/post/publish/video/init/' : '/v2/post/publish/content/init/';
  const pedidoPublicacao = video
    ? { post_info: postInfo, source_info: { source: 'PULL_FROM_URL', video_url: BASE_PUBLICA + publicacao.imagem } }
    : {
        post_info: postInfo,
        source_info: { source: 'PULL_FROM_URL', photo_cover_index: 0, photo_images: [BASE_PUBLICA + publicacao.imagem] },
        post_mode: 'DIRECT_POST',
        media_type: 'PHOTO',
      };
  let idPublicacao;
  try {
    const iniciada = await chamar(endpoint, pedidoPublicacao);
    idPublicacao = iniciada.dados.publish_id;
  } catch (erro) {
    if (erro.incerto) throw new ErroDaRede('Não recebi resposta do TikTok ao publicar. A publicação pode ter saído: confirma no TikTok antes de agendares outra vez.');
    throw erro;
  }
  if (!idPublicacao) throw new ErroDaRede('Resposta inesperada do TikTok ao preparar a publicação.', { temporario: true });

  // 3. Pergunta ao TikTok como vai a publicação, até terminar (a publicação já foi pedida: nunca se repete o pedido).
  let falhasSeguidas = 0;
  for (const espera of [2000, 3000, 5000, 8000, 12000, 15000, 15000, 15000, 0]) {
    try {
      const { dados, texto } = await chamar('/v2/post/publish/status/fetch/', { publish_id: idPublicacao });
      falhasSeguidas = 0;
      if (dados.status === 'PUBLISH_COMPLETE') {
        // Os ids das publicações têm 19 dígitos: lemo-los do texto, porque um número de JavaScript perderia precisão.
        const id = /"publicaly_available_post_id"\s*:\s*\[\s*"?(\d+)"?/.exec(texto)?.[1];
        const utilizador = ligacao.nome.startsWith('@') ? ligacao.nome : null;
        return { link: id && utilizador ? `https://www.tiktok.com/${utilizador}/${video ? 'video' : 'photo'}/${id}` : null };
      }
      if (dados.status === 'FAILED') {
        throw new ErroDaRede(FALHAS_TIKTOK[dados.fail_reason] || `O TikTok não conseguiu publicar (${dados.fail_reason || 'motivo desconhecido'}).`);
      }
      if (dados.status === 'SEND_TO_USER_INBOX') {
        throw new ErroDaRede('O TikTok guardou a publicação na tua caixa de entrada em vez de a publicar. Termina-a na app do TikTok.');
      }
    } catch (erro) {
      if (!erro.temporario || ++falhasSeguidas >= 3) {
        if (erro.temporario) throw new ErroDaRede('Perdi a ligação ao TikTok enquanto a publicação era processada. Confirma no TikTok se saiu antes de agendares outra vez.');
        throw erro;
      }
    }
    await esperar(espera);
  }
  throw new ErroDaRede('O TikTok ainda está a processar a publicação. Confirma na app do TikTok se saiu antes de agendares outra vez.');
}
