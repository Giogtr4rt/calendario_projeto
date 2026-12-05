// Se não se sabe se uma publicação saiu, nunca se tenta outra vez (para não publicar duas vezes).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

if (fs.existsSync('.env')) process.loadEnvFile('.env');

const env = (nome) => (process.env[nome] || '').trim();

const REDES = ['Instagram', 'YouTube'];
const MINUTO = 60_000;
const DIA = 24 * 60 * MINUTO;

const BASE_PUBLICA = env('PUBLIC_BASE_URL').replace(/\/+$/, '');

const CHAVES = {
  Instagram: { id: env('INSTAGRAM_APP_ID'), segredo: env('INSTAGRAM_APP_SECRET') },
  YouTube: { id: env('YOUTUBE_CLIENT_ID'), segredo: env('YOUTUBE_CLIENT_SECRET') },
};

const configurada = (rede) => Boolean(CHAVES[rede].id && CHAVES[rede].segredo);
export const modoDireto = REDES.some((rede) => CHAVES[rede].id || CHAVES[rede].segredo);

const GRAPH = `https://graph.instagram.com/${env('INSTAGRAM_GRAPH_VERSION') || 'v27.0'}`;
const GOOGLE_OAUTH = 'https://oauth2.googleapis.com';
const YOUTUBE = 'https://www.googleapis.com/youtube/v3';
const YOUTUBE_UPLOAD = 'https://www.googleapis.com/upload/youtube/v3/videos';

const VISIBILIDADES = ['private', 'unlisted', 'public'];
const VISIBILIDADE_YOUTUBE = VISIBILIDADES.includes(env('YOUTUBE_VISIBILIDADE')) ? env('YOUTUBE_VISIBILIDADE') : 'private';

const agora = () => new Date().toISOString();
const esperar = (milissegundos) => new Promise((continuar) => setTimeout(continuar, milissegundos));
const resumir = (texto, maximo = 280) => {
  const limpo = String(texto ?? '').replace(/\s+/g, ' ').trim();
  return limpo.length > maximo ? `${limpo.slice(0, maximo - 1)}...` : limpo;
};

export class ErroDaRede extends Error {
  temporario: boolean;
  incerto: boolean;
  autenticacao: boolean;
  constructor(mensagem: string, { temporario = false, incerto = false, autenticacao = false } = {}) {
    super(mensagem);
    this.temporario = temporario;
    this.incerto = incerto;
    this.autenticacao = autenticacao;
  }
}

async function pedir(endereco: string, { metodo = 'GET', consulta = {}, json, formulario, cabecalhos = {}, corpo, limite = 30_000 }: { metodo?: string; consulta?: Record<string, any>; json?: any; formulario?: Record<string, any>; cabecalhos?: Record<string, string>; corpo?: any; limite?: number } = {}) {
  const url = new URL(endereco);
  for (const [chave, valor] of Object.entries(consulta)) url.searchParams.set(chave, valor);

  const opcoes: any = { method: metodo, headers: { Accept: 'application/json', ...cabecalhos }, signal: AbortSignal.timeout(limite) };
  if (json) {
    opcoes.body = JSON.stringify(json);
    opcoes.headers['Content-Type'] = 'application/json; charset=UTF-8';
  } else if (formulario) {
    opcoes.body = new URLSearchParams(formulario);
  } else if (corpo) {
    opcoes.body = corpo;
  }

  let resposta: any;
  let texto: string;
  try {
    resposta = await fetch(url, opcoes);
    texto = await resposta.text();
  } catch {
    throw new ErroDaRede('Não consegui falar com o Instagram/YouTube. Tens internet?', { temporario: true, incerto: true });
  }
  let dados = null;
  try {
    dados = JSON.parse(texto);
  } catch {
  }
  return { status: resposta.status, ok: resposta.ok, dados, texto, cabecalhos: resposta.headers };
}

const abrir = (dados) => (Array.isArray(dados?.data) ? dados.data[0] : dados);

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

