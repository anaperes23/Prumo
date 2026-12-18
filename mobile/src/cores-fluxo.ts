import type { InflowGroupId, OutflowGroupId } from '../../src/lib/core/flows';
import { cor } from './theme';

export const COR_SAIDA: Readonly<Record<OutflowGroupId, string>> = {
  mes: cor.lima,
  faturas: cor.azul,
  emprestimos: cor.cat5,
  encargos: cor.branco,
  aportes: cor.lavanda,
  transferencias: cor.lilas,
};

export const COR_ENTRADA: Readonly<Record<InflowGroupId, string>> = {
  salario: cor.lima,
  pix: cor.azul,
  rendimentos: cor.branco,
  reembolsos: cor.cat5,
  outras: cor.lavanda,
};
