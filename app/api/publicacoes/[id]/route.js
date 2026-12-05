import { api, json, lerJson, semConteudo } from '../../../../server/next-api.ts';
import { getRuntime } from '../../../../server/runtime.ts';

export async function PUT(request, { params }) {
  return api(request, async ({ req }) => {
    const { id } = await params;
    return json(await getRuntime().publicacoes.editar(req, id, await lerJson(request)));
  });
}

export async function DELETE(request, { params }) {
  return api(request, async ({ req }) => {
    const { id } = await params;
    await getRuntime().publicacoes.eliminar(req, id);
    return semConteudo();
  });
}