function erroDeLoginInstagram(resposta) {
  const mensagem = resposta.dados?.error_message || resposta.dados?.error?.message || '';
  if (/already used|not found/i.test(mensagem)) return new ErroDaRede('O código de autorização já foi usado ou expirou. Carrega em "Ligar" outra vez.');
  return new ErroDaRede(`O Instagram recusou o login: ${resumir(mensagem || resposta.texto || `erro ${resposta.status}`)}`);
}

// Os erros da API do YouTube/Google vêm como { error: { code, message, errors: [{ reason }] } }
const ERROS_YOUTUBE = {
  quotaExceeded: 'A app atingiu a quota diária da API do YouTube (cada vídeo gasta 1600 de 10000 pontos). Volta a tentar amanhã.',
  uploadLimitExceeded: 'Este canal atingiu o limite diário de envios do YouTube. Volta a tentar amanhã.',
  youtubeSignupRequired: 'Esta conta Google não tem um canal do YouTube. Cria o canal no YouTube e liga a conta outra vez.',
  forbidden: 'O YouTube não deixou publicar com esta conta. Confirma as permissões e volta a ligar a conta.',
  invalidMetadata: 'O YouTube não aceitou o título ou a descrição (confirma os caracteres e o tamanho).',
  mediaBodyRequired: 'O YouTube não recebeu o vídeo.',
  videoTooLong: 'O vídeo é demasiado longo para esta conta do YouTube.',
};

function erroDoYoutube(resposta) {
  const erro = resposta.dados?.error && typeof resposta.dados.error === 'object' ? resposta.dados.error : {};
  const motivo = erro.errors?.[0]?.reason || erro.status;
  if (ERROS_YOUTUBE[motivo]) return new ErroDaRede(ERROS_YOUTUBE[motivo]);
  if (resposta.status === 401) return new ErroDaRede(`No YouTube, ${LIGACAO_INVALIDA}`, { autenticacao: true });
  if (resposta.status === 429) return new ErroDaRede('O YouTube limitou temporariamente os pedidos. Tenta outra vez daqui a pouco.', { temporario: true });
  if (resposta.status >= 500) return new ErroDaRede('O YouTube teve um erro temporário.', { temporario: true, incerto: true });
  return new ErroDaRede(`O YouTube recusou o pedido: ${resumir(erro.message || resposta.texto || `erro ${resposta.status}`)}`);
}

// Erros do pedido de tokens da Google: { error, error_description }
function erroDeLoginYoutube(resposta, aRenovar) {
  const descricao = resumir(resposta.dados?.error_description || resposta.dados?.error || resposta.texto || `erro ${resposta.status}`);
  if (resposta.status >= 500) return new ErroDaRede('A Google teve um erro temporário. Tenta outra vez.', { temporario: true });
  if (aRenovar) return new ErroDaRede(`No YouTube, a ligação já não é válida (${descricao}). Volta a ligar a conta.`, { autenticacao: true });
  return new ErroDaRede(`A Google recusou o login: ${descricao}`);
}

const pastaDados = path.join(process.cwd(), 'server', 'data');
const ficheiroLigacoes = path.join(pastaDados, 'ligacoes.json');

function chaveDeCifra() {
  if (process.env.DATA_ENCRYPTION_KEY) {
    const chave = Buffer.from(process.env.DATA_ENCRYPTION_KEY, 'base64');
    if (chave.length !== 32) throw new Error('DATA_ENCRYPTION_KEY tem de ser uma chave Base64 de 32 bytes.');
    return chave;
  }

  const ficheiroChave = path.join(pastaDados, '.social-token-key');
  try {
    const chave = fs.readFileSync(ficheiroChave);
    if (chave.length !== 32) throw new Error('A chave local de cifragem está inválida.');
    fs.chmodSync(ficheiroChave, 0o600);
    return chave;
  } catch (falha) {
    if (falha.code !== 'ENOENT') throw falha;
    const chave = crypto.randomBytes(32);
    try {
      fs.writeFileSync(ficheiroChave, chave, { flag: 'wx', mode: 0o600 });
      return chave;
    } catch (erro) {
      if (erro.code !== 'EEXIST') throw erro;
      const existente = fs.readFileSync(ficheiroChave);
      if (existente.length !== 32) throw new Error('A chave local de cifragem está inválida.');
      return existente;
    }
  }
}

