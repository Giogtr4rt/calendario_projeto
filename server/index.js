// SERVIDOR (backend)
// É aqui que vive a API que o site (React) usa para ver, criar, editar e eliminar publicações.
//
//  - Contas, sessões, calendários e ligações cifradas ficam na base SQLite em server/data/.
//  - As imagens ficam na pasta server/uploads/ e usam nomes aleatórios.
//  - Em produção (Docker), este servidor também mostra o site (a pasta dist, criada por npm run build).
//
// DOIS MODOS:
//   direto        há chaves do Instagram e/ou do YouTube -> cada pessoa liga a sua própria conta
//   demonstração  não há chaves                         -> nada é publicado, apenas se guarda o calendário
//
// Pedidos que o servidor percebe:
//   GET    /api/modo                        -> diz em que modo está (e, no modo direto, o estado das contas ligadas)
//   GET    /api/publicacoes                 -> lista as publicações
//   POST   /api/publicacoes                 -> cria uma publicação
//   PUT    /api/publicacoes/:id             -> edita uma publicação
//   DELETE /api/publicacoes/:id             -> elimina uma publicação
//   POST   /api/imagens                     -> recebe uma imagem e devolve o endereço dela
//   GET    /api/connections/:rede/start     -> (modo direto) leva o browser ao Instagram/YouTube para ligar a conta
//   GET    /api/connections/:rede/callback  -> (modo direto) é para aqui que a rede traz o browser de volta
//   DELETE /api/connections/:rede           -> (modo direto) desliga a conta

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as auth from './auth.js';
import * as mail from './mail.js';
import * as redes from './redes.js';
import * as store from './store.js';

const app = express();
app.disable('x-powered-by');
const proxyConfiavel = process.env.TRUST_PROXY?.trim();
if (proxyConfiavel) {
  const saltos = Number(proxyConfiavel);
  app.set('trust proxy', Number.isSafeInteger(saltos) && saltos > 0 ? saltos : proxyConfiavel.split(',').map((item) => item.trim()));
}
app.use((_req, res, next) => {
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});
const PORT = process.env.PORT || 3000;

// Cada pessoa liga as suas próprias contas.
const modo = redes.modoDireto ? 'direto' : 'demonstracao';

// Onde ficam as coisas (import.meta.dirname = a pasta onde está este ficheiro)
const pastaImagens = path.join(import.meta.dirname, 'uploads');
const pastaSite = path.join(import.meta.dirname, '..', 'dist');

fs.mkdirSync(pastaImagens, { recursive: true });
fs.chmodSync(pastaImagens, 0o700);

const REDES = ['Instagram', 'YouTube'];
const MAX_LEGENDA = 2200;
const MAX_IMAGEM = 8 * 1024 * 1024;
const MAX_VIDEO = 100 * 1024 * 1024;
const TIPOS_FICHEIRO = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'video/mp4': '.mp4' };

// ---------- Publicações isoladas por utilizador ----------

// No modo de demonstração, a hora passada só marca a publicação como simulada; nada é enviado às redes.
function comEstadoAtual(publicacao) {
  if (modo === 'direto') return publicacao;
  const jaPassou = new Date(publicacao.dataHora) <= new Date();
  return jaPassou ? { ...publicacao, estado: 'simulada' } : publicacao;
}

