import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

if (fs.existsSync(path.resolve('.env'))) process.loadEnvFile(path.resolve('.env'));

const caminho = process.env.DATABASE_PATH || path.join(import.meta.dirname, 'data', 'social-planner.sqlite');
if (caminho !== ':memory:') {
  fs.mkdirSync(path.dirname(caminho), { recursive: true, mode: 0o700 });
  fs.chmodSync(path.dirname(caminho), 0o700);
}

export const db = new DatabaseSync(caminho);
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  PRAGMA secure_delete = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    verified_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);

  CREATE TABLE IF NOT EXISTS pending_registrations (
    email TEXT PRIMARY KEY COLLATE NOCASE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    status TEXT NOT NULL,
    publish_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS posts_owner ON posts(user_id, publish_at);
  CREATE INDEX IF NOT EXISTS posts_scheduler ON posts(status, publish_at);

  CREATE TABLE IF NOT EXISTS social_connections (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    network TEXT NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (user_id, network)
  );

  CREATE TABLE IF NOT EXISTS media (
    filename TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL
  );
`);

try {
  fs.chmodSync(caminho, 0o600);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

function chaveDeCifra() {
  if (process.env.DATA_ENCRYPTION_KEY) {
    const chave = Buffer.from(process.env.DATA_ENCRYPTION_KEY, 'base64');
    if (chave.length !== 32) throw new Error('DATA_ENCRYPTION_KEY tem de ser uma chave Base64 de 32 bytes.');
    return chave;
  }
  if (caminho === ':memory:') return crypto.randomBytes(32);

  const ficheiroChave = path.join(path.dirname(caminho), '.social-token-key');
  try {
    const existente = fs.readFileSync(ficheiroChave);
    if (existente.length !== 32) throw new Error('A chave local de cifragem está inválida.');
    fs.chmodSync(ficheiroChave, 0o600);
    return existente;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const nova = crypto.randomBytes(32);
    fs.writeFileSync(ficheiroChave, nova, { flag: 'wx', mode: 0o600 });
    return nova;
  }
}

const chaveTokens = chaveDeCifra();

export function cifrarDados(valor) {
  const iv = crypto.randomBytes(12);
  const cifra = crypto.createCipheriv('aes-256-gcm', chaveTokens, iv);
  const cifrado = Buffer.concat([cifra.update(valor, 'utf8'), cifra.final()]);
  return `v1:${iv.toString('base64url')}:${cifra.getAuthTag().toString('base64url')}:${cifrado.toString('base64url')}`;
}

export function decifrarDados(valor) {
  const [versao, ivBase64, tagBase64, cifradoBase64] = valor.split(':');
  if (versao !== 'v1' || !ivBase64 || !tagBase64 || !cifradoBase64) throw new Error('Os dados cifrados da ligação estão inválidos.');
  const decifra = crypto.createDecipheriv('aes-256-gcm', chaveTokens, Buffer.from(ivBase64, 'base64url'));
  decifra.setAuthTag(Buffer.from(tagBase64, 'base64url'));
  return Buffer.concat([decifra.update(Buffer.from(cifradoBase64, 'base64url')), decifra.final()]).toString('utf8');
}

export function getUserById(id) {
  return db.prepare('SELECT id, email, verified_at AS verifiedAt FROM users WHERE id = ?').get(id) || null;
}
