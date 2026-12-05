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

function voltar(request, resultado, rede, detalhe) {
  const query = new URLSearchParams({ ligacao: resultado, rede, ...(detalhe && { detalhe }) });
  return NextResponse.redirect(new URL(`/?${query}`, request.url));
}

export async function GET(request, { params }) {
  return api(request, async () => {
    const { rede: endereco } = await params;
    const rede = obterRede(endereco);
    const consulta = new URL(request.url).searchParams;
    if (consulta.has('error')) return voltar(request, 'cancelada', rede);
    const code = consulta.get('code');
    if (!code) return voltar(request, 'erro', rede, 'A rede não enviou o código de autorização.');
    try {
      await redes.terminarLigacao(rede, { code, state: consulta.get('state') });
      return voltar(request, 'ok', rede);
    } catch (falha) {
      console.error(`Não consegui ligar o ${rede}: ${falha.message}`);
      const detalhe = falha instanceof redes.ErroDaRede ? falha.message : 'Ocorreu um erro inesperado ao ligar a conta.';
      return voltar(request, 'erro', rede, detalhe);
    }
  }, { publico: true });
}
