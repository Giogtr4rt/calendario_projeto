import { api, json } from '../../../server/next-api.ts';
import { modo } from '../../../server/publicacoes.ts';
import * as redes from '../../../server/redes.ts';

export function GET(request) {
  return api(request, ({ user }) => json(
    modo === 'direto'
      ? { modo, contas: redes.estadoDasLigacoes(user.id), avisos: redes.avisosDeConfiguracao() }
      : { modo },
  ));
}
