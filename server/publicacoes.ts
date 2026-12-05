import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as swonkie from './swonkie.ts';
import * as redes from './redes.ts';
import { erro, pastaDados, pastaImagens } from './comum.ts';

export const modo = redes.modoDireto ? 'direto' : swonkie.modoDemonstracao ? 'demonstracao' : 'swonkie';

const ficheiroPublicacoes = path.join(pastaDados, 'publicacoes.json');

fs.mkdirSync(pastaDados, { recursive: true });
fs.mkdirSync(pastaImagens, { recursive: true });

const REDES = ['Instagram', 'YouTube'];
const MAX_LEGENDA: Record<string, number> = { Instagram: 2200, YouTube: 5000 };
const MAX_TITULO = 100;
const MAX_IMAGEM = 8 * 1024 * 1024;
export const TIPOS_IMAGEM: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
export const TIPOS_VIDEO: Record<string, string> = { 'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm' };

function lerPublicacoes(): any[] {
  if (!fs.existsSync(ficheiroPublicacoes)) return [];
  return JSON.parse(fs.readFileSync(ficheiroPublicacoes, 'utf8'));
}

function guardarPublicacoes(publicacoes: any[]) {
  const temporario = ficheiroPublicacoes + '.tmp';
  fs.writeFileSync(temporario, JSON.stringify(publicacoes, null, 2));
  fs.renameSync(temporario, ficheiroPublicacoes);
}

function mudarPublicacao(id: string, mudancas: any) {
  let mudada: any = null;
  guardarPublicacoes(lerPublicacoes().map((p: any) => (p.id === id ? (mudada = { ...p, ...mudancas }) : p)));
  return mudada;
}

function comEstadoAtual(publicacao: any) {
  if (modo === 'direto') return publicacao;
  const jaPassou = new Date(publicacao.dataHora) <= new Date();
  return jaPassou ? { ...publicacao, estado: 'publicada' } : publicacao;
}

const minhas = (req: any) => (p: any) => p.usuarioId === req.utilizador.id;
const paraOSite = ({ usuarioId, ...resto }: any) => resto;

function validar(dados: any): string | null {
  if (!dados || !REDES.includes(dados.rede)) return 'Escolhe a rede: Instagram ou YouTube.';
  if (typeof dados.legenda !== 'string' || dados.legenda.trim() === '') return 'Escreve uma legenda.';
  if (dados.legenda.length > MAX_LEGENDA[dados.rede]) return `A legenda pode ter no máximo ${MAX_LEGENDA[dados.rede]} caracteres.`;
  if (dados.rede === 'YouTube') {
    if (typeof dados.titulo !== 'string' || dados.titulo.trim() === '') return 'Escreve um título para o vídeo.';
    if (dados.titulo.trim().length > MAX_TITULO) return `O título pode ter no máximo ${MAX_TITULO} caracteres.`;
    if (modo === 'swonkie') return 'No modo Swonkie só dá para agendar no Instagram.';
  }
  if (Number.isNaN(Date.parse(dados.dataHora))) return 'Escolhe uma data e uma hora válidas.';
  if (new Date(dados.dataHora) <= new Date()) return 'A data e a hora têm de estar no futuro.';
  if (dados.imagem && !/^\/uploads\/[\w-]+\.(jpg|png|webp|mp4|mov|webm)$/.test(dados.imagem)) return 'Imagem inválida.';
  return null;
}

const ATRASO_MAXIMO = 60 * 60 * 1000;
const MAX_TENTATIVAS = 3;

