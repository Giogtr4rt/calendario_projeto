import { NextResponse } from 'next/server';
import { utilizadorDaSessao } from './contas.ts';
import { ErroDaAplicacao, erro } from './comum.ts';
import { getRuntime } from './runtime.ts';

const noStore = { 'Cache-Control': 'no-store' };

function semCache(response: Response) {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function api(request: Request, callback: (context: any) => unknown | Promise<unknown>, { publico = false } = {}) {
  try {
    getRuntime();

    const origem = request.headers.get('origin');
    if (origem && !['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      let hostOrigem = '';
      try {
        hostOrigem = new URL(origem).host;
      } catch {
        hostOrigem = '';
      }
      const hostPedido = request.headers.get('host');
      const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(hostOrigem);
      if (hostOrigem !== hostPedido && !local) {
        return NextResponse.json({ erro: 'Pedido recusado: não veio deste site.' }, { status: 403, headers: noStore });
      }
    }

    const headers = Object.fromEntries(request.headers.entries());
    const req = { headers, method: request.method, utilizador: utilizadorDaSessao({ headers }) };
    if (!publico && !req.utilizador) {
      return NextResponse.json({ erro: 'Inicia sessão para continuar.' }, { status: 401, headers: noStore });
    }

    const resposta = await callback({ request, req, user: req.utilizador });
    if (!(resposta instanceof Response)) {
      return NextResponse.json(resposta, { headers: noStore });
    }
    return semCache(resposta);
  } catch (falha) {
    if (falha instanceof ErroDaAplicacao) {
      return NextResponse.json(falha.response, { status: falha.status, headers: noStore });
    }
    console.error('Erro inesperado na API:', falha);
    const falhaApi = erro(500, 'Ocorreu um erro inesperado no servidor.');
    return NextResponse.json(falhaApi.response, { status: falhaApi.status, headers: noStore });
  }
}

export async function lerJson(request: Request) {
  try {
    return await request.json();
  } catch {
    throw erro(400, 'O pedido não contém JSON válido.');
  }
}

export function json(dados: unknown, status = 200, headers?: HeadersInit) {
  const cabecalhos = new Headers(noStore);
  new Headers(headers).forEach((valor, chave) => cabecalhos.set(chave, valor));
  return NextResponse.json(dados, { status, headers: cabecalhos });
}

export function semConteudo(status = 204, headers?: HeadersInit) {
  const cabecalhos = new Headers(noStore);
  new Headers(headers).forEach((valor, chave) => cabecalhos.set(chave, valor));
  return new Response(null, { status, headers: cabecalhos });
}
