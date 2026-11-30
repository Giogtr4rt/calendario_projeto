// SERVIDOR (backend)
// É aqui que vive a API que o site (React) usa para ver, criar, editar e eliminar publicações.
//
//  - As publicações ficam guardadas no ficheiro  server/data/publicacoes.json
//  - As imagens ficam na pasta                   server/uploads/
//  - Na primeira vez que arranca, cria publicações de demonstração (só no modo demonstração).
//  - Em produção (Docker), este servidor também mostra o site (a pasta dist, criada por npm run build).
//
// TRÊS MODOS (o servidor escolhe sozinho, conforme as chaves que existem no ficheiro .env):
//   direto        há chaves do Instagram e/ou do TikTok -> publica a sério, com as APIs deles (server/redes.js)
//   swonkie       há chaves da Swonkie                  -> a Swonkie é que publica (server/swonkie.js)
//   demonstração  não há chaves                         -> nada é publicado: só se muda o estado quando a hora passa
//
// Pedidos que o servidor percebe:
//   GET    /api/modo                        -> diz em que modo está (e, no modo direto, o estado das contas ligadas)
//   GET    /api/publicacoes                 -> lista as publicações
//   POST   /api/publicacoes                 -> cria uma publicação
//   PUT    /api/publicacoes/:id             -> edita uma publicação
//   DELETE /api/publicacoes/:id             -> elimina uma publicação
//   POST   /api/imagens                     -> recebe uma imagem e devolve o endereço dela
//   GET    /api/connections/:rede/start     -> (modo direto) leva o browser ao Instagram/TikTok para ligar a conta
//   GET    /api/connections/:rede/callback  -> (modo direto) é para aqui que a rede traz o browser de volta
//   DELETE /api/connections/:rede           -> (modo direto) desliga a conta

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as swonkie from './swonkie.js';
import * as redes from './redes.js';

const app = express();
const PORT = process.env.PORT || 3000;

// O modo em que estamos. Se houver chaves do Instagram/TikTok, é sempre o modo direto.
const modo = redes.modoDireto ? 'direto' : swonkie.modoDemonstracao ? 'demonstracao' : 'swonkie';

// Onde ficam as coisas (import.meta.dirname = a pasta onde está este ficheiro)
const pastaDados = path.join(import.meta.dirname, 'data');
const pastaImagens = path.join(import.meta.dirname, 'uploads');
const pastaSite = path.join(import.meta.dirname, '..', 'dist');
const ficheiroPublicacoes = path.join(pastaDados, 'publicacoes.json');

fs.mkdirSync(pastaDados, { recursive: true });
fs.mkdirSync(pastaImagens, { recursive: true });

const REDES = ['Instagram', 'TikTok'];
const MAX_LEGENDA = 2200; // limite do Instagram e do TikTok, segundo a documentação da Swonkie
const TIPOS_IMAGEM = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

// ---------- 1. Publicações de demonstração ----------

// Devolve uma data daqui a `dias` dias (pode ser negativo), às `hora` horas, em formato ISO
// (por exemplo "2026-11-27T09:00:00.000Z"). É o formato que a API da Swonkie pede.
function emDias(dias, hora) {
  const data = new Date();
  data.setDate(data.getDate() + dias);
  data.setHours(hora, 0, 0, 0);
  return data.toISOString();
}

// Cada publicação tem: id, rede, legenda, imagem (endereço ou null), dataHora e estado.
function publicacao(id, rede, legenda, dias, hora, estado) {
  return { id, rede, legenda, imagem: null, dataHora: emDias(dias, hora), estado };
}

// Só são criadas na primeira vez que o servidor arranca (quando o ficheiro ainda não existe).
function publicacoesDeDemonstracao() {
  return [
    publicacao('1', 'Instagram', 'Bom dia! Hoje há novidades no perfil.', -6, 9, 'publicada'),
    publicacao('2', 'TikTok', 'Bastidores da sessão de inverno. Spoiler: houve muito café.', -4, 18, 'publicada'),
    publicacao('3', 'Instagram', 'Dica da semana: planear as publicações poupa horas.', -2, 12, 'publicada'),
    publicacao('4', 'TikTok', 'Vídeo de lançamento: 30 segundos para ver a coleção em ação.', 1, 10, 'agendada'),
    publicacao('5', 'Instagram', 'Lançamento da nova coleção! Descobre as novidades. Link na bio.', 1, 18, 'agendada'),
    publicacao('6', 'Instagram', 'Ideias de conteúdo para a campanha de Natal.', 3, 9, 'agendada'),
    publicacao('7', 'TikTok', 'Contagem decrescente para o grande dia.', 5, 12, 'agendada'),
    publicacao('8', 'Instagram', 'Sorteio de Natal: participa e ganha!', 8, 17, 'agendada'),
    publicacao('9', 'TikTok', 'Resumo do mês em 15 segundos.', 11, 20, 'agendada'),
  ];
}

