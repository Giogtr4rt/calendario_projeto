import fs from 'node:fs';
import path from 'node:path';

if (fs.existsSync('.env')) process.loadEnvFile('.env');

const API = 'https://api.swonkie.dev/v2';
const API_ID = process.env.SWONKIE_API_ID;
const API_KEY = process.env.SWONKIE_API_KEY;

export const modoDemonstracao = !API_ID || !API_KEY;

const TIPOS_DE_IMAGEM: Record<string, string> = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

async function fazerPedido(endereco, opcoes) {
  try {
    return await fetch(endereco, opcoes);
  } catch {
    throw new Error('Não consegui falar com a Swonkie. Tens internet?');
  }
}

async function pedir(metodo: string, caminho: string, corpo?: any): Promise<any> {
  const cabecalhos: Record<string, any> = { 'X-API-ID': API_ID, 'X-API-KEY': API_KEY };
  if (corpo) cabecalhos['Content-Type'] = 'application/json';

  const resposta = await fazerPedido(API + caminho, {
    method: metodo,
    headers: cabecalhos,
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  if (!resposta.ok) {
    const dica = resposta.status === 401 || resposta.status === 403 ? ' Confirma o SWONKIE_API_ID e a SWONKIE_API_KEY.' : '';
    const erro: any = new Error(`A Swonkie respondeu com o erro ${resposta.status}.${dica}`);
    erro.status = resposta.status;
    throw erro;
  }
  return resposta.json().catch(() => ({}));
}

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

async function enviarImagem(endereco) {
  const ficheiro = path.join(process.cwd(), 'server', 'uploads', path.basename(endereco));

  const media = await pedir('POST', '/media', { name: path.basename(ficheiro), destinationType: 'POST_MEDIA' });

  const envio = await fazerPedido(media.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': TIPOS_DE_IMAGEM[path.extname(ficheiro)] },
    body: fs.readFileSync(ficheiro),
  });
  if (!envio.ok) throw new Error(`Não consegui enviar a imagem para a Swonkie (erro ${envio.status}).`);

  await pedir('PATCH', `/media/${media.id}`);

  for (let tentativa = 0; tentativa < 20; tentativa++) {
    const estado = (await pedir('GET', `/media/${media.id}`)).status;
    if (estado === 'SUCCESS') return media.id;
    if (estado === 'ERROR' || estado === 'ARCHIVED') throw new Error('A Swonkie não aceitou esta imagem.');
    await new Promise((continuar) => setTimeout(continuar, 1500));
  }
  throw new Error('A Swonkie está a demorar a processar a imagem. Tenta outra vez daqui a pouco.');
}

function exigirImagem(publicacao) {
  if (!publicacao.imagem) throw new Error('Com a Swonkie ligada, junta uma imagem à publicação.');
}

async function validarEAgendar(idPost) {
  let valida = false;
  try {
    valida = (await pedir('GET', `/posts/${idPost}/validate`)).valid === true;
  } catch (erro) {
    if (erro.status !== 400) throw erro;
  }
  if (!valida) throw new Error('A Swonkie diz que esta publicação não pode ser agendada. Confirma a imagem (formato e tamanho) e a legenda.');

  await pedir('PATCH', `/posts/${idPost}/stage/schedule`);
}

export async function agendar(publicacao) {
  if (modoDemonstracao) return null;
  exigirImagem(publicacao);

  const idImagem = await enviarImagem(publicacao.imagem);
  // Com uma data (publishAt), a Swonkie cria a publicação como rascunho (DRAFT)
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
    await pedir('DELETE', `/posts/${post.id}`).catch(() => {});
    throw erro;
  }
  return post.id;
}

export async function atualizar(antiga, nova) {
  if (modoDemonstracao) return null;
  exigirImagem(nova);
  if (!antiga.swonkieId) return agendar(nova);

  const id = antiga.swonkieId;
  const post = await pedir('GET', `/posts/${id}`);
  if (post.stage === 'SCHEDULED') await pedir('PATCH', `/posts/${id}/stage/unschedule`);

  // O PUT só muda o que enviamos
  const mudancas: any = {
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
    if (erro.status !== 404) throw erro;
  }
}
