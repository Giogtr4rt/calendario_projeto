import { api, json } from '../../../server/next-api.ts';

export function GET(request) {
  return api(request, ({ user }) => json({ utilizador: user || null }), { publico: true });
}