// ---------- 2. Ler e guardar as publicações (ficheiro JSON) ----------

function lerPublicacoes() {
  // Se o ficheiro ainda não existe, é a primeira vez: cria-o. No modo demonstração, com as publicações de
  // demonstração; nos outros modos, vazio (as de demonstração não existiam nas redes).
  if (!fs.existsSync(ficheiroPublicacoes)) guardarPublicacoes(modo === 'demonstracao' ? publicacoesDeDemonstracao() : []);
  return JSON.parse(fs.readFileSync(ficheiroPublicacoes, 'utf8'));
}

function guardarPublicacoes(publicacoes) {
  // Escreve primeiro num ficheiro temporário e só depois troca, para nunca ficar um ficheiro a meio.
  const temporario = ficheiroPublicacoes + '.tmp';
  fs.writeFileSync(temporario, JSON.stringify(publicacoes, null, 2));
  fs.renameSync(temporario, ficheiroPublicacoes);
}

// Muda alguns campos de uma publicação (por exemplo o estado) e devolve-a. Campos com undefined desaparecem do ficheiro.
function mudarPublicacao(id, mudancas) {
  let mudada = null;
  guardarPublicacoes(lerPublicacoes().map((p) => (p.id === id ? (mudada = { ...p, ...mudancas }) : p)));
  return mudada;
}

// Nos modos demonstração e Swonkie, quando a hora de uma publicação já passou ela conta como "publicada" (nada é
// enviado para o Instagram nem para o TikTok; ligado à Swonkie, é ela que publica, mas ler o estado a sério
// da Swonkie ainda não está feito). No modo direto o estado é guardado pelo agendador (ver o fim deste ficheiro).
function comEstadoAtual(publicacao) {
  if (modo === 'direto') return publicacao;
  const jaPassou = new Date(publicacao.dataHora) <= new Date();
  return jaPassou ? { ...publicacao, estado: 'publicada' } : publicacao;
}

// Confirma os dados que vêm do site. Devolve uma mensagem de erro, ou null se estiver tudo bem.
function validar(dados) {
  if (!dados || !REDES.includes(dados.rede)) return 'Escolhe a rede: Instagram ou TikTok.';
  if (typeof dados.legenda !== 'string' || dados.legenda.trim() === '') return 'Escreve uma legenda.';
  if (dados.legenda.length > MAX_LEGENDA) return `A legenda pode ter no máximo ${MAX_LEGENDA} caracteres.`;
  if (Number.isNaN(Date.parse(dados.dataHora))) return 'Escolhe uma data e uma hora válidas.';
  if (new Date(dados.dataHora) <= new Date()) return 'A data e a hora têm de estar no futuro.';
  if (dados.imagem && !/^\/uploads\/[\w-]+\.(jpg|png|webp)$/.test(dados.imagem)) return 'Imagem inválida.';
  return null;
}

// ---------- 3. Palavra-passe (só no modo direto) ----------
// No modo direto o servidor está na internet (tem de estar: o Instagram e o TikTok vão buscar as imagens a ele) e
// consegue publicar nas tuas contas. Por isso exige uma palavra-passe: o browser pede-a uma vez.
// Ficam abertos só as imagens e o regresso do login, porque são as redes que lá vão.

const PALAVRA_PASSE = (process.env.PALAVRA_PASSE || '').trim();
const resumo = (texto) => crypto.createHash('sha256').update(texto).digest();

if (modo === 'direto') {
  if (!PALAVRA_PASSE) {
    console.error('No modo direto o servidor precisa de uma palavra-passe, para ninguém publicar nas tuas contas.');
    console.error('Acrescenta uma linha ao ficheiro .env, por exemplo:  PALAVRA_PASSE=uma-palavra-passe-tua');
    process.exit(1);
  }

  app.use((req, res, next) => {
    const aberto = req.path.startsWith('/uploads/') || /^\/api\/connections\/\w+\/callback$/.test(req.path);
    if (aberto) return next();

    // O browser envia "Basic utilizador:palavra-passe" (codificado). O utilizador pode ser qualquer um.
    const [tipo, codificado = ''] = (req.headers.authorization || '').split(' ');
    const dados = Buffer.from(codificado, 'base64').toString('utf8');
    const palavra = dados.slice(dados.indexOf(':') + 1);
    if (tipo === 'Basic' && dados.includes(':') && crypto.timingSafeEqual(resumo(palavra), resumo(PALAVRA_PASSE))) return next();

    res.set('WWW-Authenticate', 'Basic realm="Social Planner", charset="UTF-8"');
    res.status(401).send('Precisas da palavra-passe.');
  });
}

