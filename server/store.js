import { db } from './db.js';

export function publicacoesDoUtilizador(userId) {
    return db.prepare('SELECT data FROM posts WHERE user_id = ? ORDER BY publish_at').all(userId).map(({ data }) => JSON.parse(data));
}

export function publicacaoDoUtilizador(userId, id) {
    const row = db.prepare('SELECT data FROM posts WHERE user_id = ? AND id = ?').get(userId, id);
    return row ? JSON.parse(row.data) : null;
}

export function guardarPublicacao(userId, publicacao) {
    db.prepare(`
      INSERT INTO posts (id, user_id, data, status, publish_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, status = excluded.status, publish_at = excluded.publish_at
      WHERE posts.user_id = excluded.user_id
    `).run(publicacao.id, userId, JSON.stringify(publicacao), publicacao.estado, publicacao.dataHora);
}

export function eliminarPublicacao(userId, id) {
    return db.prepare('DELETE FROM posts WHERE user_id = ? AND id = ?').run(userId, id).changes > 0;
}

export function publicacoesDoAgendador() {
    return db.prepare("SELECT user_id AS userId, data FROM posts WHERE status IN ('agendada', 'a-publicar') ORDER BY publish_at")
        .all()
        .map(({ userId, data }) => ({ userId, publicacao: JSON.parse(data) }));
}

export function registarMedia(filename, userId) {
    db.prepare('INSERT INTO media (filename, user_id, created_at) VALUES (?, ?, ?)').run(filename, userId, new Date().toISOString());
}

export function mediaDoUtilizador(filename, userId) {
    return Boolean(db.prepare('SELECT 1 FROM media WHERE filename = ? AND user_id = ?').get(filename, userId));
}

