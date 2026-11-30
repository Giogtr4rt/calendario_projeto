import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { db, getUserById } from './db.js';

const scrypt = promisify(crypto.scrypt);
const DURACAO_SESSAO = 7 * 24 * 60 * 60 * 1000;
const DURACAO_VERIFICACAO = 60 * 60 * 1000;
const DURACAO_ESTADO_GOOGLE = 10 * 60 * 1000;
const COOKIE_SESSAO = 'social_planner_session';
const tentativas = new Map();
const estadosGoogle = new Map();
const saltDummy = Buffer.alloc(16, 7);
const hashDummy = crypto.scryptSync('palavra-passe-invalida', saltDummy, 64);

function hash(valor) {
    return crypto.createHash('sha256').update(valor).digest();
}

function compararSeguro(a, b) {
    const esquerda = Buffer.from(a);
    const direita = Buffer.from(b);
    return esquerda.length === direita.length && crypto.timingSafeEqual(esquerda, direita);
}

function normalizarEmail(email) {
    return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function emailValido(email) {
    return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function configuracaoGoogle() {
    return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REDIRECT_URI);
}

function verificacaoEmailObrigatoria() {
    return process.env.EMAIL_VERIFICATION_REQUIRED?.toLowerCase() !== 'false';
}

function appUrlSeguro() {
    try {
        const appUrl = new URL(process.env.APP_URL || 'http://localhost:5173');
        return appUrl.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(appUrl.hostname);
    } catch {
        return false;
    }
}

export function configuracaoPublica() {
    const verificacaoObrigatoria = verificacaoEmailObrigatoria();
    return {
        registoAtivo: appUrlSeguro() && (!verificacaoObrigatoria || Boolean(process.env.SMTP_HOST && process.env.MAIL_FROM)),
        verificacaoEmailObrigatoria: verificacaoObrigatoria,
        googleAtivo: configuracaoGoogle(),
    };
}

export function permitirTentativa(chave, limite, janela) {
    const agora = Date.now();
    for (const [antiga, registo] of tentativas) {
        if (registo.expiraEm <= agora) tentativas.delete(antiga);
    }
    const atual = tentativas.get(chave);
    if (atual && atual.expiraEm > agora && atual.quantidade >= limite) return false;
    if (!atual && tentativas.size >= 20_000) return false;
    tentativas.set(chave, {
        quantidade: atual && atual.expiraEm > agora ? atual.quantidade + 1 : 1,
        expiraEm: atual && atual.expiraEm > agora ? atual.expiraEm : agora + janela,
    });
    return true;
}

function senhaSegura(palavraPasse) {
    return typeof palavraPasse === 'string' && palavraPasse.length >= 16 && palavraPasse.length <= 1024;
}

export function iniciarRegisto(emailRecebido) {
    const email = normalizarEmail(emailRecebido);
    if (!emailValido(email)) throw new Error('Introduz um endereço de email válido.');
    db.prepare('DELETE FROM pending_registrations WHERE expires_at <= ?').run(Date.now());
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return null;
    const token = crypto.randomBytes(32).toString('base64url');
    db.prepare(`
      INSERT INTO pending_registrations (email, token_hash, expires_at) VALUES (?, ?, ?)
      ON CONFLICT(email) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at
    `).run(email, hash(token).toString('hex'), Date.now() + DURACAO_VERIFICACAO);
    return token;
}

export async function concluirRegisto(token, palavraPasse) {
    if (!senhaSegura(palavraPasse)) throw new Error('A palavra-passe deve ter entre 16 e 1024 caracteres.');
    if (typeof token !== 'string' || token.length > 200) return null;
    const chave = hash(token).toString('hex');
    const registo = db.prepare('SELECT email, expires_at AS expiresAt FROM pending_registrations WHERE token_hash = ?').get(chave);
    if (!registo || registo.expiresAt <= Date.now()) {
        db.prepare('DELETE FROM pending_registrations WHERE token_hash = ?').run(chave);
        return null;
    }

    const sal = crypto.randomBytes(16);
    const passwordHash = await scrypt(palavraPasse, sal, 64);
    const id = crypto.randomUUID();
    const agora = new Date().toISOString();
    db.exec('BEGIN');
    try {
        const aindaPendente = db.prepare('SELECT email, expires_at AS expiresAt FROM pending_registrations WHERE token_hash = ?').get(chave);
        if (!aindaPendente || aindaPendente.expiresAt <= Date.now()) {
            db.exec('ROLLBACK');
            return null;
        }
        db.prepare('INSERT INTO users (id, email, password_salt, password_hash, verified_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
            .run(id, aindaPendente.email, sal.toString('hex'), passwordHash.toString('hex'), agora, agora);
        db.prepare('DELETE FROM pending_registrations WHERE email = ?').run(aindaPendente.email);
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        if (error.code === 'ERR_SQLITE_ERROR' && /UNIQUE constraint failed: users\.email/i.test(error.message)) return null;
        throw error;
    }
    return getUserById(id);
}

export async function criarContaSemVerificacao(emailRecebido, palavraPasse) {
    const email = normalizarEmail(emailRecebido);
    if (!emailValido(email)) throw new Error('Introduz um endereço de email válido.');
    if (!senhaSegura(palavraPasse)) throw new Error('A palavra-passe deve ter entre 16 e 1024 caracteres.');
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return null;

    const sal = crypto.randomBytes(16);
    const passwordHash = await scrypt(palavraPasse, sal, 64);
    const id = crypto.randomUUID();
    const agora = new Date().toISOString();
    db.exec('BEGIN');
    try {
        if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
            db.exec('ROLLBACK');
            return null;
        }
        db.prepare('INSERT INTO users (id, email, password_salt, password_hash, verified_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
            .run(id, email, sal.toString('hex'), passwordHash.toString('hex'), agora, agora);
        db.prepare('DELETE FROM pending_registrations WHERE email = ?').run(email);
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        if (error.code === 'ERR_SQLITE_ERROR' && /UNIQUE constraint failed: users\.email/i.test(error.message)) return null;
        throw error;
    }
    return getUserById(id);
}

export async function autenticarPalavraPasse(emailRecebido, palavraPasse) {
    const email = normalizarEmail(emailRecebido);
    if (typeof palavraPasse !== 'string' || palavraPasse.length > 1024) {
        await scrypt('palavra-passe-invalida', saltDummy, 64);
        return { valido: false };
    }
    const user = emailValido(email)
        ? db.prepare('SELECT id, email, password_salt AS salt, password_hash AS passwordHash, verified_at AS verifiedAt FROM users WHERE email = ?').get(email)
        : null;
    const sal = user ? Buffer.from(user.salt, 'hex') : saltDummy;
    const esperado = user ? Buffer.from(user.passwordHash, 'hex') : hashDummy;
    const recebido = await scrypt(typeof palavraPasse === 'string' ? palavraPasse : '', sal, 64);
    if (!compararSeguro(recebido, esperado)) return { valido: false };
    if (verificacaoEmailObrigatoria() && !user.verifiedAt) return { valido: false, naoVerificado: true };
    return { valido: true, utilizador: { id: user.id, email: user.email, verifiedAt: user.verifiedAt } };
}

export function autenticarGoogle(emailRecebido) {
    const email = normalizarEmail(emailRecebido);
    if (!emailValido(email)) throw new Error('A conta Google não devolveu um email válido.');
    let user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    const verifiedAt = new Date().toISOString();
    if (user) {
        db.prepare('UPDATE users SET verified_at = COALESCE(verified_at, ?) WHERE id = ?').run(verifiedAt, user.id);
        db.prepare('DELETE FROM pending_registrations WHERE email = ?').run(email);
        return getUserById(user.id);
    }

    const id = crypto.randomUUID();
    const sal = crypto.randomBytes(16);
    const passwordHash = crypto.scryptSync(crypto.randomBytes(32), sal, 64);
    db.prepare('INSERT INTO users (id, email, password_salt, password_hash, verified_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, email, sal.toString('hex'), passwordHash.toString('hex'), verifiedAt, verifiedAt);
    db.prepare('DELETE FROM pending_registrations WHERE email = ?').run(email);
    return getUserById(id);
}

export function criarSessao(userId) {
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
    const token = crypto.randomBytes(32).toString('base64url');
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
        .run(hash(token).toString('hex'), userId, Date.now() + DURACAO_SESSAO);
    return token;
}

function tokenDoPedido(req) {
    const cookies = (req.headers.cookie || '').split(';');
    for (const cookie of cookies) {
        const separador = cookie.indexOf('=');
        if (separador < 0 || cookie.slice(0, separador).trim() !== COOKIE_SESSAO) continue;
        try {
            return decodeURIComponent(cookie.slice(separador + 1).trim());
        } catch {
            return '';
        }
    }
    return '';
}

export function utilizadorDoPedido(req) {
    const token = tokenDoPedido(req);
    if (!token) return null;
    const chave = hash(token).toString('hex');
    const sessao = db.prepare('SELECT user_id AS userId, expires_at AS expiresAt FROM sessions WHERE token_hash = ?').get(chave);
    if (!sessao || sessao.expiresAt <= Date.now()) {
        db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(chave);
        return null;
    }
    return getUserById(sessao.userId);
}

export function terminarSessao(req) {
    const token = tokenDoPedido(req);
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash(token).toString('hex'));
}

export function cookieSessao(token) {
    const seguro = process.env.APP_URL?.toLowerCase().startsWith('https://') ? '; Secure' : '';
    return `${COOKIE_SESSAO}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DURACAO_SESSAO / 1000}${seguro}`;
}

export function cookieSessaoExpirada() {
    const seguro = process.env.APP_URL?.toLowerCase().startsWith('https://') ? '; Secure' : '';
    return `${COOKIE_SESSAO}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${seguro}`;
}

export function iniciarLoginGoogle() {
    if (!configuracaoGoogle()) throw new Error('O início de sessão Google não está configurado.');
    const state = crypto.randomBytes(32).toString('base64url');
    for (const [antigo, expiraEm] of estadosGoogle) if (expiraEm <= Date.now()) estadosGoogle.delete(antigo);
    estadosGoogle.set(state, Date.now() + DURACAO_ESTADO_GOOGLE);

    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', process.env.GOOGLE_CLIENT_ID);
    url.searchParams.set('redirect_uri', process.env.GOOGLE_REDIRECT_URI);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email');
    url.searchParams.set('state', state);
    url.searchParams.set('prompt', 'select_account');
    return url.toString();
}

export async function concluirLoginGoogle(code, state) {
    const expiraEm = estadosGoogle.get(state);
    estadosGoogle.delete(state);
    if (!expiraEm || expiraEm <= Date.now() || typeof code !== 'string' || code.length > 2048) {
        throw new Error('O pedido Google expirou. Tenta iniciar sessão outra vez.');
    }

    const corpo = new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: process.env.GOOGLE_REDIRECT_URI,
        grant_type: 'authorization_code',
    });

    let resposta;
    try {
        resposta = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: corpo,
            signal: AbortSignal.timeout(10_000),
        });
    } catch {
        throw new Error('Não consegui contactar o Google. Tenta novamente.');
    }
    if (!resposta.ok) throw new Error('O Google recusou o início de sessão. Confirma a configuração OAuth.');
    const tokens = await resposta.json();
    if (typeof tokens.id_token !== 'string') throw new Error('O Google não devolveu uma identidade válida.');

    let identidade;
    try {
        const verificada = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokens.id_token)}`, {
            signal: AbortSignal.timeout(10_000),
        });
        if (!verificada.ok) throw new Error();
        identidade = await verificada.json();
    } catch {
        throw new Error('Não consegui validar a identidade Google. Tenta novamente.');
    }

    const email = normalizarEmail(identidade.email);
    const emissorValido = ['accounts.google.com', 'https://accounts.google.com'].includes(identidade.iss);
    const emailVerificado = identidade.email_verified === true || identidade.email_verified === 'true';
    const tokenValido =
        identidade.aud === process.env.GOOGLE_CLIENT_ID &&
        Number(identidade.exp) * 1000 > Date.now() &&
        emissorValido &&
        emailVerificado &&
        emailValido(email);

    if (!tokenValido) throw new Error('Não foi possível confirmar o endereço de email da conta Google.');
    return autenticarGoogle(email);
}