// ---------- 4. Rotas da API ----------

app.use(express.json()); // faz o servidor perceber os dados em JSON que o site envia

// Diz ao site em que modo estamos (para ele mostrar o aviso certo)
app.get('/api/modo', (req, res) => {
  res.json(modo === 'direto' ? { modo, contas: redes.estadoDasLigacoes(), avisos: redes.avisosDeConfiguracao() } : { modo });
});

// Ver todas as publicações
app.get('/api/publicacoes', (req, res) => {
  res.json(lerPublicacoes().map(comEstadoAtual));
});

// Criar uma publicação
app.post('/api/publicacoes', async (req, res) => {
  const dados = req.body;
  const erro = validar(dados);
  if (erro) return res.status(400).json({ erro });

  const nova = {
    id: crypto.randomUUID(), // identificador único
    rede: dados.rede,
    legenda: dados.legenda.trim(),
    imagem: dados.imagem || null,
    dataHora: new Date(dados.dataHora).toISOString(),
    estado: 'agendada',
  };

  if (modo === 'direto') {
    // O Instagram e o TikTok têm regras (imagem JPEG, conta ligada...): melhor saber já do que à hora de publicar.
    const problema = redes.verificarAntes(nova);
    if (problema) return res.status(400).json({ erro: problema });
  }
  if (modo === 'swonkie') {
    try {
      nova.swonkieId = await swonkie.agendar(nova);
    } catch (erroSwonkie) {
      return res.status(502).json({ erro: erroSwonkie.message }); // 502 = falhou a conversa com a Swonkie
    }
  }

  guardarPublicacoes([...lerPublicacoes(), nova]);
  res.status(201).json(nova);
});

// Editar uma publicação (só se ainda não foi publicada)
app.put('/api/publicacoes/:id', async (req, res) => {
  const publicacoes = lerPublicacoes();
  const existente = publicacoes.find((p) => p.id === req.params.id);
  if (!existente) return res.status(404).json({ erro: 'Publicação não encontrada.' });
  const estado = comEstadoAtual(existente).estado;
  if (estado === 'publicada') return res.status(409).json({ erro: 'Uma publicação já publicada não pode ser editada.' });
  if (estado === 'a-publicar') return res.status(409).json({ erro: 'Esta publicação está a ser publicada neste momento. Espera uns segundos.' });

  const dados = req.body;
  const erro = validar(dados);
  if (erro) return res.status(400).json({ erro });

  const editada = {
    ...existente,
    rede: dados.rede,
    legenda: dados.legenda.trim(),
    imagem: dados.imagem || null,
    dataHora: new Date(dados.dataHora).toISOString(),
  };

  if (modo === 'direto') {
    const problema = redes.verificarAntes(editada);
    if (problema) return res.status(400).json({ erro: problema });
    // Uma publicação com erro volta a ficar agendada: é assim que se tenta outra vez.
    Object.assign(editada, { estado: 'agendada', erroMensagem: undefined, tentativas: undefined, proximaTentativa: undefined });
  }
  if (modo === 'swonkie') {
    try {
      const swonkieId = await swonkie.atualizar(existente, editada);
      if (swonkieId) editada.swonkieId = swonkieId;
    } catch (erroSwonkie) {
      return res.status(502).json({ erro: erroSwonkie.message });
    }
  }

  // Lê a lista outra vez: enquanto esperávamos pela Swonkie, ela pode ter mudado.
  guardarPublicacoes(lerPublicacoes().map((p) => (p.id === editada.id ? editada : p)));
  res.json(editada);
});

// Eliminar uma publicação (só se ainda não foi publicada)
app.delete('/api/publicacoes/:id', async (req, res) => {
  const publicacoes = lerPublicacoes();
  const existente = publicacoes.find((p) => p.id === req.params.id);
  if (!existente) return res.status(404).json({ erro: 'Publicação não encontrada.' });
  const estado = comEstadoAtual(existente).estado;
  if (estado === 'publicada') return res.status(409).json({ erro: 'Uma publicação já publicada não pode ser eliminada.' });
  if (estado === 'a-publicar') return res.status(409).json({ erro: 'Esta publicação está a ser publicada neste momento. Espera uns segundos.' });

  if (modo === 'swonkie') {
    try {
      await swonkie.eliminar(existente);
    } catch (erroSwonkie) {
      return res.status(502).json({ erro: erroSwonkie.message });
    }
  }

  guardarPublicacoes(lerPublicacoes().filter((p) => p.id !== existente.id)); // (lê outra vez, como em cima)
  res.sendStatus(204); // 204 = feito, sem nada para devolver
});

