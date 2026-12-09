// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

// L-2, fábrica PADRÃO do cliente: prova os argumentos com que `criarGatewayStripe` constrói o cliente do SDK quando
// ninguém injeta `criarCliente`. O pacote `stripe` é substituído por um construtor que só anota os argumentos:
// nenhuma rede, nenhuma chave real. Fica num arquivo próprio porque o `vi.mock` vale para o arquivo inteiro, e
// `gatewayStripe.test.ts` precisa da biblioteca de verdade para a assinatura.
const construcoes = vi.hoisted(() => [] as unknown[][])

vi.mock('stripe', () => ({
  default: class StripeAnotado {
    checkout = { sessions: { create: vi.fn(), retrieve: vi.fn() } }
    webhooks = { constructEvent: vi.fn() }
    constructor(...argumentos: unknown[]) {
      construcoes.push(argumentos)
    }
  },
}))

describe('criarGatewayStripe sem fábrica injetada (L-2)', () => {
  it('constrói o cliente com a chave e EXATAMENTE { timeout: 10000, maxNetworkRetries: 1 }', async () => {
    const { criarGatewayStripe } = await import('../../server/gatewayStripe')
    construcoes.length = 0
    criarGatewayStripe({ chave: 'rk_test_ficticia', segredoWebhook: 'segredo-ficticio-de-teste' })
    const doCliente = construcoes.filter(([chave]) => chave === 'rk_test_ficticia')
    expect(doCliente).toEqual([['rk_test_ficticia', { timeout: 10000, maxNetworkRetries: 1 }]])
    // a outra instância é a do verificador de assinatura: chave fictícia fixa, sem a chave de API
    expect(construcoes.filter(([chave]) => chave !== 'rk_test_ficticia')).toEqual([['sk_test_local']])
  })
})
