// @vitest-environment node
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { criarContexto, limiteDeCorpo, tratar, type Contexto } from '../../server/app'
import { atender } from '../../server/entradaNode'
import { criarVerificadorDeEvento } from '../../server/gatewayStripe'
import { SEGREDO_WEBHOOK_FICTICIO, assinarWebhook } from '../apoio/assinarWebhook'
import { CLIENTE_FICTICIO, criarGatewayFalso, criarRelogio } from '../apoio/gatewayFalso'

const PORTA = 3102

function reqFalso(opcoes: { method: string; url: string; headers?: Record<string, string>; partes?: Buffer[] }): IncomingMessage {
  const req = Readable.from(opcoes.partes ?? [], { objectMode: false })
  return Object.assign(req, { method: opcoes.method, url: opcoes.url, headers: opcoes.headers ?? {} }) as unknown as IncomingMessage
}

function resFalso() {
  const capturado = { status: 0, cabecalhos: {} as Record<string, string>, corpo: '', encerramentos: 0 }
  const res = {
    statusCode: 0,
    setHeader(nome: string, valor: string) {
      capturado.cabecalhos[nome.toLowerCase()] = valor
    },
    end(corpo: Buffer) {
      capturado.status = this.statusCode
      capturado.corpo = corpo.toString('utf8')
      capturado.encerramentos += 1
    },
  }
  return { res: res as unknown as ServerResponse, capturado }
}

