import { api, json, lerJson } from '../../../server/next-api.ts';
import { getRuntime } from '../../../server/runtime.ts';

export function GET(request) {
  return api(request, ({ req }) => json(getRuntime().publicacoes.listar(req)));
}

export function POST(request) {
  return api(request, async ({ req }) => json(await getRuntime().publicacoes.criar(req, await lerJson(request)), 201));
}
