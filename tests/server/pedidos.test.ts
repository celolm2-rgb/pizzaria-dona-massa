// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { linhasDeCobranca } from '../../src/domain/cobranca'
import { montarPedido, resumirConfirmacao } from '../../src/domain/pedido'
import type { SessaoCriada, SituacaoSessao } from '../../server/gateway'
import {
  VALIDADE_DO_REGISTRO_MS,
  buscarPorSessao,
  confirmarPagamento,
  consultarConfirmacao,
  criarEstado,
  criarPedido,
  descartarVencidos,
  recuperarCarrinho,
  type RegistroPedido,
} from '../../server/pedidos'
import {
  CLIENTE_COM_ERROS,
  CLIENTE_FICTICIO,
  DADOS_PESSOAIS_FICTICIOS,
  criarGatewayFalso,
  criarRelogio,
} from '../apoio/gatewayFalso'

const ORIGEM = 'http://localhost:3102'
const MARGHERITA_M = [{ key: 'margherita-M', qty: 1 }]
const REF_1 = '00000000-0000-4000-8000-000000000001'

function montar() {
  const estado = criarEstado()
  const gateway = criarGatewayFalso()
  const relogio = criarRelogio()
  const deps = { gateway, agora: relogio.agora, gerarRef: relogio.gerarRef }
  const criar = (itens = MARGHERITA_M, cliente = CLIENTE_FICTICIO) =>
    criarPedido(estado, deps, { itens, cliente, origem: ORIGEM })
  return { estado, gateway, relogio, deps, criar }
}