// Confirma os dados que vêm do site. Devolve uma mensagem de erro, ou null se estiver tudo bem.
function validar(dados) {
  if (!dados || !REDES.includes(dados.rede)) return 'Escolhe a rede: Instagram ou YouTube.';
  if (typeof dados.legenda !== 'string' || dados.legenda.trim() === '') return 'Escreve uma legenda.';
  if (dados.legenda.length > MAX_LEGENDA) return `A legenda pode ter no máximo ${MAX_LEGENDA} caracteres.`;
  if (Number.isNaN(Date.parse(dados.dataHora))) return 'Escolhe uma data e uma hora válidas.';
  if (new Date(dados.dataHora) <= new Date()) return 'A data e a hora têm de estar no futuro.';
  if (dados.tipoMidia !== undefined && !['imagem', 'video'].includes(dados.tipoMidia)) return 'Tipo de ficheiro inválido.';
  if (dados.promoveMarca !== undefined && typeof dados.promoveMarca !== 'boolean') return 'A opção de promoção da marca é inválida.';
  if (dados.parceriaPaga !== undefined && typeof dados.parceriaPaga !== 'boolean') return 'A opção de parceria paga é inválida.';
  if (dados.imagem && !/^\/uploads\/[\w-]+\.(jpg|png|webp|mp4)$/.test(dados.imagem)) return 'Ficheiro inválido.';
  if (dados.imagem && dados.tipoMidia === 'video' && !dados.imagem.endsWith('.mp4')) return 'Os vídeos têm de estar no formato MP4.';
  if (dados.imagem && dados.tipoMidia !== 'video' && dados.imagem.endsWith('.mp4')) return 'Seleciona o tipo de ficheiro vídeo.';
  return null;
}

// ---------- 3. Autenticação ----------

app.use(express.json()); // faz o servidor perceber os dados em JSON que o site envia

const enderecoSite = () => (process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');

app.get('/api/auth/config', (_req, res) => {
  res.json(auth.configuracaoPublica());
});

app.post('/api/auth/register', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const chaveEmail = email.slice(0, 254);
  const configuracaoAuth = auth.configuracaoPublica();
  if (!configuracaoAuth.registoAtivo) {
    const erro = configuracaoAuth.verificacaoEmailObrigatoria
      ? 'O registo ainda não está disponível. O servidor precisa de configurar o envio de email.'
      : 'O registo ainda não está disponível. Configura APP_URL com um endereço HTTPS público.';
    return res.status(503).json({ erro });
  }
  if (
    !auth.permitirTentativa(`${req.ip}:registo`, 8, 60 * 60 * 1000) ||
    !auth.permitirTentativa(`${req.ip}:registo:${chaveEmail}`, 3, 60 * 60 * 1000)
  ) {
    return res.status(429).json({ erro: 'Foram feitas demasiadas tentativas de registo. Tenta novamente mais tarde.' });
  }

  if (!configuracaoAuth.verificacaoEmailObrigatoria) {
    try {
      let utilizador = await auth.criarContaSemVerificacao(email, req.body?.palavraPasse);
      if (!utilizador) {
        const resultado = await auth.autenticarPalavraPasse(email, req.body?.palavraPasse);
        if (!resultado.valido) return res.status(401).json({ erro: 'Email ou palavra-passe incorretos.' });
        utilizador = resultado.utilizador;
      }
      res.setHeader('Set-Cookie', auth.cookieSessao(auth.criarSessao(utilizador.id)));
      return res.status(201).json({ autenticado: true });
    } catch (erro) {
      if (erro.message.startsWith('Introduz') || erro.message.startsWith('A palavra-passe')) {
        return res.status(400).json({ erro: erro.message });
      }
      console.error(`Não consegui criar a conta: ${erro.message}`);
      return res.status(500).json({ erro: 'Não consegui criar a conta. Tenta novamente mais tarde.' });
    }
  }

  let token;
  try {
    token = auth.iniciarRegisto(email);
  } catch (erro) {
    if (erro.message.startsWith('Introduz')) return res.status(400).json({ erro: erro.message });
    console.error(`Não consegui preparar o registo: ${erro.message}`);
    return res.status(500).json({ erro: 'Não consegui preparar o registo. Tenta novamente mais tarde.' });
  }
  if (token) {
    try {
      await mail.enviarVerificacao(email, token);
    } catch (erro) {
      console.error(`Não consegui enviar o email de registo: ${erro.message}`);
      return res.status(503).json({ erro: 'Não consegui enviar o email de confirmação. Tenta novamente mais tarde.' });
    }
  }
  res.status(202).json({ mensagem: 'Se este endereço puder ser registado, receberás um email com os próximos passos.' });
});

