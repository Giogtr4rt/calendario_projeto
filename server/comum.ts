// Coisas que vários ficheiros usam: as pastas, os erros e a regra da sessão.
import path from 'node:path';

export const pastaDados = path.join(process.cwd(), 'server', 'data');
export const pastaImagens = path.join(process.cwd(), 'server', 'uploads');
export const pastaSite = path.join(process.cwd(), 'dist');

export class ErroDaAplicacao extends Error {
  constructor(
    public readonly status: number,
    public readonly response: { erro: string },
  ) {
    super(response.erro);
  }
}

export const erro = (status: number, mensagem: string) => new ErroDaAplicacao(status, { erro: mensagem });
