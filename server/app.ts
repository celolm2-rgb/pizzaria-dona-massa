import type { DadosCliente } from '../src/domain/cliente'
import type { ItemSolicitado } from '../src/domain/cobranca'
import { EVENTOS_DE_PAGAMENTO, ehErroAssinatura, type EventoPagamento, type GatewayPagamento } from './gateway'
import {
  buscarPorSessao,
  confirmarPagamento,
  consultarConfirmacao,
  criarEstado,
  criarPedido,
  descartarVencidos,
  recuperarCarrinho,
  type Estado,
} from './pedidos'

export interface ConfigGatewayStripe {
  chave: string
  segredoWebhook: string
  /** STRIPE_LOGO_FILE (opcional). `''` quando ausente; o gateway decide se o formato serve. */
  idLogo: string
}

export interface OpcoesContexto {
  /** Modo do Vite (`development`, `test`, `e2e`, ...). */
  modo: string
  /** Variáveis `STRIPE_*` lidas pelo `vite.config.ts`. Ignoradas por inteiro em modo `e2e`. */
  env: Record<string, string | undefined>
  /** Fábrica do gateway real (`server/gatewayStripe.ts`), injetada por quem monta o contexto. */
  criarGatewayStripe: (config: ConfigGatewayStripe) => GatewayPagamento
  /** Só em modo `e2e`: o dublê de `tests/e2e/apoio/gatewayDuble.ts`. */
  gatewayDuble?: GatewayPagamento
  agora?: () => number
  gerarRef?: () => string
}

/** Criado uma vez por processo. NÃO guarda origem nem porta. */
export interface Contexto {
  estado: Estado
  /** `null` = pagamento não configurado (chave ausente ou fora do formato aceito). */
  gateway: GatewayPagamento | null
  webhookConfigurado: boolean
  agora: () => number
  gerarRef: () => string
}

const CHAVE_ACEITA = /^(sk|rk)_test_/
const FORMATO_SESSAO = /^cs_[A-Za-z0-9_]{1,200}$/
const FORMATO_REF = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ROTA_PEDIDOS = '/api/pedidos'
const ROTA_CONFIRMACAO = '/api/pedidos/confirmacao'
const ROTA_CARRINHO = '/api/pedidos/carrinho'
const ROTA_WEBHOOK = '/api/stripe/webhook'

export function criarContexto(opcoes: OpcoesContexto): Contexto {
  const base = {
    estado: criarEstado(),
    agora: opcoes.agora ?? (() => Date.now()),
    gerarRef: opcoes.gerarRef ?? (() => crypto.randomUUID()),
  }
  if (opcoes.modo === 'e2e') {
    // `env` é ignorado por inteiro e a fábrica real nunca é chamada: o modo e2e não fala com o Stripe.
    const gateway = opcoes.gatewayDuble ?? null
    return { ...base, gateway, webhookConfigurado: gateway !== null }
  }
  const chave = opcoes.env.STRIPE_SECRET_KEY ?? ''
  const segredoWebhook = opcoes.env.STRIPE_WEBHOOK_SECRET ?? ''
  const idLogo = opcoes.env.STRIPE_LOGO_FILE ?? ''
  const gateway = CHAVE_ACEITA.test(chave) ? opcoes.criarGatewayStripe({ chave, segredoWebhook, idLogo }) : null
  return { ...base, gateway, webhookConfigurado: segredoWebhook !== '' }
}

export function origensPermitidas(porta: number): string[] {
  return [`http://localhost:${porta}`, `http://127.0.0.1:${porta}`]
}

/** Fonte única dos limites de corpo, em bytes. 0 = a rota não lê corpo. */
export function limiteDeCorpo(metodo: string, caminho: string): number {
  if (metodo === 'POST' && caminho === ROTA_PEDIDOS) return 10 * 1024
  if (metodo === 'POST' && caminho === ROTA_WEBHOOK) return 256 * 1024
  return 0
}

function responderJson(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

/** Corpo de erro de código fixo: nunca ecoa a entrada nem `error.message`. */
export function respostaDeErro(status: number, codigo: string): Response {
  return responderJson(status, { erro: codigo })
}

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}

/** Confere só TIPOS (forma). A validade de negócio fica no domínio. Devolve cópias só com os campos esperados. */
export function lerEntradaPedido(json: unknown): { itens: ItemSolicitado[]; cliente: DadosCliente } | null {
  if (!ehObjeto(json) || !Array.isArray(json.itens) || !ehObjeto(json.cliente)) return null
  const itens: ItemSolicitado[] = []
  for (const item of json.itens as unknown[]) {
    if (!ehObjeto(item) || typeof item.key !== 'string' || typeof item.qty !== 'number') return null
    itens.push({ key: item.key, qty: item.qty })
  }
  const { nome, telefone, querCPF, cpf } = json.cliente
  if (typeof nome !== 'string' || typeof telefone !== 'string' || typeof querCPF !== 'boolean' || typeof cpf !== 'string') {
    return null
  }
  return { itens, cliente: { nome, telefone, querCPF, cpf } }
}

