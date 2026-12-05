import { ContasService } from './contas.ts';
import { PublicacoesService } from './publicacoes.ts';

type Runtime = {
  contas: ContasService;
  publicacoes: PublicacoesService;
};

const globalRuntime = globalThis as typeof globalThis & { socialPlannerRuntime?: Runtime };

export function getRuntime(): Runtime {
  if (!globalRuntime.socialPlannerRuntime) {
    const publicacoes = new PublicacoesService();
    publicacoes.onApplicationBootstrap();
    process.once('SIGTERM', () => publicacoes.onApplicationShutdown());
    process.once('SIGINT', () => publicacoes.onApplicationShutdown());
    globalRuntime.socialPlannerRuntime = { contas: new ContasService(), publicacoes };
  }
  return globalRuntime.socialPlannerRuntime;
}
