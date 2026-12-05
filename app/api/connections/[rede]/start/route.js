import { NextResponse } from 'next/server';
import { api } from '../../../../../server/next-api.ts';
import { erro } from '../../../../../server/comum.ts';
import * as redes from '../../../../../server/redes.ts';
import { modo } from '../../../../../server/publicacoes.ts';

function obterRede(endereco) {
  const rede = modo === 'direto' ? { instagram: 'Instagram', youtube: 'YouTube' }[endereco] : undefined;
  if (!rede) throw erro(404, 'Rede desconhecida.');
  return rede;
}

export async function GET(request, { params }) {
  return api(request, async ({ user }) => {
    const { rede: endereco } = await params;
    const rede = obterRede(endereco);
    if (!user) return NextResponse.redirect(new URL('/', request.url));
    try {
      return NextResponse.redirect(redes.comecarLigacao(rede, user.id));
    } catch (falha) {
      const query = new URLSearchParams({ ligacao: 'erro', rede, detalhe: falha.message });
      return NextResponse.redirect(new URL(`/?${query}`, request.url));
    }
  }, { publico: true });
}
