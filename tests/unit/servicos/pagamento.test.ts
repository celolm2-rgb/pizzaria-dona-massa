import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DadosCliente } from '../../../src/domain/cliente'
import { interpretarRetorno, servicosPagamento } from '../../../src/servicos/pagamento'

const REF = '00000000-0000-4000-8000-000000000001'
const cliente: DadosCliente = { nome: 'Ana Exemplo', telefone: '(11) 90000-0000', querCPF: true, cpf: '123.456.789-09' }
const DADOS_PESSOAIS = ['Ana Exemplo', '90000-0000', '11900000000', '123.456.789-09', '12345678909']
const margheritaM = { key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }

function respostaJson(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })
}

function dublarFetch(resposta: Response | Error) {
  const fetchFalso = vi.fn<typeof fetch>(async () => {
    if (resposta instanceof Error) throw resposta
    return resposta
  })
  vi.stubGlobal('fetch', fetchFalso)
  return fetchFalso
}

async function erroDe(promessa: Promise<unknown>): Promise<Error> {
  try {
    await promessa
  } catch (erro) {
    return erro as Error
  }
  throw new Error('a promessa não rejeitou')
}

afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('interpretarRetorno', () => {
  it.each([
    ['', null],
    ['?pagamento=sucesso&session_id=cs_test_abc', { tipo: 'sucesso', idSessao: 'cs_test_abc' }],
    ['?session_id=cs_test_abc&pagamento=sucesso', { tipo: 'sucesso', idSessao: 'cs_test_abc' }],
    ['?pagamento=sucesso', null],
    ['?pagamento=sucesso&session_id=%3Cscript%3E', null],
    ['?pagamento=sucesso&session_id=pi_123', null],
    [`?pagamento=sucesso&session_id=cs_${'a'.repeat(200)}`, { tipo: 'sucesso', idSessao: `cs_${'a'.repeat(200)}` }],
    [`?pagamento=sucesso&session_id=cs_${'a'.repeat(201)}`, null],
    [`?pagamento=cancelado&ref=${REF}`, { tipo: 'cancelado', ref: REF }],
    ['?pagamento=cancelado&ref=1234', null],
    ['?pagamento=cancelado', null],
    [`?pagamento=cancelado&session_id=cs_test_abc`, null],
    ['?pagamento=outro', null],
    [`?ref=${REF}`, null],
  ])('%j', (search, esperado) => {
    expect(interpretarRetorno(search)).toEqual(esperado)
  })
})