function contexto(): { ctx: Contexto; gateway: ReturnType<typeof criarGatewayFalso> } {
  const gateway = criarGatewayFalso()
  const relogio = criarRelogio()
  const ctx = criarContexto({
    modo: 'development',
    env: { STRIPE_SECRET_KEY: 'rk_test_ficticia', STRIPE_WEBHOOK_SECRET: SEGREDO_WEBHOOK_FICTICIO },
    criarGatewayStripe: () => gateway,
    agora: relogio.agora,
    gerarRef: relogio.gerarRef,
  })
  return { ctx, gateway }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('atender', () => {
  it('repassa método, caminho, query, os 3 cabeçalhos e os BYTES CRUS do corpo; escreve a Response em res', async () => {
    const cru = Buffer.from('{"a" :  "ção"}', 'utf8')
    let recebido: { request: Request; corpo: Buffer; porta: number } | null = null
    const tratarFalso: typeof tratar = async (request, _ctx, porta) => {
      recebido = { request, corpo: Buffer.from(await request.clone().arrayBuffer()), porta }
      return new Response('{"ok":true}', { status: 201, headers: { 'content-type': 'application/json; charset=utf-8' } })
    }
    const { res, capturado } = resFalso()
    const req = reqFalso({
      method: 'POST',
      url: '/api/stripe/webhook?x=1',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3102',
        'stripe-signature': 't=1,v1=abc',
        host: 'evil.invalid',
        cookie: 'sessao=qualquer',
      },
      partes: [cru.subarray(0, 5), cru.subarray(5)], // chega em pedaços
    })
    await atender(req, res, contexto().ctx, PORTA, tratarFalso)
    const r = recebido as unknown as { request: Request; corpo: Buffer; porta: number }
    expect(r.request.method).toBe('POST')
    expect(r.request.url).toBe('http://localhost:3102/api/stripe/webhook?x=1')
    expect(r.request.headers.get('content-type')).toBe('application/json')
    expect(r.request.headers.get('origin')).toBe('http://localhost:3102')
    expect(r.request.headers.get('stripe-signature')).toBe('t=1,v1=abc')
    expect(r.request.headers.get('host')).toBeNull()
    expect(r.request.headers.get('cookie')).toBeNull()
    expect(r.corpo.equals(cru)).toBe(true)
    expect(r.porta).toBe(PORTA)
    expect(capturado).toEqual({
      status: 201,
      cabecalhos: { 'content-type': 'application/json; charset=utf-8' },
      corpo: '{"ok":true}',
      encerramentos: 1,
    })
  })

  it('a porta recebida é a que chega a tratar e à base da URL', async () => {
    const tratarFalso = vi.fn<typeof tratar>(async () => new Response('{}', { status: 200 }))
    await atender(reqFalso({ method: 'GET', url: '/api/nada' }), resFalso().res, contexto().ctx, 3155, tratarFalso)
    expect(tratarFalso.mock.calls[0][2]).toBe(3155)
    expect(tratarFalso.mock.calls[0][0].url).toBe('http://localhost:3155/api/nada')
  })

  it('webhook assinado sobre os bytes crus passa na verificação REAL; o corpo reserializado não passa', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { ctx, gateway } = contexto()
    gateway.verificarEvento.mockImplementation(criarVerificadorDeEvento(SEGREDO_WEBHOOK_FICTICIO))
    // cria o pedido pela mesma ponte (POST /api/pedidos)
    const pedido = Buffer.from(JSON.stringify({ itens: [{ key: 'margherita-M', qty: 1 }], cliente: CLIENTE_FICTICIO }))
    const criacao = resFalso()
    await atender(
      reqFalso({ method: 'POST', url: '/api/pedidos', headers: { 'content-type': 'application/json' }, partes: [pedido] }),
      criacao.res,
      ctx,
      PORTA,
    )
    expect(criacao.capturado.status).toBe(201)
    const registro = [...ctx.estado.pedidos.values()][0]

    const evento = `{"id": "evt_test_1",  "type": "checkout.session.completed", "obs": "confirmação", "data": {"object": {"id": "${registro.idSessao}", "payment_status": "paid", "amount_total": 5700, "currency": "brl"}}}`
    const cru = Buffer.from(evento, 'utf8')
    const assinatura = assinarWebhook(cru, SEGREDO_WEBHOOK_FICTICIO)
    const enviar = async (corpo: Buffer) => {
      const { res, capturado } = resFalso()
      await atender(
        reqFalso({ method: 'POST', url: '/api/stripe/webhook', headers: { 'stripe-signature': assinatura }, partes: [corpo] }),
        res,
        ctx,
        PORTA,
      )
      return capturado
    }

    const reserializado = Buffer.from(JSON.stringify(JSON.parse(evento)), 'utf8')
    expect(reserializado.equals(cru)).toBe(false)
    expect(await enviar(reserializado)).toMatchObject({ status: 400, corpo: '{"erro":"assinatura_invalida"}' })
    expect(registro.estado).toBe('aguardando_pagamento')

    expect(await enviar(cru)).toMatchObject({ status: 200, corpo: '{"recebido":true}' })
    expect(registro.estado).toBe('pago')
  })

  it('corpo acima do limite da rota -> 413 sem chamar tratar e sem acumular o resto', async () => {
    const tratarFalso = vi.fn<typeof tratar>()
    const limite = limiteDeCorpo('POST', '/api/pedidos')
    const { res, capturado } = resFalso()
    const req = reqFalso({
      method: 'POST',
      url: '/api/pedidos',
      headers: { 'content-type': 'application/json' },
      partes: [Buffer.alloc(limite, 0x20), Buffer.alloc(1, 0x20), Buffer.alloc(1024, 0x20)],
    })
    await atender(req, res, contexto().ctx, PORTA, tratarFalso)
    expect(capturado).toMatchObject({ status: 413, corpo: '{"erro":"corpo_grande_demais"}', encerramentos: 1 })
    expect(capturado.cabecalhos['content-type']).toBe('application/json; charset=utf-8')
    expect(tratarFalso).not.toHaveBeenCalled()
  })

  it('corpo exatamente no limite chega inteiro a tratar', async () => {
    const tratarFalso = vi.fn<typeof tratar>(async () => new Response('{}', { status: 200 }))
    const limite = limiteDeCorpo('POST', '/api/stripe/webhook')
    await atender(
      reqFalso({ method: 'POST', url: '/api/stripe/webhook', partes: [Buffer.alloc(limite, 0x20)] }),
      resFalso().res,
      contexto().ctx,
      PORTA,
      tratarFalso,
    )
    expect((await tratarFalso.mock.calls[0][0].arrayBuffer()).byteLength).toBe(limite)
  })

  it('rota sem corpo (limite 0): o corpo enviado não é lido nem repassado', async () => {
    const tratarFalso = vi.fn<typeof tratar>(async () => new Response('{}', { status: 404 }))
    await atender(
      reqFalso({ method: 'DELETE', url: '/api/pedidos', partes: [Buffer.from('lixo')] }),
      resFalso().res,
      contexto().ctx,
      PORTA,
      tratarFalso,
    )
    expect(tratarFalso.mock.calls[0][0].body).toBeNull()
  })

  it('tratar que lança -> 500 erro_interno e UM log de código fixo', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { res, capturado } = resFalso()
    const tratarQueLanca: typeof tratar = async () => {
      throw new Error('detalhe com Ana Exemplo que não pode vazar')
    }
    await atender(reqFalso({ method: 'GET', url: '/api/nada' }), res, contexto().ctx, PORTA, tratarQueLanca)
    expect(capturado).toMatchObject({ status: 500, corpo: '{"erro":"erro_interno"}', encerramentos: 1 })
    expect(log.mock.calls).toEqual([['[pagamento] erro_interno']])
  })

  it.each([['TRACE'], ['CONNECT'], ['TRACK']])(
    '%s (método que o Request do Node recusa) -> 404 rota_nao_encontrada, sem log erro_interno e sem chamar tratar',
    async (metodo) => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      const tratarFalso = vi.fn<typeof tratar>()
      const { res, capturado } = resFalso()
      await atender(reqFalso({ method: metodo, url: '/api/pedidos' }), res, contexto().ctx, PORTA, tratarFalso)
      expect(capturado).toMatchObject({ status: 404, corpo: '{"erro":"rota_nao_encontrada"}', encerramentos: 1 })
      expect(capturado.cabecalhos['content-type']).toBe('application/json; charset=utf-8')
      expect(log).not.toHaveBeenCalled()
      expect(tratarFalso).not.toHaveBeenCalled()
    },
  )

  it('req que emite error -> 500, sem exceção não tratada', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { res, capturado } = resFalso()
    const fluxo = new Readable({
      read() {
        this.destroy(new Error('conexão caiu'))
      },
    })
    const req = Object.assign(fluxo, { method: 'POST', url: '/api/pedidos', headers: {} }) as unknown as IncomingMessage
    await expect(atender(req, res, contexto().ctx, PORTA)).resolves.toBeUndefined()
    expect(capturado).toMatchObject({ status: 500, corpo: '{"erro":"erro_interno"}' })
    expect(log.mock.calls).toEqual([['[pagamento] erro_interno']])
  })
})
