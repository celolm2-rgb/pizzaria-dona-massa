import { expect, type APIRequestContext, type APIResponse, type Page } from '@playwright/test'
import { SEGREDO_WEBHOOK_FICTICIO, assinarWebhook } from '../../apoio/assinarWebhook'

/** URL da sessão criada pelo gateway dublê do modo e2e (tests/e2e/apoio/gatewayDuble.ts). */
const URL_DA_SESSAO_DUBLE = /^https:\/\/checkout\.stripe\.com\/c\/pay\/cs_test_e2e_\d+/

export interface SessaoDoTeste {
  idSessao: string
  /** `cancel_url` que o servidor mandou ao gateway (o dublê a devolve no fragmento da url). */
  urlCancelado: string
}

/**
 * Clica em "Confirmar pedido" e espera o navegador chegar à página do Stripe, que é DUBLADA:
 * nenhuma requisição sai para checkout.stripe.com.
 */
export async function irParaOStripe(page: Page, rotuloDoBotao: string): Promise<SessaoDoTeste> {
  await page.route('https://checkout.stripe.com/**', (rota) =>
    rota.fulfill({ contentType: 'text/html', body: '<h1>Stripe (dublê)</h1>' }),
  )
  await page.getByRole('button', { name: rotuloDoBotao }).click()
  await page.waitForURL(URL_DA_SESSAO_DUBLE)
  const url = new URL(page.url())
  const idSessao = url.pathname.split('/').pop() ?? ''
  expect(idSessao).toMatch(/^cs_test_e2e_\d+$/)
  expect(url.hash.startsWith('#cancel=')).toBe(true)
  return { idSessao, urlCancelado: decodeURIComponent(url.hash.slice('#cancel='.length)) }
}

/** Envia um `checkout.session.completed` pago, ASSINADO pelo próprio teste com o algoritmo documentado. */
export async function enviarWebhook(
  request: APIRequestContext,
  sessao: SessaoDoTeste,
  totalCentavos: number,
  segredo: string = SEGREDO_WEBHOOK_FICTICIO,
): Promise<APIResponse> {
  const corpo = JSON.stringify({
    id: 'evt_test_e2e',
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: sessao.idSessao,
        object: 'checkout.session',
        payment_status: 'paid',
        amount_total: totalCentavos,
        currency: 'brl',
      },
    },
  })
  // Buffer: o Playwright manda os bytes como estão (uma string com content-type JSON poderia ser reserializada).
  return request.post('/api/stripe/webhook', {
    headers: { 'content-type': 'application/json', 'stripe-signature': assinarWebhook(corpo, segredo) },
    data: Buffer.from(corpo, 'utf8'),
  })
}

export const urlDeSucesso = (sessao: SessaoDoTeste) => `/?pagamento=sucesso&session_id=${sessao.idSessao}`

/** Fluxo pago completo: página dublada do Stripe -> webhook assinado -> volta pela success_url. */
export async function pagar(
  page: Page,
  request: APIRequestContext,
  opcoes: { rotuloDoBotao: string; totalCentavos: number },
): Promise<SessaoDoTeste> {
  const sessao = await irParaOStripe(page, opcoes.rotuloDoBotao)
  const resposta = await enviarWebhook(request, sessao, opcoes.totalCentavos)
  expect(resposta.status()).toBe(200)
  await page.goto(urlDeSucesso(sessao))
  return sessao
}
