// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ehErroAssinatura, type PedidoParaCobrar } from '../../server/gateway'
import { criarGatewayStripe, criarVerificadorDeEvento, type ClienteStripe, type ConfigStripe } from '../../server/gatewayStripe'
import { confirmarPagamento, type RegistroPedido } from '../../server/pedidos'
import { SEGREDO_WEBHOOK_FICTICIO, assinarWebhook } from '../apoio/assinarWebhook'
import { DADOS_PESSOAIS_FICTICIOS } from '../apoio/gatewayFalso'

const SESSAO = { id: 'cs_test_abc', payment_status: 'paid', amount_total: 5700, currency: 'brl' }
// Corpo com espaçamento fora do padrão e acento: a assinatura vale para ESTES bytes, não para o JSON reserializado.
const CORPO = `{"id": "evt_test_1",  "type": "checkout.session.completed", "data": {"object": ${JSON.stringify({
  ...SESSAO,
  customer_details: { email: 'ana@exemplo.invalid', name: 'Ana Exemplo' },
})}}, "obs": "confirmação"}`
const corpoCru = Buffer.from(CORPO, 'utf8')

function capturarErro(f: () => unknown): unknown {
  try {
    f()
  } catch (erro) {
    return erro
  }
  throw new Error('a função não lançou')
}

function clienteFalso() {
  const create = vi.fn<ClienteStripe['checkout']['sessions']['create']>(async () => ({
    id: 'cs_test_abc',
    url: 'https://checkout.stripe.com/c/pay/cs_test_abc#fragmento',
  }))
  const retrieve = vi.fn<ClienteStripe['checkout']['sessions']['retrieve']>()
  const cliente: ClienteStripe = { checkout: { sessions: { create, retrieve } } }
  return { cliente, create, retrieve }
}

const PEDIDO: PedidoParaCobrar = {
  ref: '00000000-0000-4000-8000-000000000001',
  numero: 1234,
  linhas: [
    { tipo: 'item', nome: 'Margherita da casa', tam: 'M', valorUnitarioCentavos: 4500, quantidade: 2 },
    { tipo: 'item', nome: 'Calabresa da Dona', tam: 'G', valorUnitarioCentavos: 6000, quantidade: 1 },
    { tipo: 'entrega', valorUnitarioCentavos: 1200, quantidade: 1 },
  ],
  urlSucesso: 'http://localhost:3102/?pagamento=sucesso&session_id={CHECKOUT_SESSION_ID}',
  urlCancelado: 'http://localhost:3102/?pagamento=cancelado&ref=00000000-0000-4000-8000-000000000001',
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criarVerificadorDeEvento (biblioteca oficial, sem rede e sem STRIPE_SECRET_KEY)', () => {
  const verificar = criarVerificadorDeEvento(SEGREDO_WEBHOOK_FICTICIO)

  it('assinatura certa -> devolve o tipo e só os 4 campos da sessão', () => {
    const evento = verificar(corpoCru, assinarWebhook(corpoCru, SEGREDO_WEBHOOK_FICTICIO))
    expect(evento).toEqual({
      tipo: 'checkout.session.completed',
      sessao: { id: 'cs_test_abc', statusPagamento: 'paid', totalCentavos: 5700, moeda: 'brl' },
    })
    expect(JSON.stringify(evento)).not.toContain('exemplo.invalid')
  })

  it('status de pagamento desconhecido no evento -> unpaid (falha fechado)', () => {
    const novo = Buffer.from(
      JSON.stringify({ id: 'evt_test_3', type: 'checkout.session.completed', data: { object: { ...SESSAO, payment_status: 'status_que_nao_existe' } } }),
    )
    expect(verificar(novo, assinarWebhook(novo, SEGREDO_WEBHOOK_FICTICIO)).sessao?.statusPagamento).toBe('unpaid')
  })

  it('evento de outro tipo -> sessao null', () => {
    const outro = Buffer.from(JSON.stringify({ id: 'evt_test_2', type: 'payment_intent.succeeded', data: { object: SESSAO } }))
    expect(verificar(outro, assinarWebhook(outro, SEGREDO_WEBHOOK_FICTICIO))).toEqual({
      tipo: 'payment_intent.succeeded',
      sessao: null,
    })
  })

  const agora = () => Math.floor(Date.now() / 1000)
  const trocado = Buffer.from(CORPO.replace('evt_test_1', 'evt_test_2'), 'utf8') // 1 byte diferente, JSON ainda válido

  it.each<[string, Buffer, () => string | null]>([
    ['segredo errado', corpoCru, () => assinarWebhook(corpoCru, 'outro-segredo-ficticio')],
    ['1 byte do corpo trocado', trocado, () => assinarWebhook(corpoCru, SEGREDO_WEBHOOK_FICTICIO)],
    ['corpo reserializado', Buffer.from(JSON.stringify(JSON.parse(CORPO))), () => assinarWebhook(corpoCru, SEGREDO_WEBHOOK_FICTICIO)],
    ['cabeçalho ausente', corpoCru, () => null],
    ['cabeçalho vazio', corpoCru, () => ''],
    ['carimbo de 6 minutos atrás', corpoCru, () => assinarWebhook(corpoCru, SEGREDO_WEBHOOK_FICTICIO, { carimbo: agora() - 360 })],
    ['só v0=', corpoCru, () => assinarWebhook(corpoCru, SEGREDO_WEBHOOK_FICTICIO, { esquema: 'v0' })],
  ])('recusa: %s -> ErroAssinatura', (_nome, corpo, assinatura) => {
    const erro = capturarErro(() => verificar(corpo, assinatura()))
    expect(ehErroAssinatura(erro)).toBe(true)
  })

  it('o ErroAssinatura não tem cause nem carrega o corpo ou o cabeçalho', () => {
    const cabecalho = assinarWebhook(corpoCru, 'outro-segredo-ficticio')
    const erro = capturarErro(() => verificar(corpoCru, cabecalho)) as Error
    expect(erro.message).toBe('Assinatura inválida')
    expect(erro.cause).toBeUndefined()
    const texto = `${String(erro)} ${JSON.stringify(erro)} ${JSON.stringify(Object.getOwnPropertyNames(erro).filter((n) => n !== 'stack').map((n) => (erro as unknown as Record<string, unknown>)[n]))}`
    for (const proibido of [cabecalho, 'evt_test_1', 'exemplo.invalid', 'Ana Exemplo', SEGREDO_WEBHOOK_FICTICIO]) {
      expect(texto).not.toContain(proibido)
    }
  })
})