async function publicarPublicacao(id: string) {
  const p = lerPublicacoes().find((x) => x.id === id);
  if (!p || p.estado !== 'agendada' || new Date(p.dataHora) > new Date()) return;

  if (Date.now() - new Date(p.dataHora).getTime() > ATRASO_MAXIMO && !p.tentativas) {
    mudarPublicacao(id, { estado: 'erro', erroMensagem: 'O servidor esteve desligado à hora marcada e já passou mais de 1 hora, por isso não foi publicada. Escolhe uma hora nova.' });
    return;
  }

  mudarPublicacao(id, { estado: 'a-publicar' });
  try {
    const { link } = await redes.publicar(p);
    mudarPublicacao(id, { estado: 'publicada', link: link || undefined, erroMensagem: undefined, tentativas: undefined, proximaTentativa: undefined });
  } catch (falha: any) {
    const conhecido = falha instanceof redes.ErroDaRede;
    const mensagem = conhecido ? falha.message : 'Ocorreu um erro inesperado ao publicar. Vê o terminal do servidor.';
    if (!conhecido) console.error(falha);
    console.error(`A publicação de ${p.rede} marcada para ${p.dataHora} falhou: ${mensagem}`);

    const tentativas = (p.tentativas || 0) + 1;
    if (falha.temporario && tentativas < MAX_TENTATIVAS) {
      mudarPublicacao(id, { estado: 'agendada', tentativas, proximaTentativa: new Date(Date.now() + 60_000).toISOString() });
    } else {
      mudarPublicacao(id, { estado: 'erro', erroMensagem: mensagem, tentativas: undefined, proximaTentativa: undefined });
    }
  }
}

let aVerificar = false;

async function verificarPublicacoes() {
  if (aVerificar) return;
  aVerificar = true;
  try {
    for (const p of lerPublicacoes()) {
      const jaChegouAHora = p.usuarioId && p.estado === 'agendada' && new Date(p.dataHora) <= new Date();
      const aEsperarPelaNovaTentativa = p.proximaTentativa && new Date(p.proximaTentativa) > new Date();
      if (jaChegouAHora && !aEsperarPelaNovaTentativa) await publicarPublicacao(p.id);
    }
  } catch (falha) {
    console.error('Erro no agendador:', falha);
  } finally {
    aVerificar = false;
  }
}

export class PublicacoesService {
  private temporizadores: NodeJS.Timeout[] = [];

  listar(req: any) {
    return lerPublicacoes().filter(minhas(req)).map(comEstadoAtual).map(paraOSite);
  }

  async criar(req: any, dados: any) {
    const problema = validar(dados);
    if (problema) throw erro(400, problema);

    const nova: any = {
      id: crypto.randomUUID(),
      usuarioId: req.utilizador.id,
      rede: dados.rede,
      titulo: dados.rede === 'YouTube' ? dados.titulo.trim() : undefined,
      legenda: dados.legenda.trim(),
      imagem: dados.imagem || null,
      dataHora: new Date(dados.dataHora).toISOString(),
      estado: 'agendada',
    };

    if (modo === 'direto') {
      const aviso = redes.verificarAntes(nova);
      if (aviso) throw erro(400, aviso);
    }
    if (modo === 'swonkie') {
      try {
        nova.swonkieId = await swonkie.agendar(nova);
      } catch (falha: any) {
        throw erro(502, falha.message);
      }
    }

    guardarPublicacoes([...lerPublicacoes(), nova]);
    return paraOSite(nova);
  }

  private paraMexer(req: any, id: string, verbo: 'editada' | 'eliminada') {
    const existente = lerPublicacoes().find((p) => p.id === id && minhas(req)(p));
    if (!existente) throw erro(404, 'Publicação não encontrada.');
    const estado = comEstadoAtual(existente).estado;
    if (estado === 'publicada') throw erro(409, `Uma publicação já publicada não pode ser ${verbo}.`);
    if (estado === 'a-publicar') throw erro(409, 'Esta publicação está a ser publicada neste momento. Espera uns segundos.');
    return existente;
  }

