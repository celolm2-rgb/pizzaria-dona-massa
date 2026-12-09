import Stripe from 'stripe'
import { fatiasPorTamanho } from '../src/domain/cardapio'
import type { LinhaCobranca } from '../src/domain/cobranca'
import {
  ErroAssinatura,
  EVENTOS_DE_PAGAMENTO,
  type EventoPagamento,
  type GatewayPagamento,
  type PedidoParaCobrar,
  type SessaoCriada,
  type SituacaoSessao,
} from './gateway'

const IDENTIFICADOR_DA_INTEGRACAO = 'donamassa_checkout_hospedado_qkzvbrtm'
/** Verificar assinatura é HMAC local, sem rede: esta chave fictícia só existe porque `new Stripe('')` lança. */
const CHAVE_SO_PARA_VERIFICAR = 'sk_test_local'

/** Opções do cliente do SDK (L-2): sem elas o padrão é 80 s de espera e 2 retentativas. */
const OPCOES_DO_CLIENTE = { timeout: 10000, maxNetworkRetries: 1 }

/**
 * Cores da marca na página hospedada do Stripe. O servidor não lê CSS: cada hex é o valor do token em
 * src/styles/tokens.css, e tests/server/marcaCheckout.test.ts falha se divergirem.
 */
export const CORES_DA_MARCA = {
  '--action-primary': '#A62B1F',
  '--surface-page': '#F6EDDC',
} as const

/**
 * Marca da Dona Massa na Checkout Session. Sem `logo`/`icon` aqui: o `logo` entra por `marcaDoCheckout` quando
 * STRIPE_LOGO_FILE existe (spec 2026-12-02); o `icon`/favicon vem do Dashboard (spec 2026-11-30, D-2).
 */
export const MARCA_DO_CHECKOUT: Stripe.Checkout.SessionCreateParams.BrandingSettings = {
  display_name: 'Pizzaria Dona Massa',
  button_color: CORES_DA_MARCA['--action-primary'],
  background_color: CORES_DA_MARCA['--surface-page'],
  border_style: 'rounded',
  font_family: 'lato',
}

/** Formato do ID de arquivo do Stripe aceito em STRIPE_LOGO_FILE. Fora dele, a sessão sai sem logo. */
const FORMATO_ID_LOGO = /^file_[A-Za-z0-9]{1,200}$/

/** Marca da sessão: MARCA_DO_CHECKOUT + `logo` (tipo `file`) só quando `idLogo` tem o formato. Nunca `icon`. */
export function marcaDoCheckout(idLogo: string): Stripe.Checkout.SessionCreateParams.BrandingSettings {
  if (!FORMATO_ID_LOGO.test(idLogo)) return { ...MARCA_DO_CHECKOUT }
  return { ...MARCA_DO_CHECKOUT, logo: { type: 'file', file: idLogo } }
}

/**
 * Os únicos 4 campos que o servidor lê de uma sessão. O resto (`customer_details`, ...) nunca sai daqui.
 * `payment_status` é `string`: no SDK o tipo é uma união ABERTA (aceita valores que ainda não existem).
 */
interface SessaoLida {
  id: string
  payment_status: string
  amount_total: number | null
  currency: string | null
}

/** O pedaço do SDK que o adaptador usa. Os testes injetam, pela fábrica, um cliente falso com esta forma. */
export interface ClienteStripe {
  checkout: {
    sessions: {
      create(params: Stripe.Checkout.SessionCreateParams): Promise<{ id: string; url: string | null }>
      retrieve(id: string): Promise<SessaoLida>
    }
  }
}

export type OpcoesDoCliente = typeof OPCOES_DO_CLIENTE

export interface ConfigStripe {
  chave: string
  segredoWebhook: string
  /** ID do arquivo do logo (STRIPE_LOGO_FILE). Vazio ou fora do formato = sessão sem logo. */
  idLogo?: string
  /** Fábrica do cliente do SDK. Só os testes passam; o padrão cria o cliente real. */
  criarCliente?: (chave: string, opcoes: OpcoesDoCliente) => ClienteStripe
}

function criarClienteReal(chave: string, opcoes: OpcoesDoCliente): ClienteStripe {
  return new Stripe(chave, opcoes) // instância; nunca chave global
}

/** Falha FECHADO: status que o servidor não conhece conta como não pago, e o pedido não é confirmado. */
function statusDe(valor: string): SituacaoSessao['statusPagamento'] {
  return valor === 'paid' || valor === 'no_payment_required' ? valor : 'unpaid'
}