describe('servicosPagamento.criarPedido', () => {
  it('envia só key/qty dos itens e os 4 campos do cliente, como JSON, para POST /api/pedidos', async () => {
    const fetchFalso = dublarFetch(respostaJson(201, { url: 'https://checkout.stripe.com/c/pay/cs_test_abc' }))
    const itensComExtras = [{ ...margheritaM }] // o carrinho tem nome/tam/preco; nada disso pode ir
    const clienteComExtra = { ...cliente, extra: 'x' }
    expect(await servicosPagamento.criarPedido(itensComExtras, clienteComExtra)).toEqual({
      url: 'https://checkout.stripe.com/c/pay/cs_test_abc',
    })
    expect(fetchFalso).toHaveBeenCalledTimes(1)
    const [caminho, opcoes] = fetchFalso.mock.calls[0]
    expect(caminho).toBe('/api/pedidos')
    expect(opcoes?.method).toBe('POST')
    expect(opcoes?.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(JSON.parse(opcoes?.body as string)).toEqual({ itens: [{ key: 'margherita-M', qty: 1 }], cliente })
  })

  it.each([400, 502, 503, 500, 200])('status %d rejeita com mensagem fixa, sem dado pessoal', async (status) => {
    dublarFetch(respostaJson(status, { erro: 'qualquer', eco: 'Ana Exemplo' }))
    const erro = await erroDe(servicosPagamento.criarPedido([{ key: 'margherita-M', qty: 1 }], cliente))
    expect(erro.message).toBe('Falha no pagamento')
    for (const dado of DADOS_PESSOAIS) expect(`${String(erro)} ${JSON.stringify(erro)}`).not.toContain(dado)
  })

  it('falha de rede e 201 sem url rejeitam com a mesma mensagem fixa', async () => {
    dublarFetch(new TypeError('Failed to fetch: Ana Exemplo'))
    expect((await erroDe(servicosPagamento.criarPedido([], cliente))).message).toBe('Falha no pagamento')
    dublarFetch(respostaJson(201, {}))
    expect((await erroDe(servicosPagamento.criarPedido([], cliente))).message).toBe('Falha no pagamento')
  })
})

describe('servicosPagamento.consultarConfirmacao', () => {
  const confirmacao = { numero: 1234, itens: [margheritaM], total: 57, cpfMascarado: '***.456.789-**' }

  it('200 pago -> pago + confirmacao; a URL consultada leva só o session_id', async () => {
    const fetchFalso = dublarFetch(respostaJson(200, { estado: 'pago', confirmacao }))
    expect(await servicosPagamento.consultarConfirmacao('cs_test_abc')).toEqual({ estado: 'pago', confirmacao })
    expect(fetchFalso.mock.calls[0][0]).toBe('/api/pedidos/confirmacao?session_id=cs_test_abc')
  })

  it('200 aguardando -> aguardando_pagamento; 404 -> nao_encontrado', async () => {
    dublarFetch(respostaJson(200, { estado: 'aguardando_pagamento' }))
    expect(await servicosPagamento.consultarConfirmacao('cs_test_abc')).toEqual({ estado: 'aguardando_pagamento' })
    dublarFetch(respostaJson(404, { erro: 'pedido_nao_encontrado' }))
    expect(await servicosPagamento.consultarConfirmacao('cs_test_abc')).toEqual({ estado: 'nao_encontrado' })
  })

  it('502, 500 e falha de rede rejeitam (falha transitória)', async () => {
    dublarFetch(respostaJson(502, { erro: 'pagamento_indisponivel' }))
    expect((await erroDe(servicosPagamento.consultarConfirmacao('cs_test_abc'))).message).toBe('Falha no pagamento')
    dublarFetch(respostaJson(500, { erro: 'erro_interno' }))
    expect((await erroDe(servicosPagamento.consultarConfirmacao('cs_test_abc'))).message).toBe('Falha no pagamento')
    dublarFetch(new TypeError('Failed to fetch'))
    expect((await erroDe(servicosPagamento.consultarConfirmacao('cs_test_abc'))).message).toBe('Falha no pagamento')
  })
})

describe('servicosPagamento.recuperarCarrinho', () => {
  it('200 -> itens', async () => {
    const fetchFalso = dublarFetch(respostaJson(200, { itens: [margheritaM] }))
    expect(await servicosPagamento.recuperarCarrinho(REF)).toEqual([margheritaM])
    expect(fetchFalso.mock.calls[0][0]).toBe(`/api/pedidos/carrinho?ref=${REF}`)
  })

  it('404, 500 e falha de rede -> null (nunca rejeita)', async () => {
    dublarFetch(respostaJson(404, { erro: 'pedido_nao_encontrado' }))
    expect(await servicosPagamento.recuperarCarrinho(REF)).toBeNull()
    dublarFetch(respostaJson(500, { erro: 'erro_interno' }))
    expect(await servicosPagamento.recuperarCarrinho(REF)).toBeNull()
    dublarFetch(new TypeError('Failed to fetch'))
    expect(await servicosPagamento.recuperarCarrinho(REF)).toBeNull()
  })
})

describe('servicosPagamento: URL do navegador', () => {
  it('lerRetorno lê window.location.search sem alterar a URL; pode ser chamada duas vezes', () => {
    window.history.replaceState(null, '', '/?pagamento=sucesso&session_id=cs_test_abc')
    expect(servicosPagamento.lerRetorno()).toEqual({ tipo: 'sucesso', idSessao: 'cs_test_abc' })
    expect(servicosPagamento.lerRetorno()).toEqual({ tipo: 'sucesso', idSessao: 'cs_test_abc' })
    expect(window.location.search).toBe('?pagamento=sucesso&session_id=cs_test_abc')
  })

  it('limparUrl deixa só "/" e é idempotente', () => {
    window.history.replaceState(null, '', `/?pagamento=cancelado&ref=${REF}#x`)
    servicosPagamento.limparUrl()
    servicosPagamento.limparUrl()
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/')
    expect(servicosPagamento.lerRetorno()).toBeNull()
  })
})