app.post('/api/auth/register/complete', async (req, res) => {
  if (!auth.permitirTentativa(`${req.ip}:concluir-registo`, 20, 15 * 60 * 1000)) {
    return res.status(429).json({ erro: 'Foram feitas demasiadas tentativas. Tenta novamente mais tarde.' });
  }
  try {
    const utilizador = await auth.concluirRegisto(req.body?.token, req.body?.palavraPasse);
    if (!utilizador) return res.status(400).json({ erro: 'O link de registo expirou ou já foi usado. Pede um novo email de confirmação.' });
    res.setHeader('Set-Cookie', auth.cookieSessao(auth.criarSessao(utilizador.id)));
    res.status(201).json({ autenticado: true });
  } catch (erro) {
    if (erro.message.startsWith('A palavra-passe')) return res.status(400).json({ erro: erro.message });
    console.error(`Não consegui concluir o registo: ${erro.message}`);
    res.status(500).json({ erro: 'Não consegui ativar a conta. Tenta novamente mais tarde.' });
  }
});

app.get('/api/auth/me', (req, res) => {
  const utilizador = auth.utilizadorDoPedido(req);
  if (!utilizador) return res.status(401).json({ erro: 'Inicia sessão para continuar.' });
  res.json(utilizador);
});

app.post('/api/auth/login', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const chaveEmail = email.slice(0, 254);
  if (
    !auth.permitirTentativa(`${req.ip}:login`, 30, 15 * 60 * 1000) ||
    !auth.permitirTentativa(`${req.ip}:login:${chaveEmail}`, 8, 15 * 60 * 1000)
  ) {
    return res.status(429).json({ erro: 'Demasiadas tentativas. Espera 15 minutos antes de tentar novamente.' });
  }
  const resultado = await auth.autenticarPalavraPasse(email, req.body?.palavraPasse);
  if (resultado.naoVerificado) return res.status(403).json({ erro: 'Confirma o teu email antes de iniciar sessão.' });
  if (!resultado.valido) return res.status(401).json({ erro: 'Email ou palavra-passe incorretos.' });

  res.setHeader('Set-Cookie', auth.cookieSessao(auth.criarSessao(resultado.utilizador.id)));
  res.json({ autenticado: true });
});

app.post('/api/auth/logout', (req, res) => {
  auth.terminarSessao(req);
  res.setHeader('Set-Cookie', auth.cookieSessaoExpirada());
  res.sendStatus(204);
});

app.get('/api/auth/google/start', (_req, res) => {
  try {
    res.redirect(auth.iniciarLoginGoogle());
  } catch (erro) {
    res.status(503).json({ erro: erro.message });
  }
});

app.get('/api/auth/google/callback', async (req, res) => {
  try {
    const utilizador = await auth.concluirLoginGoogle(req.query.code, req.query.state);
    res.setHeader('Set-Cookie', auth.cookieSessao(auth.criarSessao(utilizador.id)));
    res.redirect(enderecoSite());
  } catch (erro) {
    const destino = new URL(enderecoSite());
    destino.searchParams.set('authError', erro.message);
    res.redirect(destino.toString());
  }
});

app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/auth/')) return next();
  const utilizador = auth.utilizadorDoPedido(req);
  if (!utilizador) return res.status(401).json({ erro: 'A tua sessão terminou. Inicia sessão novamente.' });
  req.utilizador = utilizador;
  next();
});

// ---------- 4. Rotas da aplicação ----------

// Diz ao site em que modo estamos (para ele mostrar o aviso certo)
app.get('/api/modo', (req, res) => {
  res.json(modo === 'direto' ? { modo, contas: redes.estadoDasLigacoes(req.utilizador.id), avisos: redes.avisosDeConfiguracao() } : { modo });
});

// Ver todas as publicações
app.get('/api/publicacoes', (req, res) => {
  res.json(store.publicacoesDoUtilizador(req.utilizador.id).map(comEstadoAtual));
});

