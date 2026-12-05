import fs from 'node:fs/promises';
import path from 'node:path';
import { pastaImagens } from '../../../server/comum.ts';

const tipos = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
};

export async function GET(_request, { params }) {
  const { filename } = await params;
  const extensao = path.extname(filename).toLowerCase();
  if (!/^[\w-]+\.(jpg|png|webp|mp4|mov|webm)$/.test(filename) || !tipos[extensao]) {
    return new Response('Not found', { status: 404 });
  }

  try {
    const ficheiro = await fs.readFile(path.join(pastaImagens, filename));
    return new Response(ficheiro, {
      headers: {
        'Content-Type': tipos[extensao],
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (falha) {
    if (falha.code === 'ENOENT') return new Response('Not found', { status: 404 });
    throw falha;
  }
}
