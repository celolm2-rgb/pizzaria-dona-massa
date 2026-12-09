import type { ItemCarrinho } from '../src/domain/carrinho'
import type { DadosCliente } from '../src/domain/cliente'
import { linhasDeCobranca, reconstruirCarrinho, totalEmCentavos, type ItemSolicitado } from '../src/domain/cobranca'
import { montarPedido, proximoNumeroPedido, resumirConfirmacao, type Pedido, type ResumoConfirmacao } from '../src/domain/pedido'
import type { GatewayPagamento, SessaoCriada, SituacaoSessao } from './gateway'

/** Validade padrão da sessão do Stripe (spec, dúvida 3). */
export const VALIDADE_DO_REGISTRO_MS = 24 * 60 * 60 * 1000

/** O que o servidor guarda de um pedido. SEM nome, telefone ou CPF completo. */
export interface RegistroPedido {
  ref: string
  idSessao: string
  confirmacao: ResumoConfirmacao
  totalCentavos: number
  estado: 'aguardando_pagamento' | 'pago'
  criadoEm: number
}

export interface Estado {
  pedidos: Map<string, RegistroPedido>
  ultimoNumero: number | null
}

export interface Dependencias {
  gateway: GatewayPagamento
  agora: () => number
  gerarRef: () => string
}

export interface EntradaPedido {
  itens: ItemSolicitado[]
  cliente: DadosCliente
  /** Origem já validada por quem chama (lista fechada de `origensPermitidas`). */
  origem: string
}

export type ResultadoCriacao = { tipo: 'criado'; url: string } | { tipo: 'invalido' } | { tipo: 'indisponivel' }

export type ResultadoConsulta =
  | { tipo: 'pago'; confirmacao: ResumoConfirmacao }
  | { tipo: 'aguardando_pagamento' }
  | { tipo: 'nao_encontrado' }
  | { tipo: 'indisponivel' }

export function criarEstado(): Estado {
  return { pedidos: new Map(), ultimoNumero: null }
}

export function descartarVencidos(estado: Estado, agora: number): void {
  for (const [ref, registro] of estado.pedidos) {
    if (agora - registro.criadoEm > VALIDADE_DO_REGISTRO_MS) estado.pedidos.delete(ref)
  }
}

export function buscarPorSessao(estado: Estado, idSessao: string): RegistroPedido | undefined {
  for (const registro of estado.pedidos.values()) {
    if (registro.idSessao === idSessao) return registro
  }
  return undefined
}

export async function criarPedido(estado: Estado, deps: Dependencias, entrada: EntradaPedido): Promise<ResultadoCriacao> {
  // Trecho SÍNCRONO (nenhum await até a reserva do número): duas requisições nunca recebem o mesmo número.
  const carrinho = reconstruirCarrinho(entrada.itens)
  if (carrinho === null) return { tipo: 'invalido' }
  const numero = proximoNumeroPedido(estado.ultimoNumero)
  let pedido: Pedido
  try {
    pedido = montarPedido(carrinho, entrada.cliente, numero)
  } catch {
    return { tipo: 'invalido' } // o número NÃO avança
  }
  estado.ultimoNumero = numero // reserva; fica consumido mesmo que o gateway falhe (PG-2 -> A)

  const ref = deps.gerarRef()
  const confirmacao = resumirConfirmacao(pedido)
  const totalCentavos = totalEmCentavos(pedido)
  // Fora do try: se o gateway LANÇAR (em vez de rejeitar), é erro inesperado e sobe para o catch-all (500).
  const sessaoPendente = deps.gateway.criarSessao({
    ref,
    numero,
    linhas: linhasDeCobranca(pedido),
    urlSucesso: `${entrada.origem}/?pagamento=sucesso&session_id={CHECKOUT_SESSION_ID}`,
    urlCancelado: `${entrada.origem}/?pagamento=cancelado&ref=${ref}`,
  })
  let sessao: SessaoCriada
  try {
    sessao = await sessaoPendente
  } catch {
    return { tipo: 'indisponivel' } // nada é guardado
  }
  estado.pedidos.set(ref, {
    ref,
    idSessao: sessao.id,
    confirmacao,
    totalCentavos,
    estado: 'aguardando_pagamento',
    criadoEm: deps.agora(),
  })
  return { tipo: 'criado', url: sessao.url }
}

/** Única função que muda `estado`. Idempotente; `pago` nunca volta atrás. */
export function confirmarPagamento(registro: RegistroPedido, situacao: SituacaoSessao): void {
  if (registro.estado === 'pago' || situacao.statusPagamento === 'unpaid') return
  if (situacao.totalCentavos !== registro.totalCentavos || situacao.moeda !== 'brl') {
    console.error('[pagamento] valor_divergente')
    return
  }
  registro.estado = 'pago'
}

export async function consultarConfirmacao(
  estado: Estado,
  gateway: GatewayPagamento,
  idSessao: string,
): Promise<ResultadoConsulta> {
  const registro = buscarPorSessao(estado, idSessao)
  if (registro === undefined) return { tipo: 'nao_encontrado' } // nunca consulta o Stripe por id que não criou
  if (registro.estado !== 'pago') {
    const situacaoPendente = gateway.consultarSessao(idSessao)
    let situacao: SituacaoSessao
    try {
      situacao = await situacaoPendente
    } catch {
      return { tipo: 'indisponivel' }
    }
    confirmarPagamento(registro, situacao)
  }
  return registro.estado === 'pago'
    ? { tipo: 'pago', confirmacao: registro.confirmacao }
    : { tipo: 'aguardando_pagamento' }
}

export function recuperarCarrinho(estado: Estado, ref: string): ItemCarrinho[] | null {
  const registro = estado.pedidos.get(ref)
  if (registro === undefined || registro.estado === 'pago') return null
  return registro.confirmacao.itens
}