// Criar uma publicação
app.post('/api/publicacoes', (req, res) => {
  const dados = req.body;
  const erro = validar(dados);
  if (erro) return res.status(400).json({ erro });
  if (dados.imagem && !store.mediaDoUtilizador(path.basename(dados.imagem), req.utilizador.id)) {
    return res.status(400).json({ erro: 'Este ficheiro não pertence à tua conta. Envia-o novamente.' });
  }

  const nova = {
    id: crypto.randomUUID(), // identificador único
    rede: dados.rede,
    legenda: dados.legenda.trim(),
    imagem: dados.imagem || null,
    tipoMidia: dados.tipoMidia || 'imagem',
    promoveMarca: Boolean(dados.promoveMarca),
    parceriaPaga: Boolean(dados.parceriaPaga),
    dataHora: new Date(dados.dataHora).toISOString(),
    estado: 'agendada',
  };

  if (modo === 'direto') {
    // O Instagram e o YouTube têm regras (ficheiro, conta ligada...): melhor saber já do que à hora de publicar.
    const problema = redes.verificarAntes(nova, req.utilizador.id);
    if (problema) return res.status(400).json({ erro: problema });
  }
  store.guardarPublicacao(req.utilizador.id, nova);
  res.status(201).json(nova);
});

// Editar uma publicação (só se ainda não foi publicada)
app.put('/api/publicacoes/:id', (req, res) => {
  const existente = store.publicacaoDoUtilizador(req.utilizador.id, req.params.id);
  if (!existente) return res.status(404).json({ erro: 'Publicação não encontrada.' });
  const estado = comEstadoAtual(existente).estado;
  if (estado === 'publicada') return res.status(409).json({ erro: 'Uma publicação já publicada não pode ser editada.' });
  if (estado === 'a-publicar') return res.status(409).json({ erro: 'Esta publicação está a ser publicada neste momento. Espera uns segundos.' });

  const dados = req.body;
  const erro = validar(dados);
  if (erro) return res.status(400).json({ erro });
  if (dados.imagem && !store.mediaDoUtilizador(path.basename(dados.imagem), req.utilizador.id)) {
    return res.status(400).json({ erro: 'Este ficheiro não pertence à tua conta. Envia-o novamente.' });
  }

  const editada = {
    ...existente,
    rede: dados.rede,
    legenda: dados.legenda.trim(),
    imagem: dados.imagem || null,
    tipoMidia: dados.tipoMidia || existente.tipoMidia || 'imagem',
    promoveMarca: Boolean(dados.promoveMarca),
    parceriaPaga: Boolean(dados.parceriaPaga),
    dataHora: new Date(dados.dataHora).toISOString(),
  };

  if (modo === 'direto') {
    const problema = redes.verificarAntes(editada, req.utilizador.id);
    if (problema) return res.status(400).json({ erro: problema });
    // Uma publicação com erro volta a ficar agendada: é assim que se tenta outra vez.
    Object.assign(editada, { estado: 'agendada', erroMensagem: undefined, tentativas: undefined, proximaTentativa: undefined });
  }
  store.guardarPublicacao(req.utilizador.id, editada);
  res.json(editada);
});

// Eliminar uma publicação (só se ainda não foi publicada)
app.delete('/api/publicacoes/:id', (req, res) => {
  const existente = store.publicacaoDoUtilizador(req.utilizador.id, req.params.id);
  if (!existente) return res.status(404).json({ erro: 'Publicação não encontrada.' });
  const estado = comEstadoAtual(existente).estado;
  if (estado === 'publicada') return res.status(409).json({ erro: 'Uma publicação já publicada não pode ser eliminada.' });
  if (estado === 'a-publicar') return res.status(409).json({ erro: 'Esta publicação está a ser publicada neste momento. Espera uns segundos.' });

  store.eliminarPublicacao(req.utilizador.id, existente.id);
  res.sendStatus(204); // 204 = feito, sem nada para devolver
});

