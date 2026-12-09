import { describe, expect, it } from 'vitest'
import type { ItemCarrinho } from '../../../src/domain/carrinho'
import type { DadosCliente } from '../../../src/domain/cliente'
import {
  linhasDeCobranca,
  reconstruirCarrinho,
  totalEmCentavos,
  type ItemSolicitado,
  type LinhaCobranca,
} from '../../../src/domain/cobranca'
import { montarPedido } from '../../../src/domain/pedido'

const margheritaM: ItemCarrinho = { key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }
const calabresaG: ItemCarrinho = { key: 'calabresa-G', nome: 'Calabresa da Dona', tam: 'G', preco: 60, qty: 1 }
const preenchido: DadosCliente = {
  nome: 'Ana Exemplo',
  telefone: '(11) 90000-0000',
  querCPF: true,
  cpf: '123.456.789-09',
}

// entrada como chega do navegador: pode vir com tipo errado ou campo a mais
const doNavegador = (itens: unknown[]) => itens as ItemSolicitado[]

describe('reconstruirCarrinho (só o catálogo decide nome, tamanho e preço)', () => {
  it('Margherita M x1', () => {
    expect(reconstruirCarrinho([{ key: 'margherita-M', qty: 1 }])).toEqual([margheritaM])
  })

  it('Calabresa G x2 = R$ 60 (55 + 5); Quatro queijos P = R$ 45 (35 + 10)', () => {
    expect(reconstruirCarrinho([{ key: 'calabresa-G', qty: 2 }])).toEqual([{ ...calabresaG, qty: 2 }])
    expect(reconstruirCarrinho([{ key: 'quatroqueijos-P', qty: 1 }])).toEqual([
      { key: 'quatroqueijos-P', nome: 'Quatro queijos', tam: 'P', preco: 45, qty: 1 },
    ])
  })

  it('2 itens saem na ordem de entrada', () => {
    const carrinho = reconstruirCarrinho([
      { key: 'calabresa-G', qty: 1 },
      { key: 'margherita-M', qty: 1 },
    ])
    expect(carrinho).toEqual([calabresaG, margheritaM])
  })

  it('navegador adulterado: preco, nome e tam da entrada são ignorados', () => {
    const carrinho = reconstruirCarrinho(doNavegador([{ key: 'margherita-M', qty: 1, preco: 1, nome: 'x', tam: 'G' }]))
    expect(carrinho).toEqual([margheritaM])
    expect(Object.keys(carrinho![0]).sort()).toEqual(['key', 'nome', 'preco', 'qty', 'tam'])
  })

  it('lista vazia -> null', () => {
    expect(reconstruirCarrinho([])).toBeNull()
  })

  it.each(['portuguesa-M', 'margherita-X', ''])('chave fora do catálogo (%j) -> null', (key) => {
    expect(reconstruirCarrinho([{ key, qty: 1 }])).toBeNull()
  })

  it('chave repetida -> null', () => {
    expect(
      reconstruirCarrinho([
        { key: 'margherita-M', qty: 1 },
        { key: 'margherita-M', qty: 2 },
      ]),
    ).toBeNull()
  })

  it.each([[0], [-1], [1.5], [Number.NaN], ['2'], [undefined]])('qty %j -> null', (qty) => {
    expect(reconstruirCarrinho(doNavegador([{ key: 'margherita-M', qty }]))).toBeNull()
  })
})

describe('linhasDeCobranca e totalEmCentavos', () => {
  const umItem = montarPedido([margheritaM], preenchido, 1234) // subtotal 45, frete 12, total 57
  const doisItens = montarPedido([margheritaM, calabresaG], preenchido, 1234) // subtotal 105, frete 0
  const duasUnidades = montarPedido([{ ...margheritaM, qty: 2 }], preenchido, 1234) // subtotal 90, frete 12, total 102

  const soma = (linhas: LinhaCobranca[]) => linhas.reduce((t, l) => t + l.valorUnitarioCentavos * l.quantidade, 0)

  it('Margherita M x1: linha do item + linha de entrega', () => {
    expect(linhasDeCobranca(umItem)).toEqual([
      { tipo: 'item', nome: 'Margherita da casa', tam: 'M', valorUnitarioCentavos: 4500, quantidade: 1 },
      { tipo: 'entrega', valorUnitarioCentavos: 1200, quantidade: 1 },
    ])
  })

  it('frete grátis: 2 linhas de item e NENHUMA de entrega', () => {
    const linhas = linhasDeCobranca(doisItens)
    expect(linhas).toEqual([
      { tipo: 'item', nome: 'Margherita da casa', tam: 'M', valorUnitarioCentavos: 4500, quantidade: 1 },
      { tipo: 'item', nome: 'Calabresa da Dona', tam: 'G', valorUnitarioCentavos: 6000, quantidade: 1 },
    ])
    expect(linhas.some((l) => l.tipo === 'entrega')).toBe(false)
  })

  it('Margherita M x2: quantidade 2 na linha, entrega com quantidade 1', () => {
    expect(linhasDeCobranca(duasUnidades)).toEqual([
      { tipo: 'item', nome: 'Margherita da casa', tam: 'M', valorUnitarioCentavos: 4500, quantidade: 2 },
      { tipo: 'entrega', valorUnitarioCentavos: 1200, quantidade: 1 },
    ])
  })

  it('a soma das linhas é o total do pedido em centavos', () => {
    expect(soma(linhasDeCobranca(umItem))).toBe(5700)
    expect(soma(linhasDeCobranca(doisItens))).toBe(10500)
    expect(soma(linhasDeCobranca(duasUnidades))).toBe(10200)
    for (const pedido of [umItem, doisItens, duasUnidades]) {
      expect(soma(linhasDeCobranca(pedido))).toBe(totalEmCentavos(pedido))
    }
  })

  it('totalEmCentavos: 57 -> 5700; 105 -> 10500', () => {
    expect(totalEmCentavos(umItem)).toBe(5700)
    expect(totalEmCentavos(doisItens)).toBe(10500)
  })

  it('nenhuma linha carrega dado do cliente', () => {
    const texto = JSON.stringify(linhasDeCobranca(umItem))
    for (const dado of ['Ana', 'Exemplo', '11900000000', '12345678909']) expect(texto).not.toContain(dado)
  })
})