function tipoDeMidia(request: Request): string {
  return (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
}

/** Bytes crus do corpo, ou `null` se passar do limite da rota. */
async function lerCorpo(request: Request, caminho: string): Promise<Uint8Array | null> {
  const bytes = new Uint8Array(await request.arrayBuffer())
  return bytes.byteLength > limiteDeCorpo(request.method, caminho) ? null : bytes
}

async function postPedidos(request: Request, ctx: Contexto, porta: number): Promise<Response> {
  const permitidas = origensPermitidas(porta)
  const origem = request.headers.get('origin')
  if (origem !== null && !permitidas.includes(origem)) return respostaDeErro(403, 'origem_nao_permitida')
  if (tipoDeMidia(request) !== 'application/json') return respostaDeErro(415, 'tipo_nao_suportado')
  const corpo = await lerCorpo(request, ROTA_PEDIDOS)
  if (corpo === null) return respostaDeErro(413, 'corpo_grande_demais')
  if (ctx.gateway === null) {
    console.error('[pagamento] chave_recusada')
    return respostaDeErro(503, 'pagamento_nao_configurado')
  }
  let json: unknown
  try {
    json = JSON.parse(new TextDecoder().decode(corpo))
  } catch {
    return respostaDeErro(400, 'pedido_invalido')
  }
  const entrada = lerEntradaPedido(json)
  if (entrada === null) return respostaDeErro(400, 'pedido_invalido')
  const resultado = await criarPedido(
    ctx.estado,
    { gateway: ctx.gateway, agora: ctx.agora, gerarRef: ctx.gerarRef },
    { ...entrada, origem: origem ?? permitidas[0] }, // o cabeçalho Host nunca é usado
  )
  if (resultado.tipo === 'invalido') return respostaDeErro(400, 'pedido_invalido')
  if (resultado.tipo === 'indisponivel') return respostaDeErro(502, 'pagamento_indisponivel')
  return responderJson(201, { url: resultado.url })
}

async function getConfirmacao(url: URL, ctx: Contexto): Promise<Response> {
  const idSessao = url.searchParams.get('session_id') ?? ''
  if (ctx.gateway === null || !FORMATO_SESSAO.test(idSessao)) return respostaDeErro(404, 'pedido_nao_encontrado')
  const resultado = await consultarConfirmacao(ctx.estado, ctx.gateway, idSessao)
  if (resultado.tipo === 'nao_encontrado') return respostaDeErro(404, 'pedido_nao_encontrado')
  if (resultado.tipo === 'indisponivel') return respostaDeErro(502, 'pagamento_indisponivel')
  if (resultado.tipo === 'pago') return responderJson(200, { estado: 'pago', confirmacao: resultado.confirmacao })
  return responderJson(200, { estado: 'aguardando_pagamento' })
}

function getCarrinho(url: URL, ctx: Contexto): Response {
  const ref = url.searchParams.get('ref') ?? ''
  const itens = FORMATO_REF.test(ref) ? recuperarCarrinho(ctx.estado, ref) : null
  return itens === null ? respostaDeErro(404, 'pedido_nao_encontrado') : responderJson(200, { itens })
}

async function postWebhook(request: Request, ctx: Contexto): Promise<Response> {
  const corpo = await lerCorpo(request, ROTA_WEBHOOK) // bytes crus: nenhum JSON.parse antes da verificação
  if (corpo === null) return respostaDeErro(413, 'corpo_grande_demais')
  if (ctx.gateway === null || !ctx.webhookConfigurado) return respostaDeErro(503, 'pagamento_nao_configurado')
  let evento: EventoPagamento
  try {
    evento = ctx.gateway.verificarEvento(Buffer.from(corpo), request.headers.get('stripe-signature'))
  } catch (erro) {
    if (!ehErroAssinatura(erro)) throw erro
    console.error('[pagamento] assinatura_invalida')
    return respostaDeErro(400, 'assinatura_invalida')
  }
  if (EVENTOS_DE_PAGAMENTO.includes(evento.tipo) && evento.sessao !== null) {
    const registro = buscarPorSessao(ctx.estado, evento.sessao.id)
    if (registro !== undefined) confirmarPagamento(registro, evento.sessao)
  }
  return responderJson(200, { recebido: true })
}

async function rotear(request: Request, ctx: Contexto, porta: number): Promise<Response> {
  const url = new URL(request.url)
  const rota = `${request.method} ${url.pathname}`
  descartarVencidos(ctx.estado, ctx.agora())
  if (rota === `POST ${ROTA_PEDIDOS}`) return postPedidos(request, ctx, porta)
  if (rota === `GET ${ROTA_CONFIRMACAO}`) return getConfirmacao(url, ctx)
  if (rota === `GET ${ROTA_CARRINHO}`) return getCarrinho(url, ctx)
  if (rota === `POST ${ROTA_WEBHOOK}`) return postWebhook(request, ctx)
  return respostaDeErro(404, 'rota_nao_encontrada')
}

/** Entrada única das rotas `/api/**`. Nunca lança: erro inesperado vira 500 de código fixo. */
export async function tratar(request: Request, ctx: Contexto, porta: number): Promise<Response> {
  try {
    return await rotear(request, ctx, porta)
  } catch {
    console.error('[pagamento] erro_interno') // sem message, stack nem o objeto de erro
    return respostaDeErro(500, 'erro_interno')
  }
}