// Receber uma imagem ou vídeo: guardamos com um nome gerado pelo servidor, nunca o nome original.
app.post('/api/imagens', express.raw({ type: Object.keys(TIPOS_FICHEIRO), limit: '100mb' }), (req, res) => {
  const extensao = TIPOS_FICHEIRO[req.headers['content-type']];
  if (!extensao || !Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ erro: 'Escolhe uma imagem JPG, PNG ou WebP, ou um vídeo MP4.' });
  }
  if (extensao !== '.mp4' && req.body.length > MAX_IMAGEM) {
    return res.status(400).json({ erro: 'A imagem é demasiado grande (máximo 8 MB).' });
  }
  if (extensao === '.mp4' && (req.body.length > MAX_VIDEO || req.body.toString('ascii', 4, 8) !== 'ftyp')) {
    return res.status(400).json({ erro: 'O vídeo tem de ser MP4 válido e não pode exceder 100 MB.' });
  }
  // O Instagram só aceita JPEG para imagens; o site converte-as antes de as enviar.
  if (modo === 'direto' && extensao !== '.mp4' && (extensao !== '.jpg' || !redes.eJpeg(req.body))) {
    return res.status(400).json({ erro: 'No modo direto, as imagens têm de ser JPEG. Atualiza a página e tenta outra vez.' });
  }

  const nome = crypto.randomUUID() + extensao;
  fs.writeFileSync(path.join(pastaImagens, nome), req.body);
  store.registarMedia(nome, req.utilizador.id);
  res.status(201).json({ url: `/uploads/${nome}`, tipoMidia: extensao === '.mp4' ? 'video' : 'imagem' });
});

// ---------- 5. Ligar as contas do Instagram e do YouTube (só no modo direto) ----------
// O fluxo: o site leva o browser a /start -> o servidor manda-o para o Instagram/YouTube -> a pessoa aceita ->
// a rede traz o browser de volta a /callback com um código -> o servidor troca-o por tokens e volta ao site.
// Estes dois endereços de retorno (PUBLIC_BASE_URL + /api/connections/instagram/callback, e o do youtube) são os que
// registas no painel de programadores de cada rede (ver README).

const REDE_DO_ENDERECO = { instagram: 'Instagram', youtube: 'YouTube' };

if (modo === 'direto') {
  // Volta ao site com o resultado, que o site mostra num aviso (por exemplo /?ligacao=ok&rede=Instagram).
  const voltarAoSite = (res, resultado, rede, detalhe) => res.redirect('/?' + new URLSearchParams({ ligacao: resultado, rede, ...(detalhe && { detalhe }) }));

  app.get('/api/connections/:rede/start', (req, res) => {
    const rede = REDE_DO_ENDERECO[req.params.rede];
    if (!rede) return res.status(404).json({ erro: 'Rede desconhecida.' });
    try {
      res.redirect(redes.comecarLigacao(rede, req.utilizador.id));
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
      await redes.terminarLigacao(rede, { code: req.query.code, state: req.query.state }, req.utilizador.id);
      voltarAoSite(res, 'ok', rede);
    } catch (erro) {
      console.error(`Não consegui ligar o ${rede}: ${erro.message}`);
      voltarAoSite(res, 'erro', rede, erro instanceof redes.ErroDaRede ? erro.message : 'Ocorreu um erro inesperado ao ligar a conta.');
    }
  });

  app.delete('/api/connections/:rede', async (req, res) => {
    const rede = REDE_DO_ENDERECO[req.params.rede];
    if (!rede) return res.status(404).json({ erro: 'Rede desconhecida.' });
    await redes.desligar(rede, req.utilizador.id);
    res.sendStatus(204);
  });
}

// ---------- 6. Imagens e site ----------

app.use('/uploads', express.static(pastaImagens)); // mostra as imagens guardadas
app.get(['/termos', '/privacidade'], (_req, res) => res.sendFile(path.join(pastaSite, 'index.html')));
app.use(express.static(pastaSite)); // mostra o site (só existe depois de "npm run build")

app.use((erro, _req, res, next) => {
  if (erro.status === 413) return res.status(413).json({ erro: 'O ficheiro excede o limite de 100 MB.' });
  next(erro);
});

// ---------- 7. Publicar à hora marcada (só no modo direto) ----------
// O Instagram e o YouTube não sabem agendar. Por isso o servidor vê de 30 em 30 segundos se alguma publicação já chegou
// à hora e, se sim, publica-a. Os estados por onde uma publicação passa:
//   agendada -> a-publicar -> publicada     deu certo
//                          -> erro          a rede recusou (ou não se sabe se saiu): a mensagem diz o que fazer
//   agendada -> agendada                    falha passageira (por exemplo, sem internet): tenta outra vez passado 1 minuto,
//                                           no máximo 3 vezes
// Para nunca publicar duas vezes, o estado "a-publicar" é guardado ANTES de falar com a rede, e uma publicação que
// ficou "a-publicar" porque o servidor foi desligado nunca é repetida sozinha.