function situacaoDe(sessao: SessaoLida): SituacaoSessao {
  return {
    id: sessao.id,
    statusPagamento: statusDe(sessao.payment_status),
    totalCentavos: sessao.amount_total,
    moeda: sessao.currency,
  }
}

function linhaDoStripe(linha: LinhaCobranca): Stripe.Checkout.SessionCreateParams.LineItem {
  if (linha.tipo === 'entrega') {
    return {
      price_data: { currency: 'brl', product_data: { name: 'Entrega' }, unit_amount: linha.valorUnitarioCentavos },
      quantity: 1,
    }
  }
  return {
    price_data: {
      currency: 'brl',
      product_data: { name: linha.nome, description: `Tamanho ${linha.tam} · ${fatiasPorTamanho(linha.tam)}` },
      unit_amount: linha.valorUnitarioCentavos,
    },
    quantity: linha.quantidade,
  }
}

/** Do erro do Stripe só `type` e `code`, e só se forem identificadores simples. Nunca `message`, `raw` ou a chave. */
function campoSeguro(valor: unknown): string {
  return typeof valor === 'string' && /^[A-Za-z0-9_]{1,60}$/.test(valor) ? valor : '-'
}

function falhaDoStripe(erro: unknown): Error {
  const lido = (typeof erro === 'object' && erro !== null ? erro : {}) as { type?: unknown; code?: unknown }
  console.error(`[pagamento] stripe_falhou ${campoSeguro(lido.type)}/${campoSeguro(lido.code)}`)
  return new Error('Falha no gateway de pagamento') // mensagem fixa, sem `cause`
}

/** NÃO depende da chave de API: é o que o modo `e2e` usa, com o segredo fictício. */
export function criarVerificadorDeEvento(segredoWebhook: string): GatewayPagamento['verificarEvento'] {
  const stripe = new Stripe(CHAVE_SO_PARA_VERIFICAR)
  return (corpoCru, assinatura) => {
    let evento: Stripe.Event
    try {
      evento = stripe.webhooks.constructEvent(corpoCru, assinatura ?? '', segredoWebhook)
    } catch {
      throw new ErroAssinatura() // o erro do SDK carrega `header` e `payload`: não é repassado nem logado
    }
    if (!EVENTOS_DE_PAGAMENTO.includes(evento.type)) return { tipo: evento.type, sessao: null }
    return { tipo: evento.type, sessao: situacaoDe(evento.data.object as unknown as SessaoLida) }
  }
}

export function criarGatewayStripe({ chave, segredoWebhook, idLogo = '', criarCliente = criarClienteReal }: ConfigStripe): GatewayPagamento {
  const stripe = criarCliente(chave, OPCOES_DO_CLIENTE)
  const verificarEvento = criarVerificadorDeEvento(segredoWebhook)
  const marca = marcaDoCheckout(idLogo)
  if (idLogo !== '' && !FORMATO_ID_LOGO.test(idLogo)) console.error('[pagamento] logo_ignorado') // nunca o valor
  return {
    async criarSessao(pedido: PedidoParaCobrar): Promise<SessaoCriada> {
      const params: Stripe.Checkout.SessionCreateParams = {
        mode: 'payment',
        ui_mode: 'hosted_page',
        line_items: pedido.linhas.map(linhaDoStripe),
        success_url: pedido.urlSucesso,
        cancel_url: pedido.urlCancelado,
        client_reference_id: pedido.ref,
        metadata: { pedido: String(pedido.numero) },
        integration_identifier: IDENTIFICADOR_DA_INTEGRACAO,
        branding_settings: marca,
      }
      try {
        const sessao = await stripe.checkout.sessions.create(params)
        if (typeof sessao.url !== 'string') throw new Error('sessão sem url')
        // L-3: só https:; o host não é fixado (o Checkout admite domínio customizado). Inválida ou outro esquema = falha.
        if (new URL(sessao.url).protocol !== 'https:') throw new Error('url da sessão sem https')
        return { id: sessao.id, url: sessao.url }
      } catch (erro) {
        throw falhaDoStripe(erro)
      }
    },
    async consultarSessao(idSessao: string): Promise<SituacaoSessao> {
      try {
        return situacaoDe(await stripe.checkout.sessions.retrieve(idSessao))
      } catch (erro) {
        throw falhaDoStripe(erro)
      }
    },
    verificarEvento(corpoCru: Buffer, assinatura: string | null): EventoPagamento {
      return verificarEvento(corpoCru, assinatura)
    },
  }
}
