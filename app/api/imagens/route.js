import { api, json } from '../../../server/next-api.ts';
import { getRuntime } from '../../../server/runtime.ts';

export function POST(request) {
  return api(request, async ({ req }) => {
    const corpo = Buffer.from(await request.arrayBuffer());
    if (!req.utilizador) {
      return json({ erro: 'Inicia sessão para continuar.' }, 401);
    }
    return json(getRuntime().publicacoes.guardarImagem(request.headers.get('content-type')?.split(';')[0], corpo));
  });
}