// Receber uma imagem: o ficheiro vem no corpo do pedido. Guardamo-lo com um nome nosso
// (nunca com o nome que veio do computador de quem enviou) e devolvemos o endereço.
app.post('/api/imagens', express.raw({ type: Object.keys(TIPOS_IMAGEM), limit: '8mb' }), (req, res) => {
  const extensao = TIPOS_IMAGEM[req.headers['content-type']];
  if (!extensao || !Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ erro: 'Escolhe uma imagem JPG, PNG ou WebP.' });
  }
  // O Instagram só aceita JPEG. O site converte as imagens antes de as enviar; isto confirma que chegou mesmo um JPEG.
  if (modo === 'direto' && (extensao !== '.jpg' || !redes.eJpeg(req.body))) {
    return res.status(400).json({ erro: 'No modo direto, as imagens têm de ser JPEG. Atualiza a página e tenta outra vez.' });
  }

  const nome = crypto.randomUUID() + extensao;
  fs.writeFileSync(path.join(pastaImagens, nome), req.body);
  res.status(201).json({ url: `/uploads/${nome}` });
});

// ---------- 5. Ligar as contas do Instagram e do TikTok (só no modo direto) ----------
// O fluxo: o site leva o browser a /start -> o servidor manda-o para o Instagram/TikTok -> a pessoa aceita ->
// a rede traz o browser de volta a /callback com um código -> o servidor troca-o por tokens e volta ao site.
// Estes dois endereços de retorno (PUBLIC_BASE_URL + /api/connections/instagram/callback, e o do tiktok) são os que
// registas no painel de programadores de cada rede (ver README).

const REDE_DO_ENDERECO = { instagram: 'Instagram', tiktok: 'TikTok' };

if (modo === 'direto') {
  // Volta ao site com o resultado, que o site mostra num aviso (por exemplo /?ligacao=ok&rede=Instagram).
  const voltarAoSite = (res, resultado, rede, detalhe) => res.redirect('/?' + new URLSearchParams({ ligacao: resultado, rede, ...(detalhe && { detalhe }) }));

  app.get('/api/connections/:rede/start', (req, res) => {
    const rede = REDE_DO_ENDERECO[req.params.rede];
    if (!rede) return res.status(404).json({ erro: 'Rede desconhecida.' });
    try {
      res.redirect(redes.comecarLigacao(rede));
    } catch (erro) {
      voltarAoSite(res, 'erro', rede, erro.message);
    }
  });

  app.get('/api/connections/:rede/callback', async (req, res) => {
    const rede = REDE_DO_ENDERECO[req.params.rede];
    if (!rede) return res.status(404).json({ erro: 'Rede desconhecida.' });
    if (req.query.error) return voltarAoSite(res, 'cancelada', rede); // a pessoa carregou em "cancelar" na rede
    if (typeof req.query.code !== 'string') return voltarAoSite(res, 'erro', rede, 'A rede não enviou o código de autorização.');
    try {
      await redes.terminarLigacao(rede, { code: req.query.code, state: req.query.state });
      voltarAoSite(res, 'ok', rede);
    } catch (erro) {
      console.error(`Não consegui ligar o ${rede}: ${erro.message}`);
      voltarAoSite(res, 'erro', rede, erro instanceof redes.ErroDaRede ? erro.message : 'Ocorreu um erro inesperado ao ligar a conta.');
    }
  });

  app.delete('/api/connections/:rede', async (req, res) => {
    const rede = REDE_DO_ENDERECO[req.params.rede];
    if (!rede) return res.status(404).json({ erro: 'Rede desconhecida.' });
    await redes.desligar(rede);
    res.sendStatus(204);
  });
}

// ---------- 6. Imagens e site ----------

app.use('/uploads', express.static(pastaImagens)); // mostra as imagens guardadas
app.use(express.static(pastaSite)); // mostra o site (só existe depois de "npm run build")