const CHAVE_CIFRA = chaveDeCifra();

function cifrarDados(valor) {
  const iv = crypto.randomBytes(12);
  const cifra = crypto.createCipheriv('aes-256-gcm', CHAVE_CIFRA, iv);
  const cifrado = Buffer.concat([cifra.update(valor, 'utf8'), cifra.final()]);
  return `v1:${iv.toString('base64url')}:${cifra.getAuthTag().toString('base64url')}:${cifrado.toString('base64url')}`;
}

function decifrarDados(valor) {
  const [versao, ivBase64, tagBase64, cifradoBase64] = String(valor).split(':');
  if (versao !== 'v1' || !ivBase64 || !tagBase64 || !cifradoBase64) throw new Error('Os dados cifrados da ligação estão inválidos.');
  const decifra = crypto.createDecipheriv('aes-256-gcm', CHAVE_CIFRA, Buffer.from(ivBase64, 'base64url'));
  decifra.setAuthTag(Buffer.from(tagBase64, 'base64url'));
  return Buffer.concat([decifra.update(Buffer.from(cifradoBase64, 'base64url')), decifra.final()]).toString('utf8');
}

function lerLigacoes() {
  let cifradas;
  try {
    cifradas = JSON.parse(fs.readFileSync(ficheiroLigacoes, 'utf8'));
  } catch (falha) {
    if (falha.code === 'ENOENT') return {};
    throw falha;
  }

  return Object.fromEntries(
    Object.entries(cifradas).map(([dono, ligacoes]) => [
      dono,
      Object.fromEntries(
        Object.entries(ligacoes).map(([rede, dados]) => [rede, JSON.parse(decifrarDados(dados))]),
      ),
    ]),
  );
}

const ligacoesDe = (dono) => lerLigacoes()[dono] || {};

function mudarLigacao(dono, rede, mudancas) {
  const todas = lerLigacoes();
  const dela = (todas[dono] ??= {});
  if (mudancas === null) delete dela[rede];
  else dela[rede] = { ...dela[rede], ...mudancas };
  if (Object.keys(dela).length === 0) delete todas[dono];

  const cifradas = Object.fromEntries(
    Object.entries(todas).map(([id, ligacoes]) => [
      id,
      Object.fromEntries(Object.entries(ligacoes).map(([nomeRede, dados]) => [nomeRede, cifrarDados(JSON.stringify(dados))])),
    ]),
  );
  fs.mkdirSync(pastaDados, { recursive: true });
  fs.writeFileSync(ficheiroLigacoes + '.tmp', JSON.stringify(cifradas, null, 2), { mode: 0o600 });
  fs.renameSync(ficheiroLigacoes + '.tmp', ficheiroLigacoes);
}

const depoisDe = (segundos) => new Date(Date.now() + Number(segundos) * 1000).toISOString();

const SCOPES_YOUTUBE = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly';

const loginsPendentes = new Map();

const enderecoDeRetorno = (rede) => `${BASE_PUBLICA}/api/connections/${rede.toLowerCase()}/callback`;

function exigirConfigurada(rede) {
  if (!configurada(rede)) {
    const [id, segredo] = rede === 'Instagram' ? ['INSTAGRAM_APP_ID', 'INSTAGRAM_APP_SECRET'] : ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET'];
    throw new ErroDaRede(`O ${rede} não está configurado: faltam ${id} e ${segredo} no ficheiro .env.`);
  }
}

