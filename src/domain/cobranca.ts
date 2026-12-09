import { chaveDoItem, PIZZAS, precoPorTamanho, TAMANHOS, type Tamanho } from './cardapio'
import type { ItemCarrinho, NovoItemCarrinho } from './carrinho'
import { paraCentavos } from './moeda'
import type { Pedido } from './pedido'

/** O que o navegador pode pedir: só a chave do catálogo e a quantidade. Nunca preço nem nome. */
export interface ItemSolicitado {
  key: string
  qty: number
}

export type LinhaCobranca =
  | { tipo: 'item'; nome: string; tam: Tamanho; valorUnitarioCentavos: number; quantidade: number }
  | { tipo: 'entrega'; valorUnitarioCentavos: number; quantidade: 1 }

function itemDoCatalogo(key: string): NovoItemCarrinho | null {
  for (const pizza of PIZZAS) {
    for (const tamanho of TAMANHOS) {
      if (chaveDoItem(pizza.id, tamanho.k) === key) {
        return { key, nome: pizza.nome, tam: tamanho.k, preco: precoPorTamanho(tamanho.k, pizza.extra) }
      }
    }
  }
  return null
}

export function reconstruirCarrinho(solicitados: readonly ItemSolicitado[]): ItemCarrinho[] | null {
  if (solicitados.length === 0) return null
  const vistas = new Set<string>()
  const carrinho: ItemCarrinho[] = []
  for (const { key, qty } of solicitados) {
    const item = itemDoCatalogo(key)
    if (item === null || vistas.has(key) || !Number.isInteger(qty) || qty < 1) return null
    vistas.add(key)
    carrinho.push({ ...item, qty })
  }
  return carrinho
}

export function linhasDeCobranca(pedido: Pedido): LinhaCobranca[] {
  const linhas: LinhaCobranca[] = pedido.itens.map((item) => ({
    tipo: 'item',
    nome: item.nome,
    tam: item.tam,
    valorUnitarioCentavos: paraCentavos(item.preco),
    quantidade: item.qty,
  }))
  if (pedido.frete > 0) {
    linhas.push({ tipo: 'entrega', valorUnitarioCentavos: paraCentavos(pedido.frete), quantidade: 1 })
  }
  return linhas
}

export function totalEmCentavos(pedido: Pedido): number {
  return paraCentavos(pedido.total)
}
