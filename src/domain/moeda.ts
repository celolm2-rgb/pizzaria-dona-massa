export function formatarPreco(valorEmReais: number): string {
  return `R$ ${valorEmReais},00`
}

export function paraCentavos(valorEmReais: number): number {
  return Math.round(valorEmReais * 100)
}
