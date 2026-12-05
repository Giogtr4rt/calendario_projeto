import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

if (fs.existsSync('.env')) process.loadEnvFile('.env');

const pastaDados = path.join(process.cwd(), 'server', 'data');
const ficheiroBaseDados = path.join(pastaDados, 'social-planner.sqlite');
const ficheiroUtilizadores = path.join(pastaDados, 'utilizadores.json');
const ficheiroPublicacoes = path.join(pastaDados, 'publicacoes.json');
const ficheiroLigacoes = path.join(pastaDados, 'ligacoes.json');

function lerJson(ficheiro, valorSeAusente) {
  try {
    return JSON.parse(fs.readFileSync(ficheiro, 'utf8'));
  } catch (falha) {
    if (falha.code === 'ENOENT') return valorSeAusente;
    throw falha;
  }
}

function guardarJsonAtomico(ficheiro, valor) {
  const temporario = `${ficheiro}.migrate.tmp`;
  fs.writeFileSync(temporario, JSON.stringify(valor, null, 2), { mode: 0o600 });
  fs.chmodSync(temporario, 0o600);
  fs.renameSync(temporario, ficheiro);
}

function chaveDeCifra() {
  if (process.env.DATA_ENCRYPTION_KEY) {
    const chave = Buffer.from(process.env.DATA_ENCRYPTION_KEY, 'base64');
    if (chave.length !== 32) throw new Error('DATA_ENCRYPTION_KEY tem de ser uma chave Base64 de 32 bytes.');
    return chave;
  }

  const ficheiroChave = path.join(pastaDados, '.social-token-key');
  const chave = fs.readFileSync(ficheiroChave);
  if (chave.length !== 32) throw new Error('A chave local de cifragem está inválida.');
  return chave;
}

function validarLigacaoCifrada(valor, chave) {
  const [versao, ivBase64, tagBase64, cifradoBase64] = String(valor).split(':');
  if (versao !== 'v1' || !ivBase64 || !tagBase64 || !cifradoBase64) {
    throw new Error('Os dados cifrados de uma ligação estão inválidos; a migração foi cancelada.');
  }

  const decifra = crypto.createDecipheriv('aes-256-gcm', chave, Buffer.from(ivBase64, 'base64url'));
  decifra.setAuthTag(Buffer.from(tagBase64, 'base64url'));
  const dados = Buffer.concat([decifra.update(Buffer.from(cifradoBase64, 'base64url')), decifra.final()]).toString('utf8');
  const ligacao = JSON.parse(dados);
  if (!ligacao || typeof ligacao !== 'object' || Array.isArray(ligacao)) {
    throw new Error('Uma ligação social tem um formato inesperado; a migração foi cancelada.');
  }
}

function nomeDoEmail(email) {
  const nome = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return nome.length >= 2 ? nome : 'Utilizador';
}

function lerBaseAntiga() {
  if (!fs.existsSync(ficheiroBaseDados)) throw new Error('Não encontrei server/data/social-planner.sqlite.');
  const db = new DatabaseSync(ficheiroBaseDados, { readOnly: true });
  try {
    return {
      utilizadores: db.prepare('SELECT id, email, password_salt, password_hash, created_at FROM users ORDER BY created_at').all(),
      publicacoes: db.prepare('SELECT id, user_id, data FROM posts ORDER BY publish_at').all(),
      ligacoes: db.prepare('SELECT user_id, network, data FROM social_connections ORDER BY user_id, network').all(),
    };
  } finally {
    db.close();
  }
}