// ---------- 7. Publicar à hora marcada (só no modo direto) ----------
// O Instagram e o TikTok não sabem agendar. Por isso o servidor vê de 30 em 30 segundos se alguma publicação já chegou
// à hora e, se sim, publica-a. Os estados por onde uma publicação passa:
//   agendada -> a-publicar -> publicada     deu certo
//                          -> erro          a rede recusou (ou não se sabe se saiu): a mensagem diz o que fazer
//   agendada -> agendada                    falha passageira (por exemplo, sem internet): tenta outra vez passado 1 minuto,
//                                           no máximo 3 vezes
// Para nunca publicar duas vezes, o estado "a-publicar" é guardado ANTES de falar com a rede, e uma publicação que
// ficou "a-publicar" porque o servidor foi desligado nunca é repetida sozinha.

const ATRASO_MAXIMO = 60 * 60 * 1000; // se o servidor esteve desligado, uma publicação com mais de 1 hora de atraso não sai de surpresa
const MAX_TENTATIVAS = 3;

async function publicarPublicacao(id) {
  const p = lerPublicacoes().find((x) => x.id === id);
  if (!p || p.estado !== 'agendada' || new Date(p.dataHora) > new Date()) return; // mudou entretanto (foi editada ou apagada)

  if (Date.now() - new Date(p.dataHora) > ATRASO_MAXIMO && !p.tentativas) {
    mudarPublicacao(id, { estado: 'erro', erroMensagem: 'O servidor esteve desligado à hora marcada e já passou mais de 1 hora, por isso não foi publicada. Escolhe uma hora nova.' });
    return;
  }

  mudarPublicacao(id, { estado: 'a-publicar' });
  try {
    const { link } = await redes.publicar(p);
    mudarPublicacao(id, { estado: 'publicada', link: link || undefined, erroMensagem: undefined, tentativas: undefined, proximaTentativa: undefined });
  } catch (erro) {
    const conhecido = erro instanceof redes.ErroDaRede;
    const mensagem = conhecido ? erro.message : 'Ocorreu um erro inesperado ao publicar. Vê o terminal do servidor.';
    if (!conhecido) console.error(erro);
    console.error(`A publicação de ${p.rede} marcada para ${p.dataHora} falhou: ${mensagem}`);

    const tentativas = (p.tentativas || 0) + 1;
    if (erro.temporario && tentativas < MAX_TENTATIVAS) {
      mudarPublicacao(id, { estado: 'agendada', tentativas, proximaTentativa: new Date(Date.now() + 60_000).toISOString() });
    } else {
      mudarPublicacao(id, { estado: 'erro', erroMensagem: mensagem, tentativas: undefined, proximaTentativa: undefined });
    }
  }
}

let aVerificar = false;

async function verificarPublicacoes() {
  if (aVerificar) return; // a volta anterior ainda não acabou
  aVerificar = true;
  try {
    for (const p of lerPublicacoes()) {
      const jaChegouAHora = p.estado === 'agendada' && new Date(p.dataHora) <= new Date();
      const aEsperarPelaNovaTentativa = p.proximaTentativa && new Date(p.proximaTentativa) > new Date();
      if (jaChegouAHora && !aEsperarPelaNovaTentativa) await publicarPublicacao(p.id);
    }
  } catch (erro) {
    console.error('Erro no agendador:', erro);
  } finally {
    aVerificar = false;
  }
}

// No Express 5, se o arranque falhar (por exemplo, a porta já estar a ser usada), a função recebe o erro.
app.listen(PORT, (erro) => {
  if (erro) {
    console.error(`Não consegui arrancar o servidor na porta ${PORT}: ${erro.message}`);
    process.exit(1);
  }
  console.log(`Servidor a correr em http://localhost:${PORT}`);

  if (modo === 'direto') {
    console.log('Modo direto: as publicações vão para o Instagram/TikTok a sério, à hora marcada.');
    for (const aviso of redes.avisosDeConfiguracao()) console.warn(`Aviso: ${aviso}`);
    if (swonkie.modoDemonstracao === false) console.warn('Aviso: as chaves da Swonkie são ignoradas no modo direto.');

    // Uma publicação que ficou "a-publicar" é de quando o servidor foi desligado a meio: não se sabe se saiu.
    for (const p of lerPublicacoes().filter((x) => x.estado === 'a-publicar')) {
      mudarPublicacao(p.id, { estado: 'erro', erroMensagem: 'O servidor foi desligado enquanto publicava. A publicação pode ter saído: confirma na app antes de agendares outra vez.' });
    }

    setInterval(verificarPublicacoes, Number(process.env.AGENDADOR_MS) || 30_000); // (AGENDADOR_MS só serve para testes)
    redes.manterLigacoes(); // renova os tokens que estejam quase a caducar, agora e de 6 em 6 horas
    setInterval(redes.manterLigacoes, 6 * 60 * 60 * 1000);
    verificarPublicacoes();
  }
});