const paga = (id: string, extra: Partial<SituacaoSessao> = {}): SituacaoSessao => ({
  id,
  statusPagamento: 'paid',
  totalCentavos: 5700,
  moeda: 'brl',
  ...extra,
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criarPedido', () => {
  it('guarda só o resumo do domínio e devolve a url da sessão', async () => {
    const { estado, criar } = montar()
    expect(await criar()).toEqual({ tipo: 'criado', url: 'https://checkout.stripe.com/c/pay/cs_test_falso_1' })
    const esperado = resumirConfirmacao(
      montarPedido([{ key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }], CLIENTE_FICTICIO, 1234),
    )
    expect(estado.pedidos.get(REF_1)).toEqual({
      ref: REF_1,
      idSessao: 'cs_test_falso_1',
      confirmacao: esperado,
      totalCentavos: 5700,
      estado: 'aguardando_pagamento',
      criadoEm: 1_800_000_000_000,
    })
  })

  it('o gateway recebe as linhas do domínio e as duas URLs exatas', async () => {
    const { gateway, criar } = montar()
    await criar()
    const pedido = montarPedido(
      [{ key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }],
      CLIENTE_FICTICIO,
      1234,
    )
    expect(gateway.criarSessao).toHaveBeenCalledTimes(1)
    expect(gateway.criarSessao).toHaveBeenCalledWith({
      ref: REF_1,
      numero: 1234,
      linhas: linhasDeCobranca(pedido),
      urlSucesso: 'http://localhost:3102/?pagamento=sucesso&session_id={CHECKOUT_SESSION_ID}',
      urlCancelado: `http://localhost:3102/?pagamento=cancelado&ref=${REF_1}`,
    })
  })

  it('1º pedido é o 1234 e o 2º é o 1235 (PG-2 -> A)', async () => {
    const { estado, criar } = montar()
    await criar()
    await criar()
    expect([...estado.pedidos.values()].map((r) => r.confirmacao.numero)).toEqual([1234, 1235])
    expect(estado.ultimoNumero).toBe(1235)
  })

  it('retenção: o estado serializado tem o resumo e NENHUM dado pessoal completo', async () => {
    const { estado, gateway, criar } = montar()
    await criar()
    const texto = JSON.stringify({ pedidos: [...estado.pedidos.entries()], ultimoNumero: estado.ultimoNumero })
    // primeiro: a serialização não é vazia (Map sozinho viraria "{}")
    expect(estado.pedidos.size).toBe(1)
    expect(texto).toContain('***.456.789-**')
    expect(texto).toContain('Margherita da casa')
    for (const dado of DADOS_PESSOAIS_FICTICIOS) expect(texto).not.toContain(dado)
    // e nada pessoal foi para o gateway
    const enviado = JSON.stringify(gateway.criarSessao.mock.calls)
    for (const dado of DADOS_PESSOAIS_FICTICIOS) expect(enviado).not.toContain(dado)
  })

  it('gateway falha: nada é guardado e o número reservado fica consumido', async () => {
    const { estado, gateway, criar } = montar()
    gateway.criarSessao.mockRejectedValueOnce(new Error('rede'))
    expect(await criar()).toEqual({ tipo: 'indisponivel' })
    expect(estado.pedidos.size).toBe(0)
    await criar()
    expect([...estado.pedidos.values()][0].confirmacao.numero).toBe(1235)
  })

  it('cliente inválido ou carrinho inválido: nada guardado, gateway não chamado, número NÃO consumido', async () => {
    const { estado, gateway, criar } = montar()
    expect(await criar(MARGHERITA_M, CLIENTE_COM_ERROS)).toEqual({ tipo: 'invalido' })
    expect(await criar([{ key: 'portuguesa-M', qty: 1 }])).toEqual({ tipo: 'invalido' })
    expect(await criar([])).toEqual({ tipo: 'invalido' })
    expect(estado.pedidos.size).toBe(0)
    expect(estado.ultimoNumero).toBeNull()
    expect(gateway.criarSessao).not.toHaveBeenCalled()
    await criar()
    expect([...estado.pedidos.values()][0].confirmacao.numero).toBe(1234)
  })

  it('concorrência: duas criações sem await entre elas recebem números distintos antes de qualquer resolução', async () => {
    const { estado, gateway, criar } = montar()
    const resolver: Array<(sessao: SessaoCriada) => void> = []
    gateway.criarSessao.mockImplementation(() => new Promise<SessaoCriada>((resolve) => resolver.push(resolve)))
    const primeira = criar()
    const segunda = criar()
    expect(gateway.criarSessao.mock.calls.map(([pedido]) => pedido.numero)).toEqual([1234, 1235])
    expect(estado.pedidos.size).toBe(0)
    resolver[0]({ id: 'cs_test_falso_a', url: 'https://checkout.stripe.com/c/pay/cs_test_falso_a' })
    resolver[1]({ id: 'cs_test_falso_b', url: 'https://checkout.stripe.com/c/pay/cs_test_falso_b' })
    await Promise.all([primeira, segunda])
    expect([...estado.pedidos.values()].map((r) => r.confirmacao.numero).sort()).toEqual([1234, 1235])
  })
})

describe('confirmarPagamento', () => {
  async function registroCriado() {
    const m = montar()
    await m.criar()
    return { ...m, registro: m.estado.pedidos.get(REF_1) as RegistroPedido }
  }

  it('paid com total e moeda certos -> pago', async () => {
    const { registro } = await registroCriado()
    confirmarPagamento(registro, paga(registro.idSessao))
    expect(registro.estado).toBe('pago')
  })

  it('no_payment_required com total certo -> pago', async () => {
    const { registro } = await registroCriado()
    confirmarPagamento(registro, paga(registro.idSessao, { statusPagamento: 'no_payment_required' }))
    expect(registro.estado).toBe('pago')
  })

  it('unpaid -> continua aguardando, sem log', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { registro } = await registroCriado()
    confirmarPagamento(registro, paga(registro.idSessao, { statusPagamento: 'unpaid' }))
    expect(registro.estado).toBe('aguardando_pagamento')
    expect(erro).not.toHaveBeenCalled()
  })

  it.each([
    ['total diferente', { totalCentavos: 100 }],
    ['total nulo', { totalCentavos: null }],
    ['moeda usd', { moeda: 'usd' }],
  ])('paid com %s -> continua aguardando e loga só o código fixo', async (_nome, extra) => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { registro } = await registroCriado()
    confirmarPagamento(registro, paga(registro.idSessao, extra))
    expect(registro.estado).toBe('aguardando_pagamento')
    expect(erro.mock.calls).toEqual([['[pagamento] valor_divergente']])
  })

  it('idempotente: repetir não muda o registro, e pago nunca volta atrás', async () => {
    const { registro } = await registroCriado()
    confirmarPagamento(registro, paga(registro.idSessao))
    const depoisDaPrimeira = structuredClone(registro)
    confirmarPagamento(registro, paga(registro.idSessao))
    confirmarPagamento(registro, paga(registro.idSessao, { statusPagamento: 'unpaid' }))
    confirmarPagamento(registro, paga(registro.idSessao, { totalCentavos: 1 }))
    expect(registro).toEqual(depoisDaPrimeira)
  })
})

