// A LIGAÇÃO À SWONKIE
// Tudo o que fala com a API da Swonkie fica neste ficheiro. O resto do servidor só chama as 3 funções do fim:
//   agendar(publicacao)       cria a publicação na Swonkie e agenda-a. Devolve o id que a Swonkie lhe deu.
//   atualizar(antiga, nova)   muda uma publicação que já estava agendada.
//   eliminar(publicacao)      apaga-a na Swonkie.
//
// DOIS MODOS:
//   Demonstração  é o que acontece quando não há chaves. As 3 funções não fazem nada e nada sai do teu computador.
//   Swonkie       com SWONKIE_API_ID e SWONKIE_API_KEY, as publicações vão para a Swonkie, que é quem as publica
//                 no Instagram e no TikTok.
//
// ATENÇÃO: o modo Swonkie ainda NÃO FOI TESTADO com a Swonkie a sério (não havia chaves). Foi escrito a partir da
// documentação oficial (https://docs.swonkie.dev). Se algo falhar, o erro aparece no site.

import fs from 'node:fs';
import path from 'node:path';

// As chaves podem estar num ficheiro chamado .env (uma por linha, por exemplo SWONKIE_API_ID=abc123).
if (fs.existsSync('.env')) process.loadEnvFile('.env');

const API = 'https://api.swonkie.dev/v2';
const API_ID = process.env.SWONKIE_API_ID;
const API_KEY = process.env.SWONKIE_API_KEY;

export const modoDemonstracao = !API_ID || !API_KEY;

const TIPOS_DE_IMAGEM = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

// ---------- Pedidos à API ----------

// Faz um pedido. Se não houver internet, dá uma mensagem em português (em vez de "fetch failed").
async function fazerPedido(endereco, opcoes) {
  try {
    return await fetch(endereco, opcoes);
  } catch {
    throw new Error('Não consegui falar com a Swonkie. Tens internet?');
  }
}

