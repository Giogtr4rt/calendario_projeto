import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const email = String(process.argv[2] || '').trim().toLowerCase();
if (!email) {
  console.error('Uso: npm run password:reset -- email@exemplo.com');
  process.exit(1);
}
if (!process.stdin.isTTY || !process.stdin.setRawMode) {
  console.error('Executa este comando num terminal interativo para introduzir a palavra-passe sem a mostrar.');
  process.exit(1);
}

const pastaDados = path.join(process.cwd(), 'server', 'data');
const ficheiroUtilizadores = path.join(pastaDados, 'utilizadores.json');
const ficheiroSessoes = path.join(pastaDados, 'sessoes.json');

function lerJson(ficheiro, valorSeAusente) {
  try {
    return JSON.parse(fs.readFileSync(ficheiro, 'utf8'));
  } catch (falha) {
    if (falha.code === 'ENOENT') return valorSeAusente;
    throw falha;
  }
}

function guardarJsonAtomico(ficheiro, valor) {
  const temporario = `${ficheiro}.reset.tmp`;
  fs.writeFileSync(temporario, JSON.stringify(valor, null, 2), { mode: 0o600 });
  fs.chmodSync(temporario, 0o600);
  fs.renameSync(temporario, ficheiro);
}

function lerSecreto(rotulo) {
  return new Promise((resolve, reject) => {
    let valor = '';
    const entrada = process.stdin;
    const terminar = (erro, resultado) => {
      entrada.off('keypress', tecla);
      entrada.setRawMode(false);
      entrada.pause();
      process.stdout.write('\n');
      if (erro) reject(erro);
      else resolve(resultado);
    };
    const tecla = (texto, teclaPremida) => {
      if (teclaPremida.ctrl && teclaPremida.name === 'c') {
        terminar(new Error('Operação cancelada.'));
      } else if (teclaPremida.name === 'return' || teclaPremida.name === 'enter') {
        terminar(null, valor);
      } else if (teclaPremida.name === 'backspace') {
        valor = valor.slice(0, -1);
      } else if (!teclaPremida.ctrl && !teclaPremida.meta && texto) {
        valor += texto;
      }
    };

    process.stdout.write(rotulo);
    readline.emitKeypressEvents(entrada);
    entrada.setRawMode(true);
    entrada.resume();
    entrada.on('keypress', tecla);
  });
}

async function redefinir() {
  const utilizadores = lerJson(ficheiroUtilizadores, []);
  if (!Array.isArray(utilizadores)) throw new Error('O ficheiro de contas tem um formato inválido.');
  const utilizador = utilizadores.find((u) => String(u.email).trim().toLowerCase() === email);
  if (!utilizador) throw new Error('Não encontrei essa conta. Migra primeiro os dados antigos, se necessário.');

  const primeira = await lerSecreto('Nova palavra-passe (8 a 200 caracteres; não aparece no ecrã): ');
  const segunda = await lerSecreto('Repete a nova palavra-passe: ');
  if (primeira.length < 8 || primeira.length > 200) throw new Error('A palavra-passe tem de ter entre 8 e 200 caracteres.');
  if (primeira !== segunda) throw new Error('As palavras-passe não coincidem.');

  const sal = crypto.randomBytes(16);
  const chave = crypto.scryptSync(primeira, sal, 64);
  utilizador.sal = sal.toString('hex');
  utilizador.chave = chave.toString('hex');
  guardarJsonAtomico(ficheiroUtilizadores, utilizadores);

  const sessoes = lerJson(ficheiroSessoes, {});
  for (const [hash, sessao] of Object.entries(sessoes)) {
    if (sessao.utilizadorId === utilizador.id) delete sessoes[hash];
  }
  guardarJsonAtomico(ficheiroSessoes, sessoes);
  console.log('Palavra-passe redefinida. Inicia sessão com a nova palavra-passe.');
}

redefinir().catch((falha) => {
  console.error(falha.message);
  process.exitCode = 1;
});