describe('consultarConfirmacao e recuperarCarrinho', () => {
  it('sessão desconhecida -> nao_encontrado, sem chamar o gateway', async () => {
    const { estado, gateway } = montar()
    expect(await consultarConfirmacao(estado, gateway, 'cs_test_inexistente')).toEqual({ tipo: 'nao_encontrado' })
    expect(gateway.consultarSessao).not.toHaveBeenCalled()
  })

  it('unpaid -> aguardando; paid -> pago com o resumo; pago não consulta de novo', async () => {
    const { estado, gateway, criar } = montar()
    await criar()
    expect(await consultarConfirmacao(estado, gateway, 'cs_test_falso_1')).toEqual({ tipo: 'aguardando_pagamento' })
    gateway.situacoes.set('cs_test_falso_1', paga('cs_test_falso_1'))
    const resultado = await consultarConfirmacao(estado, gateway, 'cs_test_falso_1')
    expect(resultado).toEqual({ tipo: 'pago', confirmacao: estado.pedidos.get(REF_1)!.confirmacao })
    expect(gateway.consultarSessao).toHaveBeenCalledTimes(2)
    await consultarConfirmacao(estado, gateway, 'cs_test_falso_1')
    expect(gateway.consultarSessao).toHaveBeenCalledTimes(2)
  })

  it('gateway rejeita -> indisponivel', async () => {
    const { estado, gateway, criar } = montar()
    await criar()
    gateway.consultarSessao.mockRejectedValueOnce(new Error('rede'))
    expect(await consultarConfirmacao(estado, gateway, 'cs_test_falso_1')).toEqual({ tipo: 'indisponivel' })
  })

  it('recuperarCarrinho: itens enquanto aguarda; null se desconhecido ou já pago; não altera o registro', async () => {
    const { estado, criar } = montar()
    await criar()
    const antes = structuredClone(estado.pedidos.get(REF_1))
    expect(recuperarCarrinho(estado, REF_1)).toEqual([
      { key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 },
    ])
    expect(estado.pedidos.get(REF_1)).toEqual(antes)
    expect(recuperarCarrinho(estado, '00000000-0000-4000-8000-999999999999')).toBeNull()
    const registro = buscarPorSessao(estado, 'cs_test_falso_1') as RegistroPedido
    confirmarPagamento(registro, paga('cs_test_falso_1'))
    expect(recuperarCarrinho(estado, REF_1)).toBeNull()
  })
})

describe('descartarVencidos (24 h)', () => {
  it('23 h 59 min fica; 24 h + 1 ms some', async () => {
    const { estado, relogio, criar } = montar()
    await criar()
    relogio.avancar(VALIDADE_DO_REGISTRO_MS - 60_000)
    descartarVencidos(estado, relogio.agora())
    expect(estado.pedidos.size).toBe(1)
    relogio.avancar(60_000 + 1)
    descartarVencidos(estado, relogio.agora())
    expect(estado.pedidos.size).toBe(0)
  })

  it('VALIDADE_DO_REGISTRO_MS = 24 h', () => {
    expect(VALIDADE_DO_REGISTRO_MS).toBe(24 * 60 * 60 * 1000)
  })
})