export function comecarLigacao(rede, dono) {
  exigirConfigurada(rede);
  if (!BASE_PUBLICA) throw new ErroDaRede('Falta o PUBLIC_BASE_URL no ficheiro .env (o endereço público em HTTPS do servidor).');

  const state = crypto.randomUUID();
  for (const [antigo, pendente] of loginsPendentes) if (Date.now() - pendente.criadoEm > 15 * MINUTO) loginsPendentes.delete(antigo);
  loginsPendentes.set(state, { rede, dono, criadoEm: Date.now() });

  const url = new URL(rede === 'Instagram' ? 'https://www.instagram.com/oauth/authorize' : 'https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', CHAVES[rede].id);
  url.searchParams.set('redirect_uri', enderecoDeRetorno(rede));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', rede === 'Instagram' ? 'instagram_business_basic,instagram_business_content_publish' : SCOPES_YOUTUBE);
  if (rede === 'YouTube') {
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('prompt', 'consent');
  }
  url.searchParams.set('state', state);
  return url.toString();
}

export async function terminarLigacao(rede, { code, state }) {
  const pendente = loginsPendentes.get(state);
  loginsPendentes.delete(state); // cada "state" só serve uma vez
  if (!pendente || pendente.rede !== rede || Date.now() - pendente.criadoEm > 15 * MINUTO) {
    throw new ErroDaRede('O pedido de ligação expirou ou não foi feito por esta app. Carrega em "Ligar" outra vez.');
  }
  const ligacao = rede === 'Instagram' ? await ligarInstagram(code) : await ligarYoutube(code);
  mudarLigacao(pendente.dono, rede, { ...ligacao, precisaReligar: false });
}

async function ligarInstagram(codigo) {
  const curto = await pedir('https://api.instagram.com/oauth/access_token', {
    metodo: 'POST',
    formulario: {
      client_id: CHAVES.Instagram.id,
      client_secret: CHAVES.Instagram.segredo,
      grant_type: 'authorization_code',
      redirect_uri: enderecoDeRetorno('Instagram'),
      code: codigo,
    },
  });
  if (!curto.ok) throw erroDeLoginInstagram(curto);
  const concedido = abrir(curto.dados);
  if (!concedido?.access_token) throw new ErroDaRede('Resposta inesperada do Instagram ao ligar a conta.');
  const permissoes = String(concedido.permissions || '').split(/[,\s]+/).filter(Boolean);
  if (permissoes.length > 0 && !permissoes.includes('instagram_business_content_publish')) {
    throw new ErroDaRede('Falta a permissão para publicar. Volta a ligar a conta e aceita todas as permissões pedidas.');
  }

  const longo = await pedir('https://graph.instagram.com/access_token', {
    consulta: { grant_type: 'ig_exchange_token', client_secret: CHAVES.Instagram.segredo, access_token: concedido.access_token },
  });
  if (!longo.ok || !longo.dados?.access_token) throw erroDoInstagram(longo);
  const token = longo.dados.access_token;

  const eu = await pedir(`${GRAPH}/me`, { consulta: { fields: 'user_id,username', access_token: token } });
  if (!eu.ok) throw erroDoInstagram(eu);
  const conta = abrir(eu.dados);
  const idConta = conta?.user_id ?? conta?.id;
  if (!idConta || !conta?.username) {
    throw new ErroDaRede('O Instagram não devolveu os dados da conta. Confirma que é uma conta profissional (Business ou Creator).');
  }
  return { idConta: String(idConta), nome: `@${conta.username}`, token, expira: depoisDe(longo.dados.expires_in), renovadoEm: agora() };
}

async function ligarYoutube(codigo) {
  const resposta = await pedir(`${GOOGLE_OAUTH}/token`, {
    metodo: 'POST',
    formulario: {
      client_id: CHAVES.YouTube.id,
      client_secret: CHAVES.YouTube.segredo,
      code: codigo,
      grant_type: 'authorization_code',
      redirect_uri: enderecoDeRetorno('YouTube'),
    },
  });
  const dados = resposta.dados;
  if (!resposta.ok || !dados?.access_token) throw erroDeLoginYoutube(resposta, false);
  if (!String(dados.scope || '').split(/\s+/).includes('https://www.googleapis.com/auth/youtube.upload')) {
    throw new ErroDaRede('Falta a permissão para publicar vídeos. Volta a ligar a conta e aceita todas as permissões pedidas.');
  }
  if (!dados.refresh_token) {
    throw new ErroDaRede('A Google não enviou a chave de renovação. Remove esta app em myaccount.google.com/permissions e liga a conta outra vez.');
  }

  const canais = await pedir(`${YOUTUBE}/channels`, { consulta: { part: 'snippet', mine: 'true' }, cabecalhos: { Authorization: `Bearer ${dados.access_token}` } });
  if (!canais.ok) throw erroDoYoutube(canais);
  const canal = canais.dados?.items?.[0];
  if (!canal) throw new ErroDaRede('Esta conta Google não tem um canal do YouTube. Cria o canal no YouTube e liga a conta outra vez.');

  return {
    idConta: String(canal.id),
    nome: canal.snippet?.title || 'Canal do YouTube',
    token: dados.access_token,
    expira: depoisDe(dados.expires_in),
    tokenRenovacao: dados.refresh_token,
    renovadoEm: agora(),
  };
}

