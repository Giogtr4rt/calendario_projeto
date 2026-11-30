import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const pastaTemporaria = fs.mkdtempSync(path.join(os.tmpdir(), 'social-planner-test-'));
process.env.DATABASE_PATH = path.join(pastaTemporaria, 'test.sqlite');
process.env.SMTP_HOST = 'smtp.example.test';
process.env.MAIL_FROM = 'planner@example.test';
process.env.EMAIL_VERIFICATION_REQUIRED = 'true';
process.env.APP_URL = 'http://localhost:5173';
process.env.PUBLIC_BASE_URL = 'https://planner.example.test';
process.env.META_APP_ID = 'test-meta-app-id';
process.env.META_APP_SECRET = 'test-meta-app-secret';
process.env.INSTAGRAM_UNIFIED_CONFIG_ID = 'test-instagram-config-id';
process.env.INSTAGRAM_APP_ID = '';
process.env.INSTAGRAM_APP_SECRET = '';
process.env.GOOGLE_CLIENT_ID = '';
process.env.GOOGLE_CLIENT_SECRET = '';
process.env.GOOGLE_REDIRECT_URI = '';

const auth = await import('./auth.js');
const { cifrarDados, db, decifrarDados } = await import('./db.js');
const store = await import('./store.js');
const redes = await import('./redes.js');

after(() => {
    db.close();
    fs.rmSync(pastaTemporaria, { recursive: true, force: true });
});

test('registo só cria a conta depois de abrir o link e definir palavra-passe', async () => {
    const token = auth.iniciarRegisto('Pessoa@Example.test');
    assert.equal(typeof token, 'string');
    assert.deepEqual(await auth.autenticarPalavraPasse('pessoa@example.test', 'senha-segura-123456'), { valido: false });

    const utilizador = await auth.concluirRegisto(token, 'senha-segura-123456');
    assert.equal(utilizador.email, 'pessoa@example.test');
    assert.ok(utilizador.verifiedAt);
    const autenticacao = await auth.autenticarPalavraPasse('PESSOA@example.test', 'senha-segura-123456');
    assert.equal(autenticacao.valido, true);
    assert.equal(autenticacao.utilizador.id, utilizador.id);
    assert.equal(autenticacao.utilizador.email, utilizador.email);
    assert.deepEqual(await auth.autenticarPalavraPasse('pessoa@example.test', 'senha-errada-12345'), { valido: false });
    assert.equal(auth.iniciarRegisto('pessoa@example.test'), null);
});

test('permite criar conta e entrar sem email quando a verificação está desativada', async () => {
    const anteriores = {
        EMAIL_VERIFICATION_REQUIRED: process.env.EMAIL_VERIFICATION_REQUIRED,
        SMTP_HOST: process.env.SMTP_HOST,
        MAIL_FROM: process.env.MAIL_FROM,
    };
    process.env.EMAIL_VERIFICATION_REQUIRED = 'false';
    process.env.SMTP_HOST = '';
    process.env.MAIL_FROM = '';

    try {
        assert.equal(auth.configuracaoPublica().registoAtivo, true);
        assert.equal(auth.configuracaoPublica().verificacaoEmailObrigatoria, false);
        await assert.rejects(() => auth.criarContaSemVerificacao('direto@example.test', 'curta'), /16/);

        const tokenPendente = auth.iniciarRegisto('direto@example.test');
        const utilizador = await auth.criarContaSemVerificacao('Direto@Example.test', 'senha-segura-123456');
        assert.equal(utilizador.email, 'direto@example.test');
        assert.ok(utilizador.verifiedAt);
        assert.equal(db.prepare('SELECT 1 FROM pending_registrations WHERE email = ?').get(utilizador.email), undefined);
        assert.equal((await auth.autenticarPalavraPasse(utilizador.email, 'senha-segura-123456')).valido, true);
        assert.equal(await auth.criarContaSemVerificacao(utilizador.email, 'outra-senha-segura-123'), null);
        assert.equal(typeof tokenPendente, 'string');
    } finally {
        process.env.EMAIL_VERIFICATION_REQUIRED = anteriores.EMAIL_VERIFICATION_REQUIRED;
        process.env.SMTP_HOST = anteriores.SMTP_HOST;
        process.env.MAIL_FROM = anteriores.MAIL_FROM;
    }
});

test('recusa palavras-passe curtas e links expirados ou já usados', async () => {
    const token = auth.iniciarRegisto('outra@example.test');
    await assert.rejects(() => auth.concluirRegisto(token, 'curta'), /16/);
    db.prepare('UPDATE pending_registrations SET expires_at = 0 WHERE email = ?').run('outra@example.test');
    assert.equal(await auth.concluirRegisto(token, 'senha-segura-123456'), null);
    assert.equal(await auth.concluirRegisto('token-invalido', 'senha-segura-123456'), null);
});

test('guarda sessões persistentes e termina a sessão no logout', async () => {
    const utilizador = await auth.concluirRegisto(auth.iniciarRegisto('sessao@example.test'), 'senha-segura-123456');
    const token = auth.criarSessao(utilizador.id);
    const req = { headers: { cookie: `social_planner_session=${token}` } };
    assert.deepEqual(auth.utilizadorDoPedido(req), utilizador);
    assert.match(auth.cookieSessao(token), /HttpOnly; SameSite=Lax/);
    auth.terminarSessao(req);
    assert.equal(auth.utilizadorDoPedido(req), null);
});

