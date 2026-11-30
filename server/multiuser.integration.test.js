import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

const pastaTemporaria = fs.mkdtempSync(path.join(os.tmpdir(), 'social-planner-api-test-'));
process.env.DATABASE_PATH = path.join(pastaTemporaria, 'app.sqlite');
process.env.EMAIL_VERIFICATION_REQUIRED = 'true';

const auth = await import('./auth.js');
const { db } = await import('./db.js');
const store = await import('./store.js');

after(() => {
    db.close();
    fs.rmSync(pastaTemporaria, { recursive: true, force: true });
});

async function portaLivre() {
    const servidor = net.createServer();
    await new Promise((resolver) => servidor.listen(0, '127.0.0.1', resolver));
    const { port } = servidor.address();
    await new Promise((resolver, rejeitar) => servidor.close((erro) => (erro ? rejeitar(erro) : resolver())));
    return port;
}

async function entrar(base, email, palavraPasse) {
    const resposta = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, palavraPasse }),
    });
    assert.equal(resposta.status, 200);
    return resposta.headers.get('set-cookie').split(';')[0];
}

test('a API isola calendários e só autoriza recursos do próprio utilizador', async () => {
    const primeiroEmail = 'ana@example.test';
    const segundoEmail = 'bruno@example.test';
    const palavraPasse = 'palavra-passe-unica-123';
    const ana = await auth.concluirRegisto(auth.iniciarRegisto(primeiroEmail), palavraPasse);
    await auth.concluirRegisto(auth.iniciarRegisto(segundoEmail), palavraPasse);
    store.guardarPublicacao(ana.id, {
        id: 'publicacao-simulada',
        rede: 'Instagram',
        legenda: 'Publicação de teste',
        dataHora: new Date(Date.now() - 60_000).toISOString(),
        estado: 'agendada',
    });

    const port = await portaLivre();
    const base = `http://127.0.0.1:${port}`;
    const servidor = spawn(process.execPath, ['server/index.js'], {
        cwd: path.resolve('.'),
        env: {
            ...process.env,
            PORT: String(port),
            APP_URL: base,
            NODE_ENV: 'development',
            EMAIL_VERIFICATION_REQUIRED: 'false',
            SMTP_HOST: '',
            MAIL_FROM: '',
            META_APP_ID: '',
            META_APP_SECRET: '',
            INSTAGRAM_UNIFIED_CONFIG_ID: '',
            INSTAGRAM_APP_ID: '',
            INSTAGRAM_APP_SECRET: '',
            TIKTOK_CLIENT_KEY: '',
            TIKTOK_CLIENT_SECRET: '',
            SWONKIE_API_ID: '',
            SWONKIE_API_KEY: '',
        },
        stdio: 'ignore',
    });

    try {
        let disponivel = false;
        for (let tentativa = 0; tentativa < 50; tentativa += 1) {
            try {
                const resposta = await fetch(`${base}/api/auth/config`);
                if (resposta.ok) {
                    disponivel = true;
                    break;
                }
            } catch {
                await new Promise((resolver) => setTimeout(resolver, 100));
            }
        }
        assert.equal(disponivel, true, 'o servidor de teste arrancou');

        const registo = await fetch(`${base}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'carla@example.test', palavraPasse: 'senha-segura-123456' }),
        });
        assert.equal(registo.status, 201);
        const cookieCarla = registo.headers.get('set-cookie').split(';')[0];
        const sessaoCarla = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookieCarla } }).then((resposta) => resposta.json());
        assert.equal(sessaoCarla.email, 'carla@example.test');
        assert.match(await entrar(base, 'carla@example.test', 'senha-segura-123456'), /^social_planner_session=/);

        const cookieAna = await entrar(base, primeiroEmail, palavraPasse);
        const cookieBruno = await entrar(base, segundoEmail, palavraPasse);
        const config = await fetch(`${base}/api/auth/config`).then((resposta) => resposta.json());
        assert.equal(config.registoAtivo, true);
        assert.equal(config.verificacaoEmailObrigatoria, false);
        const calendarioAnaAntes = await fetch(`${base}/api/publicacoes`, { headers: { Cookie: cookieAna } }).then((resposta) => resposta.json());
        assert.equal(calendarioAnaAntes.find((item) => item.id === 'publicacao-simulada').estado, 'simulada');

        const criar = await fetch(`${base}/api/publicacoes`, {
            method: 'POST',
            headers: { Cookie: cookieAna, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                rede: 'Instagram',
                legenda: 'Conteúdo privado da Ana',
                dataHora: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            }),
        });
        assert.equal(criar.status, 201);
        const publicacao = await criar.json();

        const calendarioAna = await fetch(`${base}/api/publicacoes`, { headers: { Cookie: cookieAna } }).then((resposta) => resposta.json());
        const calendarioBruno = await fetch(`${base}/api/publicacoes`, { headers: { Cookie: cookieBruno } }).then((resposta) => resposta.json());
        assert.equal(calendarioAna.some((item) => item.id === publicacao.id), true);
        assert.equal(calendarioBruno.some((item) => item.id === publicacao.id), false);

        const envio = await fetch(`${base}/api/imagens`, {
            method: 'POST',
            headers: { Cookie: cookieAna, 'Content-Type': 'video/mp4' },
            body: Buffer.from('0000ftypvideo-data'),
        });
        assert.equal(envio.status, 201);
        const media = await envio.json();
        const usarMediaAlheia = await fetch(`${base}/api/publicacoes`, {
            method: 'POST',
            headers: { Cookie: cookieBruno, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                rede: 'Instagram',
                legenda: 'Tentativa de usar media alheia',
                imagem: media.url,
                tipoMidia: 'video',
                dataHora: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            }),
        });
        assert.equal(usarMediaAlheia.status, 400);

        const tentarEditar = await fetch(`${base}/api/publicacoes/${publicacao.id}`, {
            method: 'PUT',
            headers: { Cookie: cookieBruno, 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
        });
        assert.equal(tentarEditar.status, 404);
    } finally {
        if (servidor.exitCode === null) {
            const terminou = once(servidor, 'exit');
            servidor.kill('SIGTERM');
            await terminou;
        }
    }
});
