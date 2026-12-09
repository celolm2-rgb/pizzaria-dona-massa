import type { ItemCarrinho } from '../domain/carrinho'
import type { DadosCliente } from '../domain/cliente'
import type { ItemSolicitado } from '../domain/cobranca'
import type { ResumoConfirmacao } from '../domain/pedido'

export type RetornoPagamento = { tipo: 'sucesso'; idSessao: string } | { tipo: 'cancelado'; ref: string }

export type ResultadoConfirmacao =
  | { estado: 'pago'; confirmacao: ResumoConfirmacao }
  | { estado: 'aguardando_pagamento' }
  | { estado: 'nao_encontrado' }

/** Só transporte e leitura de URL: nenhuma regra de negócio mora aqui. */
export interface ServicosPagamento {
  /** Rejeita em status diferente de 201 e em falha de rede. */
  criarPedido(itens: ItemSolicitado[], cliente: DadosCliente): Promise<{ url: string }>
  /** 404 vira `nao_encontrado`; 502, 500 e falha de rede rejeitam (falha transitória). */
  consultarConfirmacao(idSessao: string): Promise<ResultadoConfirmacao>
  /** `null` em 404 ou em qualquer erro. */
  recuperarCarrinho(ref: string): Promise<ItemCarrinho[] | null>
  redirecionar(url: string): void
  /** Só leitura: não altera a URL e pode ser chamada mais de uma vez. */
  lerRetorno(): RetornoPagamento | null
  /** Idempotente. */
  limparUrl(): void
}

const FORMATO_SESSAO = /^cs_[A-Za-z0-9_]{1,200}$/
const FORMATO_REF = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Mensagem fixa: um erro daqui nunca carrega o corpo enviado nem a resposta. */
const FALHA = 'Falha no pagamento'

export function interpretarRetorno(search: string): RetornoPagamento | null {
  const parametros = new URLSearchParams(search)
  const pagamento = parametros.get('pagamento')
  if (pagamento === 'sucesso') {
    const idSessao = parametros.get('session_id') ?? ''
    return FORMATO_SESSAO.test(idSessao) ? { tipo: 'sucesso', idSessao } : null
  }
  if (pagamento === 'cancelado') {
    const ref = parametros.get('ref') ?? ''
    return FORMATO_REF.test(ref) ? { tipo: 'cancelado', ref } : null
  }
  return null
}

async function pedir(caminho: string, opcoes?: RequestInit): Promise<{ status: number; corpo: unknown }> {
  try {
    const resposta = await fetch(caminho, opcoes)
    return { status: resposta.status, corpo: await resposta.json() }
  } catch {
    throw new Error(FALHA)
  }
}

export const servicosPagamento: ServicosPagamento = {
  async criarPedido(itens, cliente) {
    const { status, corpo } = await pedir('/api/pedidos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        itens: itens.map(({ key, qty }) => ({ key, qty })),
        cliente: { nome: cliente.nome, telefone: cliente.telefone, querCPF: cliente.querCPF, cpf: cliente.cpf },
      }),
    })
    const url = (corpo as { url?: unknown } | null)?.url
    if (status !== 201 || typeof url !== 'string') throw new Error(FALHA)
    return { url }
  },

  async consultarConfirmacao(idSessao) {
    const { status, corpo } = await pedir(`/api/pedidos/confirmacao?session_id=${encodeURIComponent(idSessao)}`)
    if (status === 404) return { estado: 'nao_encontrado' }
    if (status !== 200) throw new Error(FALHA)
    const resposta = corpo as { estado?: unknown; confirmacao?: ResumoConfirmacao } | null
    if (resposta?.estado === 'pago' && resposta.confirmacao) return { estado: 'pago', confirmacao: resposta.confirmacao }
    if (resposta?.estado === 'aguardando_pagamento') return { estado: 'aguardando_pagamento' }
    throw new Error(FALHA)
  },

  async recuperarCarrinho(ref) {
    try {
      const { status, corpo } = await pedir(`/api/pedidos/carrinho?ref=${encodeURIComponent(ref)}`)
      const itens = (corpo as { itens?: unknown } | null)?.itens
      return status === 200 && Array.isArray(itens) ? (itens as ItemCarrinho[]) : null
    } catch {
      return null
    }
  },

  redirecionar(url) {
    window.location.assign(url)
  },

  lerRetorno() {
    return interpretarRetorno(window.location.search)
  },

  limparUrl() {
    window.history.replaceState(null, '', '/')
  },
}
