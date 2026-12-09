// A primeira entrada só termina depois que pelo menos um banco foi conectado ou um extrato ou
// fatura foi adicionado.
export function canFinishOnboarding(statementCount: number): boolean {
  return statementCount > 0;
}
