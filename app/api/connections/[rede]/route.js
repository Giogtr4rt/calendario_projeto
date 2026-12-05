import { api, semConteudo } from '../../../../server/next-api.ts';
import { erro } from '../../../../server/comum.ts';
import * as redes from '../../../../server/redes.ts';
import { modo } from '../../../../server/publicacoes.ts';

function obterRede(endereco) {
  const rede = modo === 'direto' ? { instagram: 'Instagram', youtube: 'YouTube' }[endereco] : undefined;
  if (!rede) throw erro(404, 'Rede desconhecida.');
  return rede;
}

export async function DELETE(request, { params }) {
  return api(request, async ({ user }) => {
    const { rede: endereco } = await params;
    await redes.desligar(user.id, obterRede(endereco));
    return semConteudo();
  });
}
