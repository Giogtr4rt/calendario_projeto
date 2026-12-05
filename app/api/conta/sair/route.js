import { api, semConteudo } from '../../../../server/next-api.ts';
import { cookieDeSessao, lerCookie } from '../../../../server/contas.ts';
import { getRuntime } from '../../../../server/runtime.ts';

export function POST(request) {
  return api(request, ({ req }) => {
    getRuntime().contas.sair(lerCookie(req));
    return semConteudo(204, { 'Set-Cookie': cookieDeSessao(req, null) });
  }, { publico: true });
}