describe('criarGatewayStripe', () => {
  const montar = () => {
    const falso = clienteFalso()
    const criarCliente = vi.fn<NonNullable<ConfigStripe['criarCliente']>>(() => falso.cliente)
    const gateway = criarGatewayStripe({ chave: 'rk_test_ficticia', segredoWebhook: SEGREDO_WEBHOOK_FICTICIO, criarCliente })
    return { ...falso, criarCliente, gateway }
  }

  it('L-2: a fábrica do cliente é chamada uma vez, com a chave e EXATAMENTE { timeout: 10000, maxNetworkRetries: 1 }', () => {
    const { criarCliente } = montar()
    expect(criarCliente).toHaveBeenCalledTimes(1)
    const [chave, opcoes] = criarCliente.mock.calls[0]
    expect(chave).toBe('rk_test_ficticia')
    expect(opcoes).toEqual({ timeout: 10000, maxNetworkRetries: 1 })
    expect(Object.keys(opcoes).sort()).toEqual(['maxNetworkRetries', 'timeout'])
  })

  it('L-2: sem fábrica injetada, o cliente real nasce sem rede e sem lançar', () => {
    const gateway = criarGatewayStripe({ chave: 'rk_test_ficticia', segredoWebhook: SEGREDO_WEBHOOK_FICTICIO })
    expect(typeof gateway.criarSessao).toBe('function')
  })

  it('criarSessao envia EXATAMENTE os parâmetros da spec e devolve id + url', async () => {
    const { gateway, create } = montar()
    expect(await gateway.criarSessao(PEDIDO)).toEqual({
      id: 'cs_test_abc',
      url: 'https://checkout.stripe.com/c/pay/cs_test_abc#fragmento',
    })
    expect(create).toHaveBeenCalledTimes(1)
    const params = create.mock.calls[0][0]
    expect(params).toEqual({
      mode: 'payment',
      ui_mode: 'hosted_page',
      line_items: [
        {
          price_data: {
            currency: 'brl',
            product_data: { name: 'Margherita da casa', description: 'Tamanho M · 6 fatias' },
            unit_amount: 4500,
          },
          quantity: 2,
        },
        {
          price_data: {
            currency: 'brl',
            product_data: { name: 'Calabresa da Dona', description: 'Tamanho G · 8 fatias' },
            unit_amount: 6000,
          },
          quantity: 1,
        },
        { price_data: { currency: 'brl', product_data: { name: 'Entrega' }, unit_amount: 1200 }, quantity: 1 },
      ],
      success_url: 'http://localhost:3102/?pagamento=sucesso&session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'http://localhost:3102/?pagamento=cancelado&ref=00000000-0000-4000-8000-000000000001',
      client_reference_id: '00000000-0000-4000-8000-000000000001',
      metadata: { pedido: '1234' },
      integration_identifier: 'donamassa_checkout_hospedado_qkzvbrtm',
      branding_settings: {
        display_name: 'Pizzaria Dona Massa',
        button_color: '#A62B1F',
        background_color: '#F6EDDC',
        border_style: 'rounded',
        font_family: 'lato',
      },
    })
    expect(Object.keys(params.branding_settings ?? {}).sort()).toEqual([
      'background_color',
      'border_style',
      'button_color',
      'display_name',
      'font_family',
    ])
    for (const chave of ['payment_method_types', 'customer_email', 'customer', 'shipping_options', 'expires_at', 'locale']) {
      expect(params).not.toHaveProperty(chave)
    }
    const texto = JSON.stringify(params)
    for (const dado of DADOS_PESSOAIS_FICTICIOS) expect(texto).not.toContain(dado)
  })

  it('consultarSessao devolve só os 4 campos, mesmo com customer_details na sessão', async () => {
    const { gateway, retrieve } = montar()
    retrieve.mockResolvedValueOnce({
      ...SESSAO,
      payment_status: 'unpaid',
      customer_details: { email: 'ana@exemplo.invalid' },
    } as Awaited<ReturnType<ClienteStripe['checkout']['sessions']['retrieve']>>)
    const situacao = await gateway.consultarSessao('cs_test_abc')
    expect(retrieve).toHaveBeenCalledWith('cs_test_abc')
    expect(situacao).toEqual({ id: 'cs_test_abc', statusPagamento: 'unpaid', totalCentavos: 5700, moeda: 'brl' })
    expect(Object.keys(situacao).sort()).toEqual(['id', 'moeda', 'statusPagamento', 'totalCentavos'])
  })

  it.each(['status_que_nao_existe', '', 'PAID', 'processing'])(
    'falha fechado: payment_status %j vira unpaid e NÃO confirma o pedido',
    async (status) => {
      const { gateway, retrieve } = montar()
      retrieve.mockResolvedValueOnce({ ...SESSAO, payment_status: status })
      const situacao = await gateway.consultarSessao('cs_test_abc')
      expect(situacao.statusPagamento).toBe('unpaid')
      const registro: RegistroPedido = {
        ref: PEDIDO.ref,
        idSessao: 'cs_test_abc',
        confirmacao: { numero: 1234, itens: [], total: 57, cpfMascarado: null },
        totalCentavos: 5700,
        estado: 'aguardando_pagamento',
        criadoEm: 0,
      }
      confirmarPagamento(registro, situacao)
      expect(registro.estado).toBe('aguardando_pagamento')
    },
  )

  it.each(['paid', 'no_payment_required'])('payment_status %s é repassado como está', async (status) => {
    const { gateway, retrieve } = montar()
    retrieve.mockResolvedValueOnce({ ...SESSAO, payment_status: status })
    expect((await gateway.consultarSessao('cs_test_abc')).statusPagamento).toBe(status)
  })

  it('falha do Stripe: rejeita com mensagem fixa e loga só type/code', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { gateway, create, retrieve } = montar()
    const erroDoSdk = Object.assign(new Error('No such session para Ana Exemplo rk_test_ficticia'), {
      type: 'StripeInvalidRequestError',
      code: 'resource_missing',
      raw: { message: 'Ana Exemplo' },
    })
    create.mockRejectedValueOnce(erroDoSdk)
    retrieve.mockRejectedValueOnce(Object.assign(new Error('x'), { type: 'tipo com espaço', code: 42 }))
    const erro = await gateway.criarSessao(PEDIDO).catch((e: unknown) => e as Error)
    expect(erro).toBeInstanceOf(Error)
    expect((erro as Error).message).toBe('Falha no gateway de pagamento')
    expect((erro as Error).cause).toBeUndefined()
    await expect(gateway.consultarSessao('cs_test_abc')).rejects.toThrow('Falha no gateway de pagamento')
    expect(log.mock.calls).toEqual([
      ['[pagamento] stripe_falhou StripeInvalidRequestError/resource_missing'],
      ['[pagamento] stripe_falhou -/-'],
    ])
  })

  it('sessão criada sem url -> rejeita (vira 502 na rota)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { gateway, create } = montar()
    create.mockResolvedValueOnce({ id: 'cs_test_abc', url: null })
    await expect(gateway.criarSessao(PEDIDO)).rejects.toThrow('Falha no gateway de pagamento')
    create.mockResolvedValueOnce({ id: 'cs_test_abc' } as unknown as { id: string; url: string | null }) // url AUSENTE
    await expect(gateway.criarSessao(PEDIDO)).rejects.toThrow('Falha no gateway de pagamento')
  })

  it.each([['http://checkout.stripe.com/c/pay/cs_test_abc'], ['javascript:alert(1)'], [''], ['isto não é uma URL']])(
    'L-3: url %j (esquema diferente de https: ou inválida) -> falha do gateway',
    async (url) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { gateway, create } = montar()
      create.mockResolvedValueOnce({ id: 'cs_test_abc', url })
      await expect(gateway.criarSessao(PEDIDO)).rejects.toThrow('Falha no gateway de pagamento')
    },
  )

  it('L-3: https: devolve a url (o host não é fixado: o Checkout admite domínio customizado)', async () => {
    const { gateway, create } = montar()
    create.mockResolvedValueOnce({ id: 'cs_test_abc', url: 'https://checkout.stripe.com/c/pay/cs_test_abc#x' })
    expect(await gateway.criarSessao(PEDIDO)).toEqual({ id: 'cs_test_abc', url: 'https://checkout.stripe.com/c/pay/cs_test_abc#x' })
    create.mockResolvedValueOnce({ id: 'cs_test_def', url: 'https://pagamento.exemplo.invalid/pay/cs_test_def' })
    expect((await gateway.criarSessao(PEDIDO)).url).toBe('https://pagamento.exemplo.invalid/pay/cs_test_def')
  })

  it('verificarEvento do gateway é o mesmo verificador', () => {
    const { gateway } = montar()
    expect(gateway.verificarEvento(corpoCru, assinarWebhook(corpoCru, SEGREDO_WEBHOOK_FICTICIO)).tipo).toBe('checkout.session.completed')
    expect(ehErroAssinatura(capturarErro(() => gateway.verificarEvento(corpoCru, null)))).toBe(true)
  })
})

