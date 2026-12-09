// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import {
  criarContexto,
  lerEntradaPedido,
  limiteDeCorpo,
  origensPermitidas,
  tratar,
  type OpcoesContexto,
} from '../../server/app'
import type { SituacaoSessao } from '../../server/gateway'
import { SEGREDO_WEBHOOK_FICTICIO } from '../apoio/assinarWebhook'
import { CLIENTE_COM_ERROS, CLIENTE_FICTICIO, DADOS_PESSOAIS_FICTICIOS, criarGatewayFalso, criarRelogio } from '../apoio/gatewayFalso'

const PORTA = 3102
const BASE = `http://localhost:${PORTA}`
const CHAVE_FICTICIA = 'rk_test_ficticia'
const PEDIDO_VALIDO = { itens: [{ key: 'margherita-M', qty: 1 }], cliente: CLIENTE_FICTICIO }
const REF_1 = '00000000-0000-4000-8000-000000000001'
const SESSAO_1 = 'cs_test_falso_1'

function montar(opcoes: Partial<OpcoesContexto> = {}) {
  const gateway = criarGatewayFalso()
  const relogio = criarRelogio()
  const fabrica = vi.fn(() => gateway)
  const ctx = criarContexto({
    modo: 'development',
    env: { STRIPE_SECRET_KEY: CHAVE_FICTICIA, STRIPE_WEBHOOK_SECRET: SEGREDO_WEBHOOK_FICTICIO },
    criarGatewayStripe: fabrica,
    agora: relogio.agora,
    gerarRef: relogio.gerarRef,
    ...opcoes,
  })
  return { ctx, gateway, relogio, fabrica }
}