function migrar() {
  fs.mkdirSync(pastaDados, { recursive: true });
  const antiga = lerBaseAntiga();
  const utilizadoresAtuais = lerJson(ficheiroUtilizadores, []);
  const publicacoesAtuais = lerJson(ficheiroPublicacoes, []);
  const ligacoesAtuais = lerJson(ficheiroLigacoes, {});
  if (!Array.isArray(utilizadoresAtuais) || !Array.isArray(publicacoesAtuais) || !ligacoesAtuais || typeof ligacoesAtuais !== 'object' || Array.isArray(ligacoesAtuais)) {
    throw new Error('Os ficheiros JSON atuais têm um formato inesperado; a migração foi cancelada.');
  }

  const porEmail = new Map(utilizadoresAtuais.map((u) => [String(u.email).trim().toLowerCase(), u]));
  const idsNovos = new Map();
  let contasCriadas = 0;
  let contasReutilizadas = 0;

  for (const utilizadorAntigo of antiga.utilizadores) {
    const email = String(utilizadorAntigo.email).trim().toLowerCase();
    let atual = porEmail.get(email);
    if (atual) {
      if (!atual.id || !atual.sal || !atual.chave) throw new Error('Uma conta existente não tem credenciais válidas; a migração foi cancelada.');
      contasReutilizadas += 1;
    } else {
      atual = {
        id: utilizadorAntigo.id,
        nome: nomeDoEmail(email),
        email,
        sal: utilizadorAntigo.password_salt,
        chave: utilizadorAntigo.password_hash,
        criadoEm: utilizadorAntigo.created_at,
      };
      if (!atual.sal || !atual.chave) throw new Error('Uma conta antiga não tem credenciais válidas; a migração foi cancelada.');
      utilizadoresAtuais.push(atual);
      porEmail.set(email, atual);
      contasCriadas += 1;
    }
    idsNovos.set(utilizadorAntigo.id, atual.id);
  }

  const idsPublicacoes = new Map(publicacoesAtuais.map((p) => [String(p.id), p]));
  let publicacoesCriadas = 0;
  for (const registo of antiga.publicacoes) {
    const dono = idsNovos.get(registo.user_id);
    if (!dono) throw new Error('Uma publicação antiga não tem dono; a migração foi cancelada.');
    const publicacao = JSON.parse(registo.data);
    const existente = idsPublicacoes.get(String(registo.id));
    if (existente) {
      if (existente.usuarioId !== dono) throw new Error('Há IDs de publicações repetidos entre os dados antigos e atuais; a migração foi cancelada.');
      continue;
    }
    publicacoesAtuais.push({ ...publicacao, id: registo.id, usuarioId: dono });
    idsPublicacoes.set(String(registo.id), publicacoesAtuais.at(-1));
    publicacoesCriadas += 1;
  }

  let ligacoesCriadas = 0;
  if (antiga.ligacoes.length > 0) {
    const chave = chaveDeCifra();
    for (const registo of antiga.ligacoes) {
      const dono = idsNovos.get(registo.user_id);
      if (!dono) throw new Error('Uma ligação social antiga não tem dono; a migração foi cancelada.');
      validarLigacaoCifrada(registo.data, chave);
      const ligacoesDoUtilizador = (ligacoesAtuais[dono] ??= {});
      const existente = ligacoesDoUtilizador[registo.network];
      if (existente) {
        if (existente !== registo.data) throw new Error('Já existe uma ligação diferente nos dados atuais; a migração foi cancelada.');
        continue;
      }
      ligacoesDoUtilizador[registo.network] = registo.data;
      ligacoesCriadas += 1;
    }
  }

  const simulacao = process.argv.includes('--dry-run');
  if (!simulacao) {
    guardarJsonAtomico(ficheiroUtilizadores, utilizadoresAtuais);
    guardarJsonAtomico(ficheiroPublicacoes, publicacoesAtuais);
    if (antiga.ligacoes.length > 0) guardarJsonAtomico(ficheiroLigacoes, ligacoesAtuais);
  }

  const verbo = simulacao ? 'Validação concluída' : 'Migração concluída';
  console.log(`${verbo}: ${contasCriadas} contas adicionadas, ${contasReutilizadas} contas existentes preservadas, ${publicacoesCriadas} publicações e ${ligacoesCriadas} ligações ${simulacao ? 'a importar' : 'importadas'}.`);
  if (simulacao) console.log('Modo de simulação: nenhum ficheiro foi alterado.');
  console.log('A base SQLite original foi mantida intacta.');
}

migrar();