export async function desligar(dono, rede) {
  const ligacao = ligacoesDe(dono)[rede];
  if (rede === 'YouTube' && ligacao) {
    await pedir(`${GOOGLE_OAUTH}/revoke`, { metodo: 'POST', formulario: { token: ligacao.tokenRenovacao || ligacao.token } }).catch(() => {});
  }
  mudarLigacao(dono, rede, null);
}

const caducou = (data) => Number.isFinite(Date.parse(data)) && Date.parse(data) < Date.now();

function precisaRenovar(rede, ligacao) {
  const faltam = Date.parse(ligacao.expira) - Date.now();
  if (rede === 'Instagram') {
    const idade = Date.now() - Date.parse(ligacao.renovadoEm);
    return faltam < 10 * DIA && !(idade < DIA + MINUTO);
  }
  return faltam < 5 * MINUTO;
}

const renovacoesEmCurso = {};

function renovar(dono, rede) {
  const chave = `${dono}:${rede}`;
  renovacoesEmCurso[chave] ??= fazerRenovacao(dono, rede).finally(() => delete renovacoesEmCurso[chave]);
  return renovacoesEmCurso[chave];
}

async function fazerRenovacao(dono, rede) {
  const antiga = ligacoesDe(dono)[rede];
  let mudancas;

  if (rede === 'Instagram') {
    const resposta = await pedir('https://graph.instagram.com/refresh_access_token', {
      consulta: { grant_type: 'ig_refresh_token', access_token: antiga.token },
    });
    if (!resposta.ok || !resposta.dados?.access_token) throw erroDoInstagram(resposta);
    mudancas = { token: resposta.dados.access_token, expira: depoisDe(resposta.dados.expires_in), renovadoEm: agora() };
  } else {
    if (!antiga.tokenRenovacao) throw new ErroDaRede(`No YouTube, ${LIGACAO_INVALIDA}`, { autenticacao: true });
    const resposta = await pedir(`${GOOGLE_OAUTH}/token`, {
      metodo: 'POST',
      formulario: { client_id: CHAVES.YouTube.id, client_secret: CHAVES.YouTube.segredo, grant_type: 'refresh_token', refresh_token: antiga.tokenRenovacao },
    });
    if (!resposta.ok || !resposta.dados?.access_token) throw erroDeLoginYoutube(resposta, true);
    mudancas = { token: resposta.dados.access_token, expira: depoisDe(resposta.dados.expires_in), renovadoEm: agora() };
  }

  if (ligacoesDe(dono)[rede]?.idConta === antiga.idConta) mudarLigacao(dono, rede, mudancas);
  return { ...antiga, ...mudancas };
}

async function ligacaoAtual(dono, rede) {
  const ligacao = ligacoesDe(dono)[rede];
  if (!ligacao) throw new ErroDaRede(`O ${rede} ainda não está ligado. Carrega em "Ligar ${rede}" na barra do lado.`, { autenticacao: true });
  if (ligacao.precisaReligar) throw new ErroDaRede(`No ${rede}, ${LIGACAO_INVALIDA}`, { autenticacao: true });
  if (!precisaRenovar(rede, ligacao)) return ligacao;
  try {
    return await renovar(dono, rede);
  } catch (erro) {
    if (Date.parse(ligacao.expira) > Date.now() + MINUTO) return ligacao;
    throw erro;
  }
}