function postPedido(corpo: unknown, cabecalhos: Record<string, string> = {}): Request {
  return new Request(`${BASE}/api/pedidos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...cabecalhos },
    body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
  })
}

function postWebhook(evento: unknown, assinatura: string | null = 'assinatura-valida'): Request {
  return new Request(`${BASE}/api/stripe/webhook`, {
    method: 'POST',
    headers: assinatura === null ? {} : { 'stripe-signature': assinatura },
    body: typeof evento === 'string' ? evento : JSON.stringify(evento),
  })
}

const get = (caminho: string) => new Request(`${BASE}${caminho}`)

const sessaoPaga = (extra: Partial<SituacaoSessao> = {}): SituacaoSessao => ({
  id: SESSAO_1,
  statusPagamento: 'paid',
  totalCentavos: 5700,
  moeda: 'brl',
  ...extra,
})

const eventoPago = (tipo = 'checkout.session.completed', extra: Partial<SituacaoSessao> = {}) => ({
  tipo,
  sessao: sessaoPaga(extra),
})

async function corpoDe(resposta: Response): Promise<unknown> {
  return JSON.parse(await resposta.text())
}

async function esperaErro(resposta: Response, status: number, codigo: string) {
  expect(resposta.status).toBe(status)
  expect(resposta.headers.get('content-type')).toBe('application/json; charset=utf-8')
  expect(await resposta.text()).toBe(`{"erro":"${codigo}"}`)
}

/** Cria um pedido válido e devolve o contexto pronto (1 registro, `aguardando_pagamento`). */
async function comPedidoCriado(opcoes: Partial<OpcoesContexto> = {}) {
  const m = montar(opcoes)
  expect((await tratar(postPedido(PEDIDO_VALIDO), m.ctx, PORTA)).status).toBe(201)
  return m
}

const estadoDoPedido = (m: { ctx: { estado: { pedidos: Map<string, { estado: string }> } } }) =>
  m.ctx.estado.pedidos.get(REF_1)?.estado

// Guarda de log (LGPD): vale para TODOS os testes deste arquivo, inclusive 400, 502, 500 e webhook inválido.
const METODOS_DE_CONSOLE = ['log', 'info', 'warn', 'error', 'debug'] as const
let espioes: MockInstance[] = []
const logsDeErro = () => espioes[3].mock.calls

beforeEach(() => {
  espioes = METODOS_DE_CONSOLE.map((metodo) => vi.spyOn(console, metodo).mockImplementation(() => {}))
})

afterEach(() => {
  // As DUAS formas, concatenadas: String(a) enxerga Error (cujo JSON é "{}"); JSON.stringify(a) enxerga objeto comum.
  const argumentos = espioes.flatMap((espiao) => espiao.mock.calls.flat().map((a) => `${String(a)} ${JSON.stringify(a) ?? ''}`))
  vi.restoreAllMocks()
  for (const argumento of argumentos) {
    for (const proibido of [...DADOS_PESSOAIS_FICTICIOS, '456.789', CHAVE_FICTICIA, SEGREDO_WEBHOOK_FICTICIO]) {
      expect(argumento).not.toContain(proibido)
    }
  }
})

describe('POST /api/pedidos', () => {
  it('feliz: 201 só com a chave url; nenhum log', async () => {
    const { ctx } = montar()
    const resposta = await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA)
    expect(resposta.status).toBe(201)
    expect(resposta.headers.get('content-type')).toBe('application/json; charset=utf-8')
    expect(await corpoDe(resposta)).toEqual({ url: 'https://checkout.stripe.com/c/pay/cs_test_falso_1' })
    expect(espioes.flatMap((e) => e.mock.calls)).toEqual([])
  })

  it('valor adulterado: preco e total vindos do navegador são ignorados (unit_amount 4500)', async () => {
    const { ctx, gateway } = montar()
    const adulterado = {
      itens: [{ key: 'margherita-M', qty: 1, preco: 1, nome: 'x' }],
      cliente: CLIENTE_FICTICIO,
      total: 1,
    }
    expect((await tratar(postPedido(adulterado), ctx, PORTA)).status).toBe(201)
    expect(gateway.criarSessao.mock.calls[0][0].linhas).toEqual([
      { tipo: 'item', nome: 'Margherita da casa', tam: 'M', valorUnitarioCentavos: 4500, quantidade: 1 },
      { tipo: 'entrega', valorUnitarioCentavos: 1200, quantidade: 1 },
    ])
    expect(ctx.estado.pedidos.get(REF_1)?.totalCentavos).toBe(5700)
  })

  it.each([
    ['JSON malformado', '{"itens": ['],
    ['itens vazio', { ...PEDIDO_VALIDO, itens: [] }],
    ['chave desconhecida', { ...PEDIDO_VALIDO, itens: [{ key: 'portuguesa-M', qty: 1 }] }],
    ['qty 0', { ...PEDIDO_VALIDO, itens: [{ key: 'margherita-M', qty: 0 }] }],
    ['cliente inválido', { ...PEDIDO_VALIDO, cliente: CLIENTE_COM_ERROS }],
  ])('400 pedido_invalido: %s', async (_nome, corpo) => {
    const { ctx, gateway } = montar()
    await esperaErro(await tratar(postPedido(corpo), ctx, PORTA), 400, 'pedido_invalido')
    expect(gateway.criarSessao).not.toHaveBeenCalled()
    expect(ctx.estado.pedidos.size).toBe(0)
  })

  it.each<[string, unknown]>([
    ['corpo null', null],
    ['corpo []', []],
    ['corpo "texto"', 'texto'],
    ['corpo {}', {}],
    ['itens ausente', { cliente: CLIENTE_FICTICIO }],
    ['itens null', { itens: null, cliente: CLIENTE_FICTICIO }],
    ['itens {}', { itens: {}, cliente: CLIENTE_FICTICIO }],
    ['itens [null]', { itens: [null], cliente: CLIENTE_FICTICIO }],
    ['itens ["margherita-M"]', { itens: ['margherita-M'], cliente: CLIENTE_FICTICIO }],
    ['key número', { itens: [{ key: 1, qty: 1 }], cliente: CLIENTE_FICTICIO }],
    ['qty string', { itens: [{ key: 'margherita-M', qty: '1' }], cliente: CLIENTE_FICTICIO }],
    ['cliente ausente', { itens: PEDIDO_VALIDO.itens }],
    ['cliente null', { itens: PEDIDO_VALIDO.itens, cliente: null }],
    ['cliente []', { itens: PEDIDO_VALIDO.itens, cliente: [] }],
    ['cliente.nome número', { itens: PEDIDO_VALIDO.itens, cliente: { ...CLIENTE_FICTICIO, nome: 123 } }],
    ['cliente.telefone ausente', { itens: PEDIDO_VALIDO.itens, cliente: { nome: 'Ana Exemplo', querCPF: false, cpf: '' } }],
    ['cliente.querCPF string', { itens: PEDIDO_VALIDO.itens, cliente: { ...CLIENTE_FICTICIO, querCPF: 'sim' } }],
    ['cliente.cpf null', { itens: PEDIDO_VALIDO.itens, cliente: { ...CLIENTE_FICTICIO, cpf: null } }],
  ])('forma da entrada, 400 sem chamar o gateway: %s', async (_nome, corpo) => {
    const { ctx, gateway } = montar()
    // JSON.stringify direto: 'texto' tem de chegar como a string JSON "texto", não como JSON malformado
    await esperaErro(await tratar(postPedido(JSON.stringify(corpo)), ctx, PORTA), 400, 'pedido_invalido')
    expect(lerEntradaPedido(corpo)).toBeNull()
    expect(gateway.criarSessao).not.toHaveBeenCalled()
  })

  it('lerEntradaPedido devolve cópias só com os campos esperados', () => {
    const entrada = lerEntradaPedido({
      itens: [{ key: 'margherita-M', qty: 1, preco: 1 }],
      cliente: { ...CLIENTE_FICTICIO, extra: 'x' },
      total: 1,
    })
    expect(entrada).toEqual(PEDIDO_VALIDO)
  })

  it('limite de corpo: 10 KB passa, 10 KB + 1 byte dá 413 (fonte única: limiteDeCorpo)', async () => {
    expect(limiteDeCorpo('POST', '/api/pedidos')).toBe(10 * 1024)
    expect(limiteDeCorpo('POST', '/api/stripe/webhook')).toBe(256 * 1024)
    expect(limiteDeCorpo('GET', '/api/pedidos/confirmacao')).toBe(0)
    expect(limiteDeCorpo('DELETE', '/api/pedidos')).toBe(0)
    const json = JSON.stringify(PEDIDO_VALIDO)
    const noLimite = json + ' '.repeat(10 * 1024 - Buffer.byteLength(json))
    const { ctx, gateway } = montar()
    expect((await tratar(postPedido(noLimite), ctx, PORTA)).status).toBe(201)
    await esperaErro(await tratar(postPedido(`${noLimite} `), ctx, PORTA), 413, 'corpo_grande_demais')
    expect(gateway.criarSessao).toHaveBeenCalledTimes(1)
  })

  it('415 com text/plain e sem Content-Type; parâmetros e maiúsculas no tipo de mídia são aceitos', async () => {
    const { ctx } = montar()
    const json = JSON.stringify(PEDIDO_VALIDO)
    await esperaErro(await tratar(postPedido(json, { 'Content-Type': 'text/plain' }), ctx, PORTA), 415, 'tipo_nao_suportado')
    const semTipo = new Request(`${BASE}/api/pedidos`, { method: 'POST', body: Buffer.from(json) })
    expect(semTipo.headers.get('content-type')).toBeNull()
    await esperaErro(await tratar(semTipo, ctx, PORTA), 415, 'tipo_nao_suportado')
    expect((await tratar(postPedido(json, { 'Content-Type': 'application/json; charset=utf-8' }), ctx, PORTA)).status).toBe(201)
    expect((await tratar(postPedido(json, { 'Content-Type': 'Application/JSON' }), ctx, PORTA)).status).toBe(201)
  })

  it('origensPermitidas(porta): só os dois loopbacks da porta', () => {
    expect(origensPermitidas(3102)).toEqual(['http://localhost:3102', 'http://127.0.0.1:3102'])
  })

  it.each([
    ['http://exemplo.invalid'],
    ['http://localhost:3100'], // porta errada
    ['https://localhost:3102'], // esquema errado
    ['http://localhost:3102.evil.example'],
    ['http://localhost:31020'],
    ['http://localhost:3102/'],
  ])('outra origem: Origin %s -> 403 e o gateway não é chamado', async (origem) => {
    const { ctx, gateway } = montar()
    await esperaErro(await tratar(postPedido(PEDIDO_VALIDO, { Origin: origem }), ctx, PORTA), 403, 'origem_nao_permitida')
    expect(gateway.criarSessao).not.toHaveBeenCalled()
  })

  it.each<[string, Record<string, string>, string]>([
    ['Origin localhost', { Origin: 'http://localhost:3102' }, 'http://localhost:3102/'],
    ['Origin 127.0.0.1', { Origin: 'http://127.0.0.1:3102' }, 'http://127.0.0.1:3102/'],
    ['sem Origin', {}, 'http://localhost:3102/'],
  ])('origem das URLs de retorno: %s; o cabeçalho Host nunca é usado', async (_nome, cabecalhos, prefixo) => {
    const { ctx, gateway } = montar()
    const resposta = await tratar(postPedido(PEDIDO_VALIDO, { ...cabecalhos, Host: 'evil.invalid' }), ctx, PORTA)
    expect(resposta.status).toBe(201)
    const { urlSucesso, urlCancelado } = gateway.criarSessao.mock.calls[0][0]
    expect(urlSucesso).toBe(`${prefixo}?pagamento=sucesso&session_id={CHECKOUT_SESSION_ID}`)
    expect(urlCancelado).toBe(`${prefixo}?pagamento=cancelado&ref=${REF_1}`)
    expect(urlSucesso + urlCancelado).not.toContain('evil.invalid')
  })

  it('OPTIONS /api/pedidos -> 404 sem cabeçalho CORS', async () => {
    const { ctx } = montar()
    const resposta = await tratar(new Request(`${BASE}/api/pedidos`, { method: 'OPTIONS' }), ctx, PORTA)
    await esperaErro(resposta, 404, 'rota_nao_encontrada')
    expect([...resposta.headers.keys()].filter((nome) => nome.startsWith('access-control-'))).toEqual([])
  })

  it('502 quando o gateway rejeita; nada é guardado', async () => {
    const { ctx, gateway } = montar()
    gateway.criarSessao.mockRejectedValueOnce(new Error('rede'))
    await esperaErro(await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA), 502, 'pagamento_indisponivel')
    expect(ctx.estado.pedidos.size).toBe(0)
  })

  it.each([[undefined], [''], ['rk_live_ficticia'], ['sk_live_ficticia'], ['pk_test_ficticia'], ['chave-qualquer'], ['xsk_test_ficticia'], ['pk_live_sk_test_x']])(
    'chave %j -> 503 pagamento_nao_configurado, fábrica não chamada, log de código fixo',
    async (chave) => {
      const { ctx, fabrica } = montar({ env: { STRIPE_SECRET_KEY: chave, STRIPE_WEBHOOK_SECRET: SEGREDO_WEBHOOK_FICTICIO } })
      await esperaErro(await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA), 503, 'pagamento_nao_configurado')
      expect(fabrica).not.toHaveBeenCalled()
      expect(logsDeErro()).toEqual([['[pagamento] chave_recusada']])
    },
  )

  it.each([['rk_test_ficticia'], ['sk_test_ficticia']])('chave %s -> 201; a fábrica recebe a chave e o segredo', async (chave) => {
    const { ctx, fabrica } = montar({ env: { STRIPE_SECRET_KEY: chave, STRIPE_WEBHOOK_SECRET: SEGREDO_WEBHOOK_FICTICIO } })
    expect((await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA)).status).toBe(201)
    expect(fabrica).toHaveBeenCalledTimes(1)
    expect(fabrica).toHaveBeenCalledWith({ chave, segredoWebhook: SEGREDO_WEBHOOK_FICTICIO, idLogo: '' })
  })

  it('STRIPE_LOGO_FILE no env -> a fábrica recebe idLogo com o valor', async () => {
    const { ctx, fabrica } = montar({
      env: { STRIPE_SECRET_KEY: CHAVE_FICTICIA, STRIPE_WEBHOOK_SECRET: SEGREDO_WEBHOOK_FICTICIO, STRIPE_LOGO_FILE: 'file_Ficticio123' },
    })
    expect((await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA)).status).toBe(201)
    expect(fabrica).toHaveBeenCalledTimes(1)
    expect(fabrica).toHaveBeenCalledWith({ chave: CHAVE_FICTICIA, segredoWebhook: SEGREDO_WEBHOOK_FICTICIO, idLogo: 'file_Ficticio123' })
  })

  it('modo e2e: env ignorado, fábrica real nunca chamada, a url é a do dublê', async () => {
    const duble = criarGatewayFalso()
    duble.criarSessao.mockResolvedValueOnce({ id: 'cs_test_e2e_1', url: 'https://checkout.stripe.com/c/pay/cs_test_e2e_1' })
    const { ctx, fabrica } = montar({
      modo: 'e2e',
      env: { STRIPE_SECRET_KEY: CHAVE_FICTICIA, STRIPE_WEBHOOK_SECRET: 'x', STRIPE_LOGO_FILE: 'file_Ficticio123' },
      gatewayDuble: duble,
    })
    const resposta = await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA)
    expect(await corpoDe(resposta)).toEqual({ url: 'https://checkout.stripe.com/c/pay/cs_test_e2e_1' })
    expect(fabrica).not.toHaveBeenCalled()
  })

  it('modo e2e sem dublê: 503 (nunca cai no gateway real)', async () => {
    const { ctx, fabrica } = montar({ modo: 'e2e' })
    await esperaErro(await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA), 503, 'pagamento_nao_configurado')
    expect(fabrica).not.toHaveBeenCalled()
  })
})

describe('catch-all: erro inesperado vira 500 de código fixo', () => {
  it('gateway LANÇA de forma síncrona um erro com o corpo recebido na message', async () => {
    const { ctx, gateway } = montar()
    gateway.criarSessao.mockImplementationOnce(() => {
      throw new Error(`falhou com ${JSON.stringify(PEDIDO_VALIDO)}`)
    })
    await esperaErro(await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA), 500, 'erro_interno')
    expect(logsDeErro()).toEqual([['[pagamento] erro_interno']])
  })

  it('consultarSessao devolve undefined', async () => {
    const m = await comPedidoCriado()
    m.gateway.consultarSessao.mockResolvedValueOnce(undefined as unknown as SituacaoSessao)
    await esperaErro(await tratar(get(`/api/pedidos/confirmacao?session_id=${SESSAO_1}`), m.ctx, PORTA), 500, 'erro_interno')
    expect(logsDeErro()).toEqual([['[pagamento] erro_interno']])
  })

  it('verificarEvento lança erro que NÃO é de assinatura', async () => {
    const m = await comPedidoCriado()
    m.gateway.verificarEvento.mockImplementationOnce(() => {
      throw new TypeError('inesperado')
    })
    await esperaErro(await tratar(postWebhook(eventoPago()), m.ctx, PORTA), 500, 'erro_interno')
    expect(estadoDoPedido(m)).toBe('aguardando_pagamento')
  })
})

describe('GET /api/pedidos/confirmacao', () => {
  it('id desconhecido ou fora do formato -> 404 e o gateway NÃO é consultado', async () => {
    const m = await comPedidoCriado()
    for (const id of ['cs_test_inexistente', 'pi_123', '<script>', `cs_${'a'.repeat(201)}`, '']) {
      const resposta = await tratar(get(`/api/pedidos/confirmacao?session_id=${encodeURIComponent(id)}`), m.ctx, PORTA)
      await esperaErro(resposta, 404, 'pedido_nao_encontrado')
    }
    await esperaErro(await tratar(get('/api/pedidos/confirmacao'), m.ctx, PORTA), 404, 'pedido_nao_encontrado')
    expect(m.gateway.consultarSessao).not.toHaveBeenCalled()
  })

  it('unpaid -> { estado: aguardando_pagamento } e nenhuma outra chave', async () => {
    const m = await comPedidoCriado()
    const resposta = await tratar(get(`/api/pedidos/confirmacao?session_id=${SESSAO_1}`), m.ctx, PORTA)
    expect(resposta.status).toBe(200)
    expect(await resposta.text()).toBe('{"estado":"aguardando_pagamento"}')
  })

  it('paid -> pago com o resumo (CPF mascarado); a 2ª consulta não chama o gateway', async () => {
    const m = await comPedidoCriado()
    m.gateway.situacoes.set(SESSAO_1, sessaoPaga())
    const resposta = await tratar(get(`/api/pedidos/confirmacao?session_id=${SESSAO_1}`), m.ctx, PORTA)
    expect(resposta.status).toBe(200)
    const texto = await resposta.text()
    expect(JSON.parse(texto)).toEqual({
      estado: 'pago',
      confirmacao: {
        numero: 1234,
        itens: [{ key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }],
        total: 57,
        cpfMascarado: '***.456.789-**',
      },
    })
    for (const dado of DADOS_PESSOAIS_FICTICIOS) expect(texto).not.toContain(dado)
    await tratar(get(`/api/pedidos/confirmacao?session_id=${SESSAO_1}`), m.ctx, PORTA)
    expect(m.gateway.consultarSessao).toHaveBeenCalledTimes(1)
  })

  it('gateway rejeita -> 502', async () => {
    const m = await comPedidoCriado()
    m.gateway.consultarSessao.mockRejectedValueOnce(new Error('rede'))
    await esperaErro(await tratar(get(`/api/pedidos/confirmacao?session_id=${SESSAO_1}`), m.ctx, PORTA), 502, 'pagamento_indisponivel')
  })

  it('valor divergente informado pelo Stripe -> continua aguardando; log só do código fixo', async () => {
    const m = await comPedidoCriado()
    m.gateway.situacoes.set(SESSAO_1, sessaoPaga({ totalCentavos: 100 }))
    const resposta = await tratar(get(`/api/pedidos/confirmacao?session_id=${SESSAO_1}`), m.ctx, PORTA)
    expect(await corpoDe(resposta)).toEqual({ estado: 'aguardando_pagamento' })
    expect(logsDeErro()).toEqual([['[pagamento] valor_divergente']])
  })
})

describe('GET /api/pedidos/carrinho', () => {
  it('200 com os itens enquanto aguarda; não devolve dado do cliente', async () => {
    const m = await comPedidoCriado()
    const resposta = await tratar(get(`/api/pedidos/carrinho?ref=${REF_1}`), m.ctx, PORTA)
    expect(resposta.status).toBe(200)
    expect(await corpoDe(resposta)).toEqual({
      itens: [{ key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }],
    })
  })

  it('ref desconhecido, malformado, ausente ou de pedido pago -> 404', async () => {
    const m = await comPedidoCriado()
    for (const consulta of ['?ref=00000000-0000-4000-8000-999999999999', '?ref=1234', '?ref=', '']) {
      await esperaErro(await tratar(get(`/api/pedidos/carrinho${consulta}`), m.ctx, PORTA), 404, 'pedido_nao_encontrado')
    }
    await tratar(postWebhook(eventoPago()), m.ctx, PORTA)
    await esperaErro(await tratar(get(`/api/pedidos/carrinho?ref=${REF_1}`), m.ctx, PORTA), 404, 'pedido_nao_encontrado')
  })
})

describe('POST /api/stripe/webhook', () => {
  it('assinatura inválida ou ausente -> 400, nenhum estado muda, log de código fixo', async () => {
    const m = await comPedidoCriado()
    await esperaErro(await tratar(postWebhook(eventoPago(), 'assinatura-errada'), m.ctx, PORTA), 400, 'assinatura_invalida')
    await esperaErro(await tratar(postWebhook(eventoPago(), null), m.ctx, PORTA), 400, 'assinatura_invalida')
    expect(estadoDoPedido(m)).toBe('aguardando_pagamento')
    expect(logsDeErro()).toEqual([['[pagamento] assinatura_invalida'], ['[pagamento] assinatura_invalida']])
  })

  it('o gateway recebe os bytes crus do corpo e o cabeçalho stripe-signature', async () => {
    const m = await comPedidoCriado()
    const cru = '{"tipo" :  "outro.evento", "sessao": null, "obs": "ção"}'
    await tratar(postWebhook(cru), m.ctx, PORTA)
    const [corpo, assinatura] = m.gateway.verificarEvento.mock.calls[0]
    expect(Buffer.isBuffer(corpo)).toBe(true)
    expect(corpo.equals(Buffer.from(cru, 'utf8'))).toBe(true)
    expect(assinatura).toBe('assinatura-valida')
  })

  it.each([['checkout.session.completed'], ['checkout.session.async_payment_succeeded']])('%s paid -> 200 e pago', async (tipo) => {
    const m = await comPedidoCriado()
    const resposta = await tratar(postWebhook(eventoPago(tipo)), m.ctx, PORTA)
    expect(resposta.status).toBe(200)
    expect(await resposta.text()).toBe('{"recebido":true}')
    expect(estadoDoPedido(m)).toBe('pago')
  })

  it('completed com unpaid -> 200 e continua aguardando', async () => {
    const m = await comPedidoCriado()
    const resposta = await tratar(postWebhook(eventoPago('checkout.session.completed', { statusPagamento: 'unpaid' })), m.ctx, PORTA)
    expect(resposta.status).toBe(200)
    expect(estadoDoPedido(m)).toBe('aguardando_pagamento')
  })

  it('sessão desconhecida e evento de outro tipo -> 200 sem efeito', async () => {
    const m = await comPedidoCriado()
    const deOutraSessao = eventoPago('checkout.session.completed', { id: 'cs_test_de_outra_conta' })
    expect((await tratar(postWebhook(deOutraSessao), m.ctx, PORTA)).status).toBe(200)
    expect((await tratar(postWebhook(eventoPago('payment_intent.succeeded')), m.ctx, PORTA)).status).toBe(200)
    expect((await tratar(postWebhook({ tipo: 'charge.updated', sessao: null }), m.ctx, PORTA)).status).toBe(200)
    expect(estadoDoPedido(m)).toBe('aguardando_pagamento')
  })

  it('mesmo evento duas vezes -> 200 nas duas e continua pago', async () => {
    const m = await comPedidoCriado()
    expect((await tratar(postWebhook(eventoPago()), m.ctx, PORTA)).status).toBe(200)
    expect((await tratar(postWebhook(eventoPago()), m.ctx, PORTA)).status).toBe(200)
    expect(estadoDoPedido(m)).toBe('pago')
  })

  it('sem STRIPE_WEBHOOK_SECRET -> 503 e o evento não é verificado nem aplicado', async () => {
    const m = await comPedidoCriado({ env: { STRIPE_SECRET_KEY: CHAVE_FICTICIA } })
    await esperaErro(await tratar(postWebhook(eventoPago()), m.ctx, PORTA), 503, 'pagamento_nao_configurado')
    expect(m.gateway.verificarEvento).not.toHaveBeenCalled()
    expect(estadoDoPedido(m)).toBe('aguardando_pagamento')
  })

  it('limite de corpo: 256 KB passa, 256 KB + 1 byte dá 413', async () => {
    const m = await comPedidoCriado()
    const json = JSON.stringify({ tipo: 'outro.evento', sessao: null })
    const noLimite = json + ' '.repeat(256 * 1024 - Buffer.byteLength(json))
    expect((await tratar(postWebhook(noLimite), m.ctx, PORTA)).status).toBe(200)
    await esperaErro(await tratar(postWebhook(`${noLimite} `), m.ctx, PORTA), 413, 'corpo_grande_demais')
    expect(m.gateway.verificarEvento).toHaveBeenCalledTimes(1)
  })
})

describe('rotas e descarte', () => {
  it.each([
    ['GET', '/api/nada'],
    ['DELETE', '/api/pedidos'],
    ['GET', '/api/pedidos'],
    ['POST', '/api/pedidos/confirmacao'],
    ['GET', '/api'],
  ])('%s %s -> 404 rota_nao_encontrada', async (metodo, caminho) => {
    const { ctx } = montar()
    await esperaErro(await tratar(new Request(`${BASE}${caminho}`, { method: metodo }), ctx, PORTA), 404, 'rota_nao_encontrada')
  })

  it('registro com mais de 24 h some na requisição seguinte', async () => {
    const m = await comPedidoCriado()
    m.relogio.avancar(24 * 60 * 60 * 1000 - 60_000)
    expect((await tratar(get(`/api/pedidos/carrinho?ref=${REF_1}`), m.ctx, PORTA)).status).toBe(200)
    m.relogio.avancar(60_000 + 1)
    await esperaErro(await tratar(get(`/api/pedidos/carrinho?ref=${REF_1}`), m.ctx, PORTA), 404, 'pedido_nao_encontrado')
    expect(m.ctx.estado.pedidos.size).toBe(0)
  })
})
