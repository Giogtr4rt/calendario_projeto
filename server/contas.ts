// As palavras-passe não ficam guardadas, só uma "chave" feita com scrypt.
// A sessão é um cookie (só guardamos o resumo dele no sessoes.json).

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { erro, pastaDados } from './comum.ts';

const scrypt = promisify(crypto.scrypt) as (palavraPasse: string, sal: Buffer, tamanho: number) => Promise<Buffer>;

const ficheiroUtilizadores = path.join(pastaDados, 'utilizadores.json');
const ficheiroSessoes = path.join(pastaDados, 'sessoes.json');

const DIA = 24 * 60 * 60 * 1000;
const DURACAO_DA_SESSAO = 30 * DIA;
const NOME_DO_COOKIE = 'sessao';

function ler(ficheiro: string, vazio: any) {
  try {
    return JSON.parse(fs.readFileSync(ficheiro, 'utf8'));
  } catch {
    return vazio;
  }
}

// escreve num ficheiro temporário e depois troca, para não ficar a meio
function guardar(ficheiro: string, dados: any) {
  fs.mkdirSync(pastaDados, { recursive: true });
  fs.writeFileSync(ficheiro + '.tmp', JSON.stringify(dados, null, 2), { mode: 0o600 });
  fs.renameSync(ficheiro + '.tmp', ficheiro);
}

// O que o site pode ver de uma pessoa (nunca a chave nem o sal)
const publico = ({ id, nome, email }: any) => ({ id, nome, email });

// usado quando o email não existe, para demorar o mesmo tempo
const SAL_FALSO = crypto.randomBytes(16);

// o scrypt é lento de propósito
const calcularChave = (palavraPasse: string, sal: Buffer) => scrypt(palavraPasse, sal, 64);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validarRegisto({ nome, email, palavraPasse, repetirPalavraPasse }: any): string | null {
  if (typeof nome !== 'string' || nome.trim().length < 2 || nome.trim().length > 60) return 'O nome tem de ter entre 2 e 60 caracteres.';
  if (typeof email !== 'string' || email.trim().length > 254 || !EMAIL.test(email.trim())) return 'Escreve um email válido.';
  if (typeof palavraPasse !== 'string' || palavraPasse.length < 8) return 'A palavra-passe tem de ter pelo menos 8 caracteres.';
  if (palavraPasse.length > 200) return 'A palavra-passe pode ter no máximo 200 caracteres.';
  if (palavraPasse !== repetirPalavraPasse) return 'As palavras-passe não são iguais.';
  return null;
}

const MAX_FALHAS = 8;
const JANELA_DAS_FALHAS = 15 * 60 * 1000;
const MAX_REGISTOS = 30;

const falhas = new Map<string, { quantas: number; desde: number }>();
let registos: number[] = [];

function demasiadasFalhas(email: string) {
  const f = falhas.get(email);
  if (f && Date.now() - f.desde > JANELA_DAS_FALHAS) falhas.delete(email);
  return (falhas.get(email)?.quantas || 0) >= MAX_FALHAS;
}

function registarFalha(email: string) {
  for (const [antigo, f] of falhas) if (Date.now() - f.desde > JANELA_DAS_FALHAS) falhas.delete(antigo);
  if (falhas.size > 10_000) falhas.clear();
  const f = falhas.get(email) || { quantas: 0, desde: Date.now() };
  falhas.set(email, { ...f, quantas: f.quantas + 1 });
}

const resumoDe = (cookie: string) => crypto.createHash('sha256').update(cookie).digest('hex');

export function lerCookie(req: any): string | null {
  for (const parte of (req.headers.cookie || '').split(';')) {
    const igual = parte.indexOf('=');
    if (igual > 0 && parte.slice(0, igual).trim() === NOME_DO_COOKIE) return parte.slice(igual + 1).trim();
  }
  return null;
}

function criarSessao(utilizadorId: string) {
  const cookie = crypto.randomBytes(32).toString('base64url');
  const agora = Date.now();
  const sessoes = Object.fromEntries(Object.entries(ler(ficheiroSessoes, {})).filter(([, s]: any) => Date.parse(s.expira) > agora));
  sessoes[resumoDe(cookie)] = { utilizadorId, expira: new Date(agora + DURACAO_DA_SESSAO).toISOString() };
  guardar(ficheiroSessoes, sessoes);
  return cookie;
}

export function cookieDeSessao(req: any, cookie: string | null) {
  const seguro = String(req.headers['x-forwarded-proto'] || '').startsWith('https') ? '; Secure' : '';
  const segundos = cookie ? DURACAO_DA_SESSAO / 1000 : 0;
  return `${NOME_DO_COOKIE}=${cookie || ''}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${segundos}${seguro}`;
}

export function utilizadorDaSessao(req: any) {
  const cookie = lerCookie(req);
  if (!cookie) return null;
  const sessao = ler(ficheiroSessoes, {})[resumoDe(cookie)];
  if (!sessao || Date.parse(sessao.expira) <= Date.now()) return null;
  const utilizador = ler(ficheiroUtilizadores, []).find((u: any) => u.id === sessao.utilizadorId);
  return utilizador ? publico(utilizador) : null;
}

export class ContasService {
  async registar(dados: any) {
    const problema = validarRegisto(dados);
    if (problema) throw erro(400, problema);

    registos = registos.filter((quando) => Date.now() - quando < 60 * 60 * 1000);
    if (registos.length >= MAX_REGISTOS) throw erro(429, 'Foram criadas demasiadas contas há pouco tempo. Tenta outra vez daqui a uma hora.');

    const email = dados.email.trim().toLowerCase();
    const sal = crypto.randomBytes(16);
    const chave = await calcularChave(dados.palavraPasse, sal);

    const utilizadores = ler(ficheiroUtilizadores, []);
    if (utilizadores.some((u: any) => u.email === email)) throw erro(409, 'Já existe uma conta com este email.');
    const nova = { id: crypto.randomUUID(), nome: dados.nome.trim(), email, sal: sal.toString('hex'), chave: chave.toString('hex'), criadoEm: new Date().toISOString() };
    guardar(ficheiroUtilizadores, [...utilizadores, nova]);
    registos.push(Date.now());

    return { utilizador: publico(nova), cookie: criarSessao(nova.id) };
  }

  async entrar(dados: any) {
    const email = typeof dados.email === 'string' ? dados.email.trim().toLowerCase() : '';
    const palavraPasse = typeof dados.palavraPasse === 'string' ? dados.palavraPasse : '';
    if (!email || !palavraPasse || palavraPasse.length > 200) throw erro(400, 'Escreve o email e a palavra-passe.');
    if (demasiadasFalhas(email)) throw erro(429, 'Demasiadas tentativas falhadas. Espera uns 15 minutos e tenta outra vez.');

    const utilizador = ler(ficheiroUtilizadores, []).find((u: any) => u.email === email);
    const chave = await calcularChave(palavraPasse, utilizador ? Buffer.from(utilizador.sal, 'hex') : SAL_FALSO);
    const guardada = utilizador ? Buffer.from(utilizador.chave, 'hex') : null;
    if (!guardada || guardada.length !== chave.length || !crypto.timingSafeEqual(chave, guardada)) {
      registarFalha(email);
      throw erro(401, 'Email ou palavra-passe errados.');
    }

    falhas.delete(email);
    return { utilizador: publico(utilizador), cookie: criarSessao(utilizador.id) };
  }

  sair(cookie: string | null) {
    if (!cookie) return;
    const sessoes = ler(ficheiroSessoes, {});
    delete sessoes[resumoDe(cookie)];
    guardar(ficheiroSessoes, sessoes);
  }
}