  async editar(req: any, id: string, dados: any) {
    const existente = this.paraMexer(req, id, 'editada');
    const problema = validar(dados);
    if (problema) throw erro(400, problema);

    const editada: any = {
      ...existente,
      rede: dados.rede,
      titulo: dados.rede === 'YouTube' ? dados.titulo.trim() : undefined,
      legenda: dados.legenda.trim(),
      imagem: dados.imagem || null,
      dataHora: new Date(dados.dataHora).toISOString(),
    };

    if (modo === 'direto') {
      const aviso = redes.verificarAntes(editada);
      if (aviso) throw erro(400, aviso);
      Object.assign(editada, { estado: 'agendada', erroMensagem: undefined, tentativas: undefined, proximaTentativa: undefined });
    }
    if (modo === 'swonkie') {
      try {
        const swonkieId = await swonkie.atualizar(existente, editada);
        if (swonkieId) editada.swonkieId = swonkieId;
      } catch (falha: any) {
        throw erro(502, falha.message);
      }
    }

    // Lê a lista outra vez: enquanto esperávamos pela Swonkie, ela pode ter mudado
    guardarPublicacoes(lerPublicacoes().map((p) => (p.id === editada.id ? editada : p)));
    return paraOSite(editada);
  }

  async eliminar(req: any, id: string) {
    const existente = this.paraMexer(req, id, 'eliminada');
    if (modo === 'swonkie') {
      try {
        await swonkie.eliminar(existente);
      } catch (falha: any) {
        throw erro(502, falha.message);
      }
    }
    guardarPublicacoes(lerPublicacoes().filter((p) => p.id !== existente.id));
  }

  guardarImagem(tipo: string | undefined, corpo: any) {
    const eVideo = Boolean(tipo && TIPOS_VIDEO[tipo]);
    const extensao = tipo ? TIPOS_IMAGEM[tipo] || TIPOS_VIDEO[tipo] : undefined;
    if (!extensao || !Buffer.isBuffer(corpo) || corpo.length === 0) throw erro(400, 'Escolhe uma imagem JPG, PNG ou WebP (ou um vídeo MP4, MOV ou WebM).');
    if (!eVideo && corpo.length > MAX_IMAGEM) throw erro(400, 'A imagem é demasiado grande (máximo 8 MB).');
    // O Instagram só aceita JPEG. O site converte as imagens antes de as enviar; isto confirma que chegou mesmo um JPEG.
    if (modo === 'direto' && !eVideo && (extensao !== '.jpg' || !redes.eJpeg(corpo))) throw erro(400, 'No modo direto, as imagens têm de ser JPEG. Atualiza a página e tenta outra vez.');

    const nome = crypto.randomUUID() + extensao;
    fs.writeFileSync(path.join(pastaImagens, nome), corpo);
    return { url: `/uploads/${nome}` };
  }

  onApplicationBootstrap() {
    if (modo !== 'direto') return;
    console.log('Modo direto: as publicações vão para o Instagram/YouTube a sério, à hora marcada.');
    console.log('Cada pessoa cria a sua conta no site e liga o seu Instagram e o seu YouTube.');
    for (const aviso of redes.avisosDeConfiguracao()) console.warn(`Aviso: ${aviso}`);
    if (swonkie.modoDemonstracao === false) console.warn('Aviso: as chaves da Swonkie são ignoradas no modo direto.');

    for (const p of lerPublicacoes().filter((x) => x.estado === 'a-publicar')) {
      mudarPublicacao(p.id, { estado: 'erro', erroMensagem: 'O servidor foi desligado enquanto publicava. A publicação pode ter saído: confirma na app antes de agendares outra vez.' });
    }

    this.temporizadores.push(setInterval(verificarPublicacoes, Number(process.env.AGENDADOR_MS) || 30_000));
    redes.manterLigacoes();
    this.temporizadores.push(setInterval(redes.manterLigacoes, 6 * 60 * 60 * 1000));
    verificarPublicacoes();
  }

  onApplicationShutdown() {
    this.temporizadores.forEach(clearInterval);
  }
}
