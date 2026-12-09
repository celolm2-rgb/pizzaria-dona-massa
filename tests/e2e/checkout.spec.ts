import { expect, type APIResponse, type Page, type Request, test } from '@playwright/test'
import { enviarWebhook, irParaOStripe, pagar, urlDeSucesso } from './apoio/pagamento'

// mesma regex da régua F1 (cardapio.paridade.mjs L399): CPF com e sem máscara (casa também telefone de 11 dígitos)
const REGEX_CPF = /\d{3}\.?\d{3}\.?\d{3}-?\d{2}/
const TITULO_CHECKOUT = 'Quase lá — falta só a gente saber quem é você'
const ERRO_CPF = 'Esse CPF não confere. Dá uma olhadinha nos números?'
const CONFIRMAR = 'Confirmar pedido · R$ 105,00'
const TOTAL_CENTAVOS = 10500 // Margherita M (45) + Calabresa G (60), frete grátis
const TITULO_AGUARDANDO = 'Estamos confirmando seu pagamento'
const TITULO_NAO_ENCONTRADO = 'Não achamos esse pedido por aqui'
// Literais fictícios que NÃO podem aparecer em nenhuma URL (sem regex de CPF: o ref UUID e o id da sessão
// podem ter 11 dígitos seguidos).
const PROIBIDO_EM_URL = ['Ana', 'Exemplo', '11900000000', '90000-0000', '12345678909', '123.456.789-09', '456.789']

function coletarMensagens(page: Page): string[] {
  const mensagens: string[] = []
  page.on('console', (m) => mensagens.push(m.text()))
  page.on('pageerror', (e) => mensagens.push(String(e)))
  return mensagens
}

function coletarRequisicoes(page: Page): Request[] {
  const requisicoes: Request[] = []
  page.on('request', (r) => requisicoes.push(r))
  return requisicoes
}

function cartaoDaPizza(page: Page, nomePizza: string) {
  return page
    .locator('main div')
    .filter({ has: page.getByRole('heading', { name: nomePizza }) })
    .filter({ has: page.getByRole('button', { name: 'Adicionar', exact: true }) })
    .last()
}

async function adicionar(page: Page, nomePizza: string) {
  await cartaoDaPizza(page, nomePizza).getByRole('button', { name: 'Adicionar', exact: true }).click()
}

async function irAoCardapio(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Ver o cardápio' }).click()
  await expect(page.getByRole('heading', { name: 'Nossas pizzas' })).toBeVisible()
}

// Margherita M + Calabresa G (= EXEMPLO do mockup): subtotal R$ 105,00, frete grátis
async function irAoCheckoutComDoisItens(page: Page) {
  await irAoCardapio(page)
  await adicionar(page, 'Margherita da casa')
  await page.getByRole('button', { name: /^G/ }).nth(1).click() // Calabresa (2ª pizza) -> G
  await adicionar(page, 'Calabresa da Dona')
  await expect(page.getByRole('complementary').getByText('2 pizzas no carrinho')).toBeVisible()
  await page.getByRole('button', { name: 'Finalizar pedido' }).click()
  await expect(page.getByRole('heading', { name: TITULO_CHECKOUT })).toBeVisible()
}

async function preencherNomeETelefone(page: Page) {
  await page.getByLabel('Seu nome').fill('Ana Exemplo')
  await page.getByLabel('Telefone (com DDD)').pressSequentially('11900000000')
  await expect(page.getByLabel('Telefone (com DDD)')).toHaveValue('(11) 90000-0000')
}

function esperaUrlLimpa(page: Page) {
  const url = new URL(page.url())
  expect(url.pathname).toBe('/')
  expect(url.search).toBe('')
  expect(url.hash).toBe('')
}