export async function manterLigacoes() {
  for (const [dono, dela] of Object.entries(lerLigacoes())) {
    for (const [rede, ligacao] of Object.entries(dela)) {
      if (!ligacao.precisaReligar && precisaRenovar(rede, ligacao)) {
        await renovar(dono, rede).catch((erro) => console.error(`Não consegui renovar a ligação ao ${rede} de uma conta: ${erro.message}`));
      }
    }
  }
}

export function estadoDasLigacoes(dono) {
  const guardadas = ligacoesDe(dono);
  const contas = {};
  for (const rede of REDES) {
    const ligacao = guardadas[rede];
    const expirou = rede === 'Instagram' && caducou(ligacao?.expira);
    contas[rede] = {
      configurada: configurada(rede),
      ligada: Boolean(ligacao),
      nome: ligacao?.nome || null,
      precisaReligar: Boolean(ligacao) && (ligacao.precisaReligar === true || expirou),
    };
  }
  return contas;
}

export function avisosDeConfiguracao() {
  const avisos = [];
  if (!BASE_PUBLICA) avisos.push('Falta o PUBLIC_BASE_URL no .env: sem um endereço público em HTTPS não dá para ligar contas nem publicar.');
  else if (!BASE_PUBLICA.startsWith('https://')) avisos.push('O PUBLIC_BASE_URL devia começar por https:// (o Instagram e a Google só aceitam HTTPS).');
  for (const rede of REDES) {
    if ((CHAVES[rede].id || CHAVES[rede].segredo) && !configurada(rede)) avisos.push(`As chaves do ${rede} estão incompletas no .env (são precisas as duas).`);
  }
  if (env('YOUTUBE_VISIBILIDADE') && !VISIBILIDADES.includes(env('YOUTUBE_VISIBILIDADE'))) {
    avisos.push(`YOUTUBE_VISIBILIDADE inválida. Usa uma destas: ${VISIBILIDADES.join(', ')}. Por agora, usa private.`);
  }
  return avisos;
}

const MAX_IMAGEM = 8 * 1024 * 1024;

export const eJpeg = (bytes) => bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

function tamanhoDoJpeg(bytes) {
  let posicao = 2;
  while (posicao + 9 < bytes.length) {
    if (bytes[posicao] !== 0xff) {
      posicao += 1;
      continue;
    }
    const marcador = bytes[posicao + 1];
    if (marcador === 0xff) {
      posicao += 1;
    } else if (marcador === 0xd8 || marcador === 0x01 || (marcador >= 0xd0 && marcador <= 0xd7)) {
      posicao += 2;
    } else if (marcador >= 0xc0 && marcador <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marcador)) {
      return { altura: bytes.readUInt16BE(posicao + 5), largura: bytes.readUInt16BE(posicao + 7) };
    } else {
      posicao += 2 + bytes.readUInt16BE(posicao + 2);
    }
  }
  return null;
}

const contar = (texto, regra) => (texto.match(regra) || []).length;

const EXTENSOES_VIDEO = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm' };
const MAX_VIDEO = 100 * 1024 * 1024;
const MAX_TITULO = 100;
const MAX_DESCRICAO = 5000;
const pastaUploads = path.join(process.cwd(), 'server', 'uploads');

function verificarVideo(publicacao) {
  const titulo = String(publicacao.titulo || '').trim();
  if (!titulo) return 'O YouTube precisa de um título.';
  if (titulo.length > MAX_TITULO) return `O título do YouTube pode ter no máximo ${MAX_TITULO} caracteres.`;
  if (/[<>]/.test(titulo)) return 'O YouTube não aceita os símbolos < e > no título.';
  if (publicacao.legenda.length > MAX_DESCRICAO) return `A descrição do YouTube pode ter no máximo ${MAX_DESCRICAO} caracteres.`;
  if (!publicacao.imagem) return 'O YouTube só publica vídeos: junta um vídeo.';
  if (!EXTENSOES_VIDEO[path.extname(publicacao.imagem).toLowerCase()]) return 'O YouTube só aceita vídeos MP4, MOV ou WebM.';
  let tamanho;
  try {
    tamanho = fs.statSync(path.join(pastaUploads, path.basename(publicacao.imagem))).size;
  } catch {
    return 'Não encontro o vídeo no servidor. Junta-o outra vez.';
  }
  if (tamanho > MAX_VIDEO) return 'O vídeo é demasiado grande (o máximo aqui são 100 MB).';
  return null;
}