// Um pedido à API da Swonkie: leva sempre o ID e a chave nos cabeçalhos. Devolve a resposta em JSON.
async function pedir(metodo, caminho, corpo) {
  const cabecalhos = { 'X-API-ID': API_ID, 'X-API-KEY': API_KEY };
  if (corpo) cabecalhos['Content-Type'] = 'application/json';

  const resposta = await fazerPedido(API + caminho, {
    method: metodo,
    headers: cabecalhos,
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  if (!resposta.ok) {
    const dica = resposta.status === 401 || resposta.status === 403 ? ' Confirma o SWONKIE_API_ID e a SWONKIE_API_KEY.' : '';
    const erro = new Error(`A Swonkie respondeu com o erro ${resposta.status}.${dica}`);
    erro.status = resposta.status;
    throw erro;
  }
  return resposta.json().catch(() => ({}));
}

// ---------- Passos que se repetem ----------

// Descobre o perfil (a conta de Instagram ou de TikTok) onde a Swonkie deve publicar.
// Podes escolher tu no .env: SWONKIE_PERFIL_INSTAGRAM e SWONKIE_PERFIL_TIKTOK. Se não escolheres, usa o primeiro
// perfil dessa rede que esteja ligado.
async function perfilDa(rede) {
  const escolhido = process.env[`SWONKIE_PERFIL_${rede.toUpperCase()}`];
  if (escolhido) return escolhido;

  const { items } = await pedir('GET', '/profiles');
  const perfil = items.find((p) => p.net.name.toLowerCase() === rede.toLowerCase() && p.statusLevel === 'OK');
  if (!perfil) {
    throw new Error(`Não encontrei um perfil de ${rede} ligado à tua conta Swonkie. Podes escolher um com SWONKIE_PERFIL_${rede.toUpperCase()}.`);
  }
  return perfil.id;
}

// Envia uma imagem (da pasta uploads) para a Swonkie, em 4 passos. Devolve o id da imagem na Swonkie.
async function enviarImagem(endereco) {
  const ficheiro = path.join(import.meta.dirname, 'uploads', path.basename(endereco));

  // 1. Pede à Swonkie um sítio onde pôr a imagem
  const media = await pedir('POST', '/media', { name: path.basename(ficheiro), destinationType: 'POST_MEDIA' });

  // 2. Envia a imagem para esse endereço temporário (este pedido não leva as chaves)
  const envio = await fazerPedido(media.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': TIPOS_DE_IMAGEM[path.extname(ficheiro)] },
    body: fs.readFileSync(ficheiro),
  });
  if (!envio.ok) throw new Error(`Não consegui enviar a imagem para a Swonkie (erro ${envio.status}).`);

  // 3. Confirma que a imagem foi enviada (sem isto, a Swonkie não publica a imagem)
  await pedir('PATCH', `/media/${media.id}`);

  // 4. Espera que a Swonkie acabe de processar a imagem (normalmente é rápido)
  for (let tentativa = 0; tentativa < 20; tentativa++) {
    const estado = (await pedir('GET', `/media/${media.id}`)).status;
    if (estado === 'SUCCESS') return media.id;
    if (estado === 'ERROR' || estado === 'ARCHIVED') throw new Error('A Swonkie não aceitou esta imagem.');
    await new Promise((continuar) => setTimeout(continuar, 1500));
  }
  throw new Error('A Swonkie está a demorar a processar a imagem. Tenta outra vez daqui a pouco.');
}

// As publicações são enviadas como "MEDIA" (publicação com imagem), por isso a imagem é obrigatória.
function exigirImagem(publicacao) {
  if (!publicacao.imagem) throw new Error('Com a Swonkie ligada, junta uma imagem à publicação.');
}

// A Swonkie confere se a publicação pode sair (legenda, imagem, regras de cada rede). Se sim, agenda-a.
async function validarEAgendar(idPost) {
  let valida = false;
  try {
    valida = (await pedir('GET', `/posts/${idPost}/validate`)).valid === true;
  } catch (erro) {
    if (erro.status !== 400) throw erro; // 400 = a Swonkie diz que não passa na validação
  }
  if (!valida) throw new Error('A Swonkie diz que esta publicação não pode ser agendada. Confirma a imagem (formato e tamanho) e a legenda.');

  await pedir('PATCH', `/posts/${idPost}/stage/schedule`);
}

// ---------- As 3 funções que o servidor usa ----------

export async function agendar(publicacao) {
  if (modoDemonstracao) return null;
  exigirImagem(publicacao);

  const idImagem = await enviarImagem(publicacao.imagem);
  // Com uma data (publishAt), a Swonkie cria a publicação como rascunho (DRAFT); o "agendar" é o passo a seguir.
  const post = await pedir('POST', '/posts', {
    type: 'MEDIA',
    profileIds: [await perfilDa(publicacao.rede)],
    publishAt: publicacao.dataHora,
    captions: [{ plainText: publicacao.legenda }],
    medias: [{ mediaFiles: [{ mediaLibId: idImagem }] }],
  });

  try {
    await validarEAgendar(post.id);
  } catch (erro) {
    await pedir('DELETE', `/posts/${post.id}`).catch(() => {}); // para não ficar um rascunho esquecido na Swonkie
    throw erro;
  }
  return post.id;
}

export async function atualizar(antiga, nova) {
  if (modoDemonstracao) return null;
  exigirImagem(nova);
  if (!antiga.swonkieId) return agendar(nova); // ainda não existia na Swonkie (por exemplo, uma publicação de demonstração)

  const id = antiga.swonkieId;
  // Uma publicação agendada tem de voltar a rascunho antes de a podermos mudar (stage/unschedule).
  const post = await pedir('GET', `/posts/${id}`);
  if (post.stage === 'SCHEDULED') await pedir('PATCH', `/posts/${id}/stage/unschedule`);

  // O PUT só muda o que enviamos. As listas (captions, medias, profileIds) são substituídas por inteiro.
  // Por isso só enviamos o perfil e a imagem se mudaram.
  const mudancas = {
    publishAt: nova.dataHora,
    captions: [{ plainText: nova.legenda }],
  };
  if (nova.rede !== antiga.rede) mudancas.profileIds = [await perfilDa(nova.rede)];
  if (nova.imagem !== antiga.imagem) {
    mudancas.medias = [{ mediaFiles: [{ mediaLibId: await enviarImagem(nova.imagem) }] }];
  }
  await pedir('PUT', `/posts/${id}`, mudancas);

  await validarEAgendar(id);
  return id;
}

export async function eliminar(publicacao) {
  if (modoDemonstracao || !publicacao.swonkieId) return;
  try {
    await pedir('DELETE', `/posts/${publicacao.swonkieId}`);
  } catch (erro) {
    if (erro.status !== 404) throw erro; // 404 = já não existe na Swonkie, por isso pode apagar-se aqui
  }
}
