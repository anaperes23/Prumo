// O Hermes (motor de JavaScript do app) ainda não tem alguns métodos novos que o código do site usa.
// Só preenche o que faltar.

function definir(nome: string, funcao: (this: Array<unknown>, ...args: Array<never>) => unknown): void {
  if (!(nome in Array.prototype)) {
    Object.defineProperty(Array.prototype, nome, { value: funcao, writable: true, configurable: true });
  }
}

definir('toSorted', function (this: Array<unknown>, comparar?: (a: unknown, b: unknown) => number) {
  return this.slice().sort(comparar);
});

definir('toReversed', function (this: Array<unknown>) {
  return this.slice().reverse();
});

definir('findLast', function (this: Array<unknown>, teste: (valor: unknown, indice: number, lista: Array<unknown>) => boolean) {
  for (let i = this.length - 1; i >= 0; i -= 1) {
    if (teste(this[i], i, this)) {
      return this[i];
    }
  }
  return undefined;
});

definir('findLastIndex', function (this: Array<unknown>, teste: (valor: unknown, indice: number, lista: Array<unknown>) => boolean) {
  for (let i = this.length - 1; i >= 0; i -= 1) {
    if (teste(this[i], i, this)) {
      return i;
    }
  }
  return -1;
});