export function verificarAntes(publicacao) {
  const rede = publicacao.rede;
  if (!configurada(rede)) return `O ${rede} não está configurado: faltam as chaves dele no ficheiro .env.`;
  if (!ligacoesDe(publicacao.usuarioId)[rede]) return `O ${rede} ainda não está ligado. Carrega em "Ligar ${rede}" na barra do lado.`;
  if (estadoDasLigacoes(publicacao.usuarioId)[rede].precisaReligar) return `A ligação ao ${rede} deixou de ser válida. Carrega em "Religar ${rede}" na barra do lado.`;
  if (rede === 'YouTube') return verificarVideo(publicacao);

  if (!BASE_PUBLICA) return 'Falta o PUBLIC_BASE_URL no ficheiro .env (o endereço público em HTTPS). Sem ele o Instagram não consegue ir buscar a imagem.';
  if (!publicacao.imagem) return 'O Instagram não publica só texto: junta uma imagem.';

  let bytes;
  try {
    bytes = fs.readFileSync(path.join(pastaUploads, path.basename(publicacao.imagem)));
  } catch {
    return 'Não encontro a imagem no servidor. Junta-a outra vez.';
  }
  if (!eJpeg(bytes)) return 'O Instagram só aceita imagens JPEG.';
  if (bytes.length > MAX_IMAGEM) return 'A imagem é demasiado grande: o Instagram aceita no máximo 8 MB.';

  const tamanho = tamanhoDoJpeg(bytes);
  if (tamanho && tamanho.largura > 0 && tamanho.altura > 0) {
    const proporcao = tamanho.largura / tamanho.altura;
    if (proporcao < 0.795 || proporcao > 1.915) return `A imagem tem ${tamanho.largura}×${tamanho.altura} px; o Instagram só aceita proporções entre 4:5 e 1,91:1.`;
    if (tamanho.largura < 320) return `A imagem é demasiado pequena (${tamanho.largura} px de largura; o mínimo é 320 px).`;
  }
  if (contar(publicacao.legenda, /(?<![\p{L}\p{N}_&])#[\p{L}\p{N}_]+/gu) > 30) return 'O Instagram aceita no máximo 30 hashtags por publicação.';
  if (contar(publicacao.legenda, /(?<![\p{L}\p{N}_.@])@[A-Za-z0-9._]+/gu) > 20) return 'O Instagram aceita no máximo 20 menções (@) por publicação.';
  return null;
}

export async function publicar(publicacao) {
  const rede = publicacao.rede;
  try {
    return rede === 'Instagram' ? await publicarNoInstagram(publicacao) : await publicarNoYoutube(publicacao);
  } catch (erro) {
    if (erro.autenticacao && ligacoesDe(publicacao.usuarioId)[rede]) mudarLigacao(publicacao.usuarioId, rede, { precisaReligar: true });
    throw erro;
  }
}

async function publicarNoInstagram(publicacao) {
  const ligacao = await ligacaoAtual(publicacao.usuarioId, 'Instagram');

  async function chamar(metodo, caminho, parametros) {
    const resposta =
      metodo === 'GET'
        ? await pedir(GRAPH + caminho, { consulta: { ...parametros, access_token: ligacao.token } })
        : await pedir(GRAPH + caminho, { metodo, json: { ...parametros, access_token: ligacao.token } });
    if (!resposta.ok) throw erroDoInstagram(resposta);
    return resposta.dados || {};
  }

  const contentor = await chamar('POST', `/${ligacao.idConta}/media`, { image_url: BASE_PUBLICA + publicacao.imagem, caption: publicacao.legenda });
  if (!contentor.id) throw new ErroDaRede('Resposta inesperada do Instagram ao preparar a publicação.', { temporario: true });

  let estado = 'IN_PROGRESS';
  for (const espera of [1500, 3000, 5000, 8000, 12000, 15000, 0]) {
    estado = (await chamar('GET', `/${contentor.id}`, { fields: 'status_code' })).status_code || 'IN_PROGRESS';
    if (estado !== 'IN_PROGRESS') break;
    await esperar(espera);
  }
  if (estado === 'ERROR') throw new ErroDaRede('O Instagram não conseguiu processar a imagem (formato, tamanho ou proporção não suportados).');
  if (estado === 'EXPIRED') throw new ErroDaRede('A imagem expirou no Instagram antes de ser publicada.', { temporario: true });
  if (estado !== 'FINISHED') throw new ErroDaRede('O Instagram está a demorar a processar a imagem.', { temporario: true });

  let publicada;
  try {
    publicada = await chamar('POST', `/${ligacao.idConta}/media_publish`, { creation_id: contentor.id });
  } catch (erro) {
    if (erro.incerto) throw new ErroDaRede('Não recebi resposta do Instagram ao publicar. A publicação pode ter saído: confirma no Instagram antes de agendares outra vez.');
    throw erro;
  }

  let link = null;
  try {
    link = (await chamar('GET', `/${publicada.id}`, { fields: 'permalink' })).permalink || null;
  } catch {
  }
  return { link };
}

async function publicarNoYoutube(publicacao) {
  const ligacao = await ligacaoAtual(publicacao.usuarioId, 'YouTube');
  const cabecalhos = { Authorization: `Bearer ${ligacao.token}` };

  const ficheiro = path.join(pastaUploads, path.basename(publicacao.imagem));
  let bytes;
  try {
    bytes = fs.readFileSync(ficheiro);
  } catch {
    throw new ErroDaRede('Não encontro o vídeo no servidor. Junta-o outra vez.');
  }
  const tipo = EXTENSOES_VIDEO[path.extname(ficheiro).toLowerCase()] || 'video/mp4';

  let inicio;
  try {
    inicio = await pedir(YOUTUBE_UPLOAD, {
      metodo: 'POST',
      consulta: { uploadType: 'resumable', part: 'snippet,status' },
      cabecalhos: { ...cabecalhos, 'X-Upload-Content-Length': String(bytes.length), 'X-Upload-Content-Type': tipo },
      json: {
        snippet: { title: publicacao.titulo.trim(), description: publicacao.legenda, categoryId: '22' },
        status: { privacyStatus: VISIBILIDADE_YOUTUBE, selfDeclaredMadeForKids: false },
      },
    });
  } catch (erro) {
    erro.incerto = false;
    throw erro;
  }
  if (!inicio.ok) {
    const erro = erroDoYoutube(inicio);
    erro.incerto = false;
    throw erro;
  }
  const endereco = inicio.cabecalhos.get('location');
  if (!endereco) throw new ErroDaRede('Resposta inesperada do YouTube ao preparar o envio.', { temporario: true });

  try {
    const envio = await pedir(endereco, { metodo: 'PUT', cabecalhos: { ...cabecalhos, 'Content-Type': tipo }, corpo: bytes, limite: 30 * MINUTO });
    if (!envio.ok) throw erroDoYoutube(envio);
    if (!envio.dados?.id) throw new ErroDaRede('O YouTube não confirmou o vídeo. Confirma no YouTube se saiu antes de agendares outra vez.');
    return { link: `https://www.youtube.com/watch?v=${envio.dados.id}` };
  } catch (erro) {
    // se a ligação caiu a meio do envio, não se sabe se o vídeo ficou lá
    if (erro.incerto) throw new ErroDaRede('Perdi a ligação ao YouTube durante o envio do vídeo. Pode ter ficado lá: confirma no YouTube antes de agendares outra vez.');
    throw erro;
  }
}
