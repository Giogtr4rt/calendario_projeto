import { api, json, lerJson } from '../../../../server/next-api.ts';
import { cookieDeSessao } from '../../../../server/contas.ts';
import { getRuntime } from '../../../../server/runtime.ts';

export function POST(request) {
  return api(request, async ({ req }) => {
    const { utilizador, cookie } = await getRuntime().contas.registar(await lerJson(request));
    return json({ utilizador }, 201, { 'Set-Cookie': cookieDeSessao(req, cookie) });
  }, { publico: true });
}