const ATRASO_MAXIMO = 60 * 60 * 1000; // se o servidor esteve desligado, uma publicação com mais de 1 hora de atraso não sai de surpresa
const MAX_TENTATIVAS = 3;

async function publicarPublicacao(userId, id) {
  const p = store.publicacaoDoUtilizador(userId, id);
  if (!p || p.estado !== 'agendada' || new Date(p.dataHora) > new Date()) return; // mudou entretanto (foi editada ou apagada)

  if (Date.now() - new Date(p.dataHora) > ATRASO_MAXIMO && !p.tentativas) {
    store.guardarPublicacao(userId, { ...p, estado: 'erro', erroMensagem: 'O servidor esteve desligado à hora marcada e já passou mais de 1 hora, por isso não foi publicada. Escolhe uma hora nova.' });
    return;
  }

  store.guardarPublicacao(userId, { ...p, estado: 'a-publicar' });
  try {
    const { link } = await redes.publicar(p, userId);
    store.guardarPublicacao(userId, { ...p, estado: 'publicada', link: link || undefined, erroMensagem: undefined, tentativas: undefined, proximaTentativa: undefined });
  } catch (erro) {
    const conhecido = erro instanceof redes.ErroDaRede;
    const mensagem = conhecido ? erro.message : 'Ocorreu um erro inesperado ao publicar. Vê o terminal do servidor.';
    if (!conhecido) console.error(erro);
    console.error(`A publicação de ${p.rede} marcada para ${p.dataHora} falhou: ${mensagem}`);

    const tentativas = (p.tentativas || 0) + 1;
    if (erro.temporario && tentativas < MAX_TENTATIVAS) {
      store.guardarPublicacao(userId, { ...p, estado: 'agendada', tentativas, proximaTentativa: new Date(Date.now() + 60_000).toISOString() });
    } else {
      store.guardarPublicacao(userId, { ...p, estado: 'erro', erroMensagem: mensagem, tentativas: undefined, proximaTentativa: undefined });
    }
  }
}

let aVerificar = false;

async function verificarPublicacoes() {
  if (aVerificar) return; // a volta anterior ainda não acabou
  aVerificar = true;
  try {
    for (const { userId, publicacao: p } of store.publicacoesDoAgendador()) {
      const jaChegouAHora = p.estado === 'agendada' && new Date(p.dataHora) <= new Date();
      const aEsperarPelaNovaTentativa = p.proximaTentativa && new Date(p.proximaTentativa) > new Date();
      if (jaChegouAHora && !aEsperarPelaNovaTentativa) await publicarPublicacao(userId, p.id);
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
    console.log('Modo direto: as publicações vão para o Instagram/YouTube a sério, à hora marcada.');
    for (const aviso of redes.avisosDeConfiguracao()) console.warn(`Aviso: ${aviso}`);

    // Uma publicação que ficou "a-publicar" é de quando o servidor foi desligado a meio: não se sabe se saiu.
    for (const { userId, publicacao: p } of store.publicacoesDoAgendador().filter(({ publicacao }) => publicacao.estado === 'a-publicar')) {
      store.guardarPublicacao(userId, { ...p, estado: 'erro', erroMensagem: 'O servidor foi desligado enquanto publicava. A publicação pode ter saído: confirma na app antes de agendares outra vez.' });
    }

    setInterval(verificarPublicacoes, Number(process.env.AGENDADOR_MS) || 30_000); // (AGENDADOR_MS só serve para testes)
    redes.manterLigacoes(); // renova os tokens que estejam quase a caducar, agora e de 6 em 6 horas
    setInterval(redes.manterLigacoes, 6 * 60 * 60 * 1000);
    verificarPublicacoes();
  }
});
