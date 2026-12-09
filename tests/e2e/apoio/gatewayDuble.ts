import type { GatewayPagamento } from '../../../server/gateway'
import { criarVerificadorDeEvento } from '../../../server/gatewayStripe'
import { SEGREDO_WEBHOOK_FICTICIO } from '../../apoio/assinarWebhook'

/**
 * Gateway do modo `e2e` (carregado só pelo plugin, só nesse modo). Nunca fala com a rede.
 * - `criarSessao`: id `cs_test_e2e_<n>`; a `cancel_url` vai no fragmento da url, para o teste de cancelamento ler.
 * - `consultarSessao`: sempre `unpaid` (quem confirma no E2E é o webhook assinado pelo próprio teste).
 * - `verificarEvento`: o verificador REAL, com o segredo fictício de `tests/apoio/assinarWebhook.ts`.
 */
export function criarGatewayDuble(): GatewayPagamento {
  const totais = new Map<string, number>()
  let n = 0
  return {
    async criarSessao(pedido) {
      n += 1
      const id = `cs_test_e2e_${n}`
      totais.set(id, pedido.linhas.reduce((total, linha) => total + linha.valorUnitarioCentavos * linha.quantidade, 0))
      return { id, url: `https://checkout.stripe.com/c/pay/${id}#cancel=${encodeURIComponent(pedido.urlCancelado)}` }
    },
    async consultarSessao(idSessao) {
      return { id: idSessao, statusPagamento: 'unpaid', totalCentavos: totais.get(idSessao) ?? null, moeda: 'brl' }
    },
    verificarEvento: criarVerificadorDeEvento(SEGREDO_WEBHOOK_FICTICIO),
  }
}