test('separa publicações entre utilizadores', async () => {
    const primeiro = await auth.concluirRegisto(auth.iniciarRegisto('primeiro@example.test'), 'senha-segura-123456');
    const segundo = await auth.concluirRegisto(auth.iniciarRegisto('segundo@example.test'), 'senha-segura-123456');
    const publicacao = {
        id: 'post-primeiro',
        rede: 'Instagram',
        legenda: 'privada',
        imagem: null,
        dataHora: new Date(Date.now() + 60_000).toISOString(),
        estado: 'agendada',
    };
    store.guardarPublicacao(primeiro.id, publicacao);
    assert.deepEqual(store.publicacoesDoUtilizador(primeiro.id), [publicacao]);
    assert.deepEqual(store.publicacoesDoUtilizador(segundo.id), []);
    assert.equal(store.publicacaoDoUtilizador(segundo.id, publicacao.id), null);
});

test('aplica limites por chave de tentativa', () => {
    assert.equal(auth.permitirTentativa('limite-teste', 2, 60_000), true);
    assert.equal(auth.permitirTentativa('limite-teste', 2, 60_000), true);
    assert.equal(auth.permitirTentativa('limite-teste', 2, 60_000), false);
});

test('cifra tokens sociais antes de os guardar na base de dados', () => {
    const segredo = JSON.stringify({ token: 'token-social-secreto' });
    const cifrado = cifrarDados(segredo);
    assert.equal(cifrado.includes('token-social-secreto'), false);
    assert.equal(decifrarDados(cifrado), segredo);
});

test('liga Instagram pelo Unified Login e guarda o token e a conta partilhada', async () => {
    const utilizador = await auth.concluirRegisto(auth.iniciarRegisto('unified@example.test'), 'senha-segura-123456');
    const urlLogin = new URL(redes.comecarLigacao('Instagram', utilizador.id));
    const state = urlLogin.searchParams.get('state');
    const pedidos = [];
    const fetchOriginal = globalThis.fetch;

    assert.equal(urlLogin.origin, 'https://www.facebook.com');
    assert.equal(urlLogin.searchParams.get('client_id'), 'test-meta-app-id');
    assert.equal(urlLogin.searchParams.get('config_id'), 'test-instagram-config-id');
    assert.equal(urlLogin.searchParams.get('redirect_uri'), 'https://planner.example.test/api/connections/instagram/callback');
    assert.equal(urlLogin.searchParams.get('override_default_response_type'), 'true');

    globalThis.fetch = async (input) => {
        const url = new URL(input);
        pedidos.push(url);
        let body;
        if (url.pathname.endsWith('/oauth/access_token')) body = { access_token: 'unified-access-token' };
        else if (url.pathname.endsWith('/me/assigned_instagram_accounts')) body = { data: [{ id: 'ig-account-7', username: 'test_creator' }] };
        else if (url.pathname.endsWith('/me')) body = { client_business_id: 'business-9' };
        else throw new Error(`Pedido inesperado: ${url.pathname}`);
        return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };

    try {
        await redes.terminarLigacao('Instagram', { code: 'authorization-code', state }, utilizador.id);
    } finally {
        globalThis.fetch = fetchOriginal;
    }

    assert.equal(pedidos.length, 3);
    assert.equal(pedidos[0].searchParams.get('client_secret'), 'test-meta-app-secret');
    assert.equal(pedidos[0].searchParams.get('redirect_uri'), 'https://planner.example.test/api/connections/instagram/callback');
    assert.equal(pedidos[2].pathname.endsWith('/me/assigned_instagram_accounts'), true);

    const row = db.prepare('SELECT data FROM social_connections WHERE user_id = ? AND network = ?').get(utilizador.id, 'Instagram');
    const ligacao = JSON.parse(decifrarDados(row.data));
    assert.equal(ligacao.idConta, 'ig-account-7');
    assert.equal(ligacao.nome, '@test_creator');
    assert.equal(ligacao.businessId, 'business-9');
    assert.equal(ligacao.configId, 'test-instagram-config-id');
    assert.equal(ligacao.token, 'unified-access-token');
    assert.equal(ligacao.expira, null);
});

test('mantém as ligações sociais privadas por utilizador', async () => {
    const ana = await auth.concluirRegisto(auth.iniciarRegisto('ana-redes@example.test'), 'senha-segura-123456');
    const bruno = await auth.concluirRegisto(auth.iniciarRegisto('bruno-redes@example.test'), 'senha-segura-123456');
    db.prepare('INSERT INTO social_connections (user_id, network, data) VALUES (?, ?, ?)')
        .run(ana.id, 'Instagram', cifrarDados(JSON.stringify({ idConta: '1', nome: '@ana', token: 'token-ana' })));

    assert.equal(redes.estadoDasLigacoes(ana.id).Instagram.ligada, true);
    assert.equal(redes.estadoDasLigacoes(ana.id).Instagram.nome, '@ana');
    assert.equal(redes.estadoDasLigacoes(bruno.id).Instagram.ligada, false);
});