test.describe('Checkout — Finalizar pedido com CPF na nota e pagamento', () => {
  // O dev server do modo e2e é um só e guarda os pedidos em memória: os testes deste arquivo rodam em série.
  test.describe.configure({ mode: 'serial' })

  test('com CPF, pago: erros, máscaras, confirmação mascarada e guardas de LGPD', async ({ page, request }) => {
    const mensagens = coletarMensagens(page)
    const requisicoes = coletarRequisicoes(page)
    await irAoCheckoutComDoisItens(page)

    const aside = page.getByRole('complementary')
    await expect(aside.getByText('Margherita da casa')).toBeVisible()
    await expect(aside.getByText('Calabresa da Dona')).toBeVisible()
    await expect(aside.getByText('Grátis', { exact: true })).toBeVisible()
    await expect(aside.getByText('R$ 105,00', { exact: true })).toHaveCount(2) // Subtotal e Total

    const confirmar = page.getByRole('button', { name: CONFIRMAR })
    await confirmar.click()
    await expect(page.getByText('Conta pra gente seu nome.')).toBeVisible()
    await expect(page.getByText('A gente precisa de um telefone com DDD.')).toBeVisible()

    await preencherNomeETelefone(page)
    await page.getByRole('checkbox', { name: 'Quero CPF na nota' }).click()
    const cpf = page.getByLabel('CPF', { exact: true })
    await cpf.pressSequentially('12345678900')
    await expect(cpf).toHaveValue('123.456.789-00')
    await expect(page.getByText(ERRO_CPF)).toBeVisible()
    await cpf.fill('')
    await cpf.pressSequentially('12345678909')
    await expect(page.getByText(ERRO_CPF)).toHaveCount(0)

    await pagar(page, request, { rotuloDoBotao: CONFIRMAR, totalCentavos: TOTAL_CENTAVOS })
    await expect(page.getByText('Sua pizza já vai pro forno!')).toBeVisible()
    // o servidor é compartilhado entre os testes: o número exato é coberto em tests/server/pedidos.test.ts
    await expect(page.getByText(/^Pedido #\d{4}$/)).toBeVisible()
    await expect(page.getByText('CPF na nota: ***.456.789-**', { exact: true })).toBeVisible()
    await expect(page.getByText('R$ 105,00', { exact: true })).toBeVisible()

    // LGPD
    esperaUrlLimpa(page)
    expect(mensagens.filter((m) => REGEX_CPF.test(m))).toEqual([])
    expect(mensagens.filter((m) => m.includes('Ana Exemplo') || m.includes('90000-0000'))).toEqual([])
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)
    const html = await page.content()
    expect(html).not.toMatch(REGEX_CPF)
    expect(html).not.toContain('Ana Exemplo')
    expect(html).not.toContain('90000-0000')

    // nenhuma URL de requisição carrega dado pessoal (crua e decodificada)
    expect(requisicoes.length).toBeGreaterThan(0)
    for (const requisicao of requisicoes) {
      const crua = requisicao.url()
      for (const texto of [crua, decodeURIComponent(crua)]) {
        for (const proibido of PROIBIDO_EM_URL) expect(texto, `URL com dado pessoal: ${requisicao.method()}`).not.toContain(proibido)
      }
    }
    // o corpo do POST /api/pedidos é o ÚNICO lugar por onde os dados saem do navegador
    const comDados = requisicoes.filter((r) => PROIBIDO_EM_URL.some((p) => (r.postData() ?? '').includes(p)))
    expect(comDados.map((r) => `${r.method()} ${new URL(r.url()).pathname}`)).toEqual(['POST /api/pedidos'])
    expect(requisicoes.some((r) => r.url().startsWith('https://checkout.stripe.com/'))).toBe(true) // só a página dublada

    await page.getByRole('button', { name: 'Voltar para o início' }).click() // P-2 -> A
    await expect(page.getByRole('heading', { name: 'Pizza artesanal, feita como em casa' })).toBeVisible()
  })

  test('sem CPF, pago: a confirmação não tem "CPF na nota"', async ({ page, request }) => {
    await irAoCheckoutComDoisItens(page)
    await preencherNomeETelefone(page)
    await pagar(page, request, { rotuloDoBotao: CONFIRMAR, totalCentavos: TOTAL_CENTAVOS })
    await expect(page.getByText(/^Pedido #\d{4}$/)).toBeVisible()
    await expect(page.getByText(/CPF na nota/)).toHaveCount(0)
  })

  test('webhook atrasado: "aguardando" sobrevive ao F5 e vira confirmação quando o webhook chega', async ({ page, request }) => {
    await irAoCheckoutComDoisItens(page)
    await preencherNomeETelefone(page)
    const sessao = await irParaOStripe(page, CONFIRMAR)
    await page.goto(urlDeSucesso(sessao)) // voltou ANTES de o webhook chegar
    await expect(page.getByRole('heading', { name: TITULO_AGUARDANDO })).toBeVisible()
    expect(new URL(page.url()).searchParams.get('session_id')).toBe(sessao.idSessao)

    await page.reload()
    await expect(page.getByRole('heading', { name: TITULO_AGUARDANDO })).toBeVisible()
    expect(new URL(page.url()).searchParams.get('session_id')).toBe(sessao.idSessao)

    expect((await enviarWebhook(request, sessao, TOTAL_CENTAVOS)).status()).toBe(200)
    await expect(page.getByText('Sua pizza já vai pro forno!')).toBeVisible({ timeout: 5000 }) // sem recarregar
    esperaUrlLimpa(page)
  })

  test('webhook forjado (assinado com outro segredo): 400 e o pedido continua aguardando', async ({ page, request }) => {
    await irAoCheckoutComDoisItens(page)
    await preencherNomeETelefone(page)
    const sessao = await irParaOStripe(page, CONFIRMAR)
    const resposta = await enviarWebhook(request, sessao, TOTAL_CENTAVOS, 'outro-segredo-ficticio')
    expect(resposta.status()).toBe(400)
    expect(await resposta.text()).toBe('{"erro":"assinatura_invalida"}')
    await page.goto(urlDeSucesso(sessao))
    await expect(page.getByRole('heading', { name: TITULO_AGUARDANDO })).toBeVisible()
    await expect(page.getByText('Sua pizza já vai pro forno!')).toHaveCount(0)
  })

  test('valor adulterado no navegador: o servidor ignora o preço enviado e cobra o do catálogo', async ({ page, request }) => {
    let adulterou = false
    await page.route('**/api/pedidos', async (rota) => {
      const corpo = rota.request().postDataJSON() as { itens: Array<Record<string, unknown>> }
      corpo.itens = corpo.itens.map((item) => ({ ...item, preco: 1 }))
      adulterou = true
      await rota.continue({ postData: JSON.stringify(corpo) })
    })
    await irAoCheckoutComDoisItens(page)
    await preencherNomeETelefone(page)
    // o webhook honesto, com o total do catálogo, ainda confirma: o registro do servidor vale R$ 105,00
    await pagar(page, request, { rotuloDoBotao: CONFIRMAR, totalCentavos: TOTAL_CENTAVOS })
    expect(adulterou).toBe(true)
    await expect(page.getByText('Sua pizza já vai pro forno!')).toBeVisible()
    await expect(page.getByText('R$ 105,00', { exact: true })).toBeVisible()
  })

  test('cancelado: volta ao Checkout com o carrinho e o formulário vazio', async ({ page }) => {
    await irAoCheckoutComDoisItens(page)
    await preencherNomeETelefone(page)
    const sessao = await irParaOStripe(page, CONFIRMAR)
    expect(sessao.urlCancelado).toMatch(/^http:\/\/localhost:3102\/\?pagamento=cancelado&ref=[0-9a-f-]{36}$/)
    await page.goto(sessao.urlCancelado) // o botão de voltar da página do Stripe leva à cancel_url
    await expect(page.getByRole('heading', { name: TITULO_CHECKOUT })).toBeVisible()
    const aside = page.getByRole('complementary')
    await expect(aside.getByText('Margherita da casa')).toBeVisible()
    await expect(aside.getByText('Calabresa da Dona')).toBeVisible()
    await expect(page.getByLabel('Seu nome')).toHaveValue('')
    await expect(page.getByLabel('Telefone (com DDD)')).toHaveValue('')
    esperaUrlLimpa(page)
  })

  test('sessão desconhecida na volta: "pedido não encontrado"', async ({ page }) => {
    await page.goto('/?pagamento=sucesso&session_id=cs_test_inexistente')
    await expect(page.getByRole('heading', { name: TITULO_NAO_ENCONTRADO })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Voltar para o início' })).toBeVisible()
    esperaUrlLimpa(page)
  })

  test('rota desconhecida sob /api responde JSON 404, não o HTML do app (cobre o plugin)', async ({ request }) => {
    const resposta = await request.get('/api/nada')
    expect(resposta.status()).toBe(404)
    expect(resposta.headers()['content-type']).toBe('application/json; charset=utf-8')
    expect(await resposta.text()).toBe('{"erro":"rota_nao_encontrada"}')
  })

  test('CORS desligado no servidor real: preflight, GET da API e o app saem sem cabeçalho CORS (PL-1)', async ({ request }) => {
    const outraPorta = { Origin: 'http://localhost:5173' }
    const cabecalhosCors = (resposta: APIResponse) =>
      Object.keys(resposta.headers()).filter((nome) => nome.startsWith('access-control-'))

    // preflight de outra porta de localhost: tem de cair no 404 do plugin, não no 204 do CORS do Vite
    const preflight = await request.fetch('/api/pedidos', {
      method: 'OPTIONS',
      headers: { ...outraPorta, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
    })
    expect(preflight.status()).toBe(404)
    expect(await preflight.text()).toBe('{"erro":"rota_nao_encontrada"}')
    expect(preflight.headers()['access-control-allow-origin']).toBeUndefined()
    expect(preflight.headers()['access-control-allow-methods']).toBeUndefined()
    expect(cabecalhosCors(preflight)).toEqual([])

    // GET de sessão desconhecida
    const desconhecida = await request.get('/api/pedidos/confirmacao?session_id=cs_test_inexistente', { headers: outraPorta })
    expect(desconhecida.status()).toBe(404)
    expect(cabecalhosCors(desconhecida)).toEqual([])

    // GET do session_id de um pedido criado neste teste
    const criacao = await request.post('/api/pedidos', {
      data: {
        itens: [{ key: 'margherita-M', qty: 1 }],
        cliente: { nome: 'Ana Exemplo', telefone: '(11) 90000-0000', querCPF: false, cpf: '' },
      },
    })
    expect(criacao.status()).toBe(201)
    const { url } = (await criacao.json()) as { url: string }
    const idSessao = new URL(url).pathname.split('/').pop() ?? ''
    expect(idSessao).toMatch(/^cs_test_e2e_\d+$/)
    const doPedido = await request.get(`/api/pedidos/confirmacao?session_id=${idSessao}`, { headers: outraPorta })
    expect(doPedido.status()).toBe(200)
    expect(await doPedido.text()).toBe('{"estado":"aguardando_pagamento"}')
    expect(cabecalhosCors(doPedido)).toEqual([])

    // o próprio app
    const app = await request.get('/', { headers: outraPorta })
    expect(app.status()).toBe(200)
    expect(app.headers()['content-type']).toContain('text/html')
    expect(cabecalhosCors(app)).toEqual([])
  })

  test('"← Voltar ao cardápio" e "Alterar pedido" voltam ao Cardápio com o carrinho', async ({ page }) => {
    await irAoCheckoutComDoisItens(page)
    await page.getByRole('button', { name: '← Voltar ao cardápio' }).click()
    await expect(page.getByRole('complementary').getByText('2 pizzas no carrinho')).toBeVisible()

    await page.getByRole('button', { name: 'Finalizar pedido' }).click()
    await expect(page.getByRole('heading', { name: TITULO_CHECKOUT })).toBeVisible()
    await page.getByRole('button', { name: 'Alterar pedido' }).click()
    await expect(page.getByRole('complementary').getByText('2 pizzas no carrinho')).toBeVisible()
  })

  test('carrinho vazio: não há "Finalizar pedido"', async ({ page }) => {
    await irAoCardapio(page)
    await expect(page.getByRole('button', { name: 'Finalizar pedido' })).toHaveCount(0)
  })
})
