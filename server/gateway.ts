import type { LinhaCobranca } from '../src/domain/cobranca'

export interface SessaoCriada {
  id: string
  url: string
}

export interface SituacaoSessao {
  id: string
  statusPagamento: 'paid' | 'unpaid' | 'no_payment_required'
  totalCentavos: number | null
  moeda: string | null
}

/** Os 2 tipos de evento do Stripe que podem marcar um pedido como pago. */
export const EVENTOS_DE_PAGAMENTO: readonly string[] = ['checkout.session.completed', 'checkout.session.async_payment_succeeded']

/** `sessao` só vem preenchida nos tipos de `EVENTOS_DE_PAGAMENTO`. */
export interface EventoPagamento {
  tipo: string
  sessao: SituacaoSessao | null
}

export interface PedidoParaCobrar {
  ref: string
  numero: number
  linhas: LinhaCobranca[]
  urlSucesso: string
  urlCancelado: string
}

export interface GatewayPagamento {
  criarSessao(pedido: PedidoParaCobrar): Promise<SessaoCriada>
  consultarSessao(idSessao: string): Promise<SituacaoSessao>
  /** Lança `ErroAssinatura` quando a verificação falha. */
  verificarEvento(corpoCru: Buffer, assinatura: string | null): EventoPagamento
}

/** Mensagem fixa e sem `cause`: o erro do SDK carrega o cabeçalho e o corpo do webhook. */
export class ErroAssinatura extends Error {
  constructor() {
    super('Assinatura inválida')
    this.name = 'ErroAssinatura'
  }
}

/** Pelo nome, e não por `instanceof`: o Vite recarrega os módulos do servidor e a classe muda de identidade. */
export function ehErroAssinatura(erro: unknown): boolean {
  return erro instanceof Error && erro.name === 'ErroAssinatura'
}