describe('criarGatewayStripe com logo (STRIPE_LOGO_FILE, spec 2026-12-02)', () => {
  const montarComLogo = (idLogo?: string) => {
    const falso = clienteFalso()
    const config: ConfigStripe = { chave: 'rk_test_ficticia', segredoWebhook: SEGREDO_WEBHOOK_FICTICIO, criarCliente: () => falso.cliente }
    if (idLogo !== undefined) config.idLogo = idLogo
    return { ...falso, gateway: criarGatewayStripe(config) }
  }

  it('idLogo válido -> branding_settings com logo { type: file } e SEM icon; o resto de params não muda', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const comLogo = montarComLogo('file_Ficticio123')
    await comLogo.gateway.criarSessao(PEDIDO)
    const params = comLogo.create.mock.calls[0][0]
    expect(params.branding_settings).toEqual({
      display_name: 'Pizzaria Dona Massa',
      button_color: '#A62B1F',
      background_color: '#F6EDDC',
      border_style: 'rounded',
      font_family: 'lato',
      logo: { type: 'file', file: 'file_Ficticio123' },
    })
    expect(Object.keys(params.branding_settings ?? {}).sort()).toEqual([
      'background_color',
      'border_style',
      'button_color',
      'display_name',
      'font_family',
      'logo',
    ])
    const semLogo = montarComLogo()
    await semLogo.gateway.criarSessao(PEDIDO)
    expect({ ...params, branding_settings: undefined }).toEqual({ ...semLogo.create.mock.calls[0][0], branding_settings: undefined })
    expect(log).not.toHaveBeenCalled()
    const texto = JSON.stringify(params)
    for (const dado of DADOS_PESSOAIS_FICTICIOS) expect(texto).not.toContain(dado)
  })

  it.each([
    ['file_'],
    ['arquivo_abc'],
    ['FILE_abc'],
    [' file_abc'],
    ['file_abc '],
    ['file_abc\n'],
    ['file_ab-c'],
    ['file_abc/../x'],
    ['https://exemplo.invalid/logo.png'],
    ['file_' + 'a'.repeat(201)],
  ])('idLogo inválido %j -> sem logo e UM log logo_ignorado, sem o valor', async (idLogo) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { gateway, create } = montarComLogo(idLogo)
    await gateway.criarSessao(PEDIDO)
    expect(Object.keys(create.mock.calls[0][0].branding_settings ?? {}).sort()).toEqual([
      'background_color',
      'border_style',
      'button_color',
      'display_name',
      'font_family',
    ])
    expect(log.mock.calls).toEqual([['[pagamento] logo_ignorado']])
  })

  it.each([['vazio', ''], ['ausente', undefined]])('idLogo %s -> sem logo e nenhum log', async (_nome, idLogo) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { gateway, create } = montarComLogo(idLogo)
    await gateway.criarSessao(PEDIDO)
    expect(Object.keys(create.mock.calls[0][0].branding_settings ?? {}).sort()).toEqual([
      'background_color',
      'border_style',
      'button_color',
      'display_name',
      'font_family',
    ])
    expect(log).not.toHaveBeenCalled()
  })

  it('o log logo_ignorado é na criação do gateway: duas sessões, um log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { gateway } = montarComLogo('arquivo_abc')
    await gateway.criarSessao(PEDIDO)
    await gateway.criarSessao(PEDIDO)
    expect(log.mock.calls).toEqual([['[pagamento] logo_ignorado']])
  })
})
