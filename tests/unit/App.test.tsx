import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import type { ItemCarrinho } from '../../src/domain/carrinho'
import type { ResumoConfirmacao } from '../../src/domain/pedido'
import type { ResultadoConfirmacao, RetornoPagamento, ServicosPagamento } from '../../src/servicos/pagamento'

const URL_STRIPE = 'https://checkout.stripe.com/c/pay/cs_test_abc'
const SUCESSO: RetornoPagamento = { tipo: 'sucesso', idSessao: 'cs_test_abc' }
const CANCELADO: RetornoPagamento = { tipo: 'cancelado', ref: '00000000-0000-4000-8000-000000000001' }
const margheritaM: ItemCarrinho = { key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }
const CONFIRMACAO: ResumoConfirmacao = { numero: 1234, itens: [margheritaM], total: 57, cpfMascarado: null }
const PAGO: ResultadoConfirmacao = { estado: 'pago', confirmacao: CONFIRMACAO }
const AGUARDANDO: ResultadoConfirmacao = { estado: 'aguardando_pagamento' }

const TITULO_HOME = 'Pizza artesanal, feita como em casa'
const TITULO_CHECKOUT = 'Quase lá — falta só a gente saber quem é você'
const TITULO_CONFIRMADO = 'Sua pizza já vai pro forno!'
const TITULO_AGUARDANDO = 'Estamos confirmando seu pagamento'
const TEXTO_AGUARDANDO = 'Costuma levar só alguns segundos. Pode deixar esta página aberta.'
const TITULO_NAO_ENCONTRADO = 'Não achamos esse pedido por aqui'
const TEXTO_NAO_ENCONTRADO = 'Se você já pagou, chama a gente que a gente resolve. Volta pro início pra pedir de novo.'
const TITULO_TEMPO_ESGOTADO = 'Ainda não deu pra confirmar seu pagamento'
const TEXTO_TEMPO_ESGOTADO =
  'Atualiza a página pra gente checar de novo. Se você já pagou, chama a gente que a gente resolve.'
const ALERTA_ENVIO = 'Não deu pra abrir o pagamento agora. Tenta de novo daqui a pouquinho?'

/**
 * Dublês dos serviços. `lerRetorno`/`limparUrl` simulam a URL de verdade: o retorno existe enquanto
 * `limparUrl` não foi chamada e some depois.
 */
function criarServicos(retorno: RetornoPagamento | null = null) {
  let naUrl = retorno
  return {
    criarPedido: vi.fn<ServicosPagamento['criarPedido']>(async () => ({ url: URL_STRIPE })),
    consultarConfirmacao: vi.fn<ServicosPagamento['consultarConfirmacao']>(async () => AGUARDANDO),
    recuperarCarrinho: vi.fn<ServicosPagamento['recuperarCarrinho']>(async () => null),
    redirecionar: vi.fn<ServicosPagamento['redirecionar']>(),
    lerRetorno: vi.fn<ServicosPagamento['lerRetorno']>(() => naUrl),
    limparUrl: vi.fn<ServicosPagamento['limparUrl']>(() => {
      naUrl = null
    }),
  }
}

function renderApp(retorno: RetornoPagamento | null = null, servicos = criarServicos(retorno)) {
  const user = userEvent.setup()
  const utils = render(<App servicos={servicos} />)
  return { user, servicos, ...utils }
}

function promessaControlada<T>() {
  let resolver!: (valor: T) => void
  let rejeitar!: (erro: Error) => void
  const promessa = new Promise<T>((resolve, reject) => {
    resolver = resolve
    rejeitar = reject
  })
  return { promessa, resolver, rejeitar }
}

/** Deixa as promessas pendentes assentarem (e, com relógio falso, avança `ms`). */
async function avancar(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const titulo = (nome: string) => screen.getByRole('heading', { level: 1, name: nome })
const semTitulo = (nome: string) => expect(screen.queryByRole('heading', { name: nome })).not.toBeInTheDocument()
const wordmark = () => screen.getByRole('button', { name: 'Pizzaria Dona Massa' })

afterEach(() => {
  vi.useRealTimers()
})

describe('App — navegação e carrinho', () => {
  it('sem retorno de pagamento: abre na Home e não consulta nada', () => {
    const { servicos } = renderApp()
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    expect(servicos.consultarConfirmacao).not.toHaveBeenCalled()
    expect(servicos.recuperarCarrinho).not.toHaveBeenCalled()
    expect(servicos.limparUrl).not.toHaveBeenCalled()
  })

  it('navega para o Cardápio ao clicar em um CTA da Home', async () => {
    const { user } = renderApp()
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    expect(screen.getByRole('heading', { name: 'Nossas pizzas' })).toBeInTheDocument()
    semTitulo(TITULO_HOME)
  })

  it('volta para a Home ao clicar no título da marca na tela de Cardápio', async () => {
    const { user } = renderApp()
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    await user.click(wordmark())
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    semTitulo('Nossas pizzas')
  })

  async function irAoCardapioEAdicionarMargherita(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    await user.click(screen.getAllByRole('button', { name: /Adicionar/ })[0]) // Margherita M = R$ 45
  }

  async function preencherEConfirmar(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Finalizar pedido' }))
    expect(titulo(TITULO_CHECKOUT)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Seu nome'), 'Ana Exemplo')
    await user.type(screen.getByLabelText('Telefone (com DDD)'), '11900000000')
    await user.click(screen.getByRole('button', { name: 'Confirmar pedido · R$ 57,00' }))
  }

  it('o carrinho sobrevive à ida e volta Home <-> Cardápio (P-6)', async () => {
    const { user } = renderApp()
    await irAoCardapioEAdicionarMargherita(user)
    await user.click(wordmark())
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    expect(screen.getByText('1 pizza no carrinho')).toBeInTheDocument()
  })

  it('"← Voltar ao cardápio" preserva o carrinho', async () => {
    const { user } = renderApp()
    await irAoCardapioEAdicionarMargherita(user)
    await user.click(screen.getByRole('button', { name: 'Finalizar pedido' }))
    await user.click(screen.getByRole('button', { name: '← Voltar ao cardápio' }))
    expect(screen.getByRole('heading', { name: 'Nossas pizzas' })).toBeInTheDocument()
    expect(screen.getByText('1 pizza no carrinho')).toBeInTheDocument()
  })

  it('FR-2: wordmark no checkout -> Home -> Cardápio preserva o carrinho (P-6)', async () => {
    const { user } = renderApp()
    await irAoCardapioEAdicionarMargherita(user)
    await user.click(screen.getByRole('button', { name: 'Finalizar pedido' }))
    await user.click(wordmark())
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    expect(screen.getByText('1 pizza no carrinho')).toBeInTheDocument()
  })

  it('confirmar: cria o pedido só com key/qty + dados do cliente e redireciona; NÃO mostra "Pedido confirmado"', async () => {
    const { user, servicos } = renderApp()
    await irAoCardapioEAdicionarMargherita(user)
    await preencherEConfirmar(user)
    expect(servicos.criarPedido).toHaveBeenCalledTimes(1)
    expect(servicos.criarPedido).toHaveBeenCalledWith([{ key: 'margherita-M', qty: 1 }], {
      nome: 'Ana Exemplo',
      telefone: '(11) 90000-0000',
      querCPF: false,
      cpf: '',
    })
    expect(servicos.redirecionar).toHaveBeenCalledTimes(1)
    expect(servicos.redirecionar).toHaveBeenCalledWith(URL_STRIPE)
    semTitulo(TITULO_CONFIRMADO)
    // a tela não muda e o carrinho não esvazia: o navegador está saindo para o Stripe
    expect(titulo(TITULO_CHECKOUT)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmar pedido · R$ 57,00' })).toBeDisabled()
    expect(within(screen.getByRole('complementary')).getByText('Margherita da casa')).toBeInTheDocument()
  })

  it('criarPedido rejeita: continua no Checkout com o alerta, sem redirecionar, e o carrinho fica intacto', async () => {
    const servicos = criarServicos()
    servicos.criarPedido.mockRejectedValueOnce(new Error('Falha no pagamento'))
    const { user } = renderApp(null, servicos)
    await irAoCardapioEAdicionarMargherita(user)
    await preencherEConfirmar(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(ALERTA_ENVIO)
    expect(servicos.redirecionar).not.toHaveBeenCalled()
    expect(titulo(TITULO_CHECKOUT)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmar pedido · R$ 57,00' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: '← Voltar ao cardápio' }))
    expect(screen.getByText('1 pizza no carrinho')).toBeInTheDocument()
  })

  // L-1: saída do Checkout com a criação do pedido em voo. [rótulo do teste, botão de saída, título da tela de destino]
  const SAIDAS_DO_CHECKOUT = [
    ['"← Voltar ao cardápio"', '← Voltar ao cardápio', 'Nossas pizzas'],
    ['"Alterar pedido"', 'Alterar pedido', 'Nossas pizzas'],
    ['o wordmark do header', 'Pizzaria Dona Massa', TITULO_HOME],
  ] as const

  async function sairComACriacaoEmVoo(botaoDeSaida: string) {
    const emVoo = promessaControlada<{ url: string }>()
    const servicos = criarServicos()
    servicos.criarPedido.mockReturnValueOnce(emVoo.promessa)
    const { user } = renderApp(null, servicos)
    await irAoCardapioEAdicionarMargherita(user)
    await preencherEConfirmar(user)
    expect(servicos.criarPedido).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: botaoDeSaida }))
    return { emVoo, servicos, user }
  }

  async function esperaCarrinhoIntacto(user: ReturnType<typeof userEvent.setup>, tituloDoDestino: string) {
    expect(screen.getByRole('heading', { name: tituloDoDestino })).toBeInTheDocument()
    semTitulo(TITULO_CHECKOUT)
    semTitulo(TITULO_CONFIRMADO)
    if (tituloDoDestino === TITULO_HOME) await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    expect(screen.getByText('1 pizza no carrinho')).toBeInTheDocument()
  }

  it.each(SAIDAS_DO_CHECKOUT)(
    'L-1: sair por %s e a criação RESOLVER depois -> não redireciona e a tela não muda',
    async (_rotulo, botaoDeSaida, tituloDoDestino) => {
      const { emVoo, servicos, user } = await sairComACriacaoEmVoo(botaoDeSaida)
      await act(async () => {
        emVoo.resolver({ url: URL_STRIPE })
      })
      expect(servicos.redirecionar).not.toHaveBeenCalled()
      await esperaCarrinhoIntacto(user, tituloDoDestino)
    },
  )

  it.each(SAIDAS_DO_CHECKOUT)(
    'L-1: sair por %s e a criação REJEITAR depois -> nenhum alerta (e nenhuma rejeição não tratada)',
    async (_rotulo, botaoDeSaida, tituloDoDestino) => {
      const { emVoo, servicos, user } = await sairComACriacaoEmVoo(botaoDeSaida)
      // Se o App deixasse a rejeição escapar, o Vitest acusaria "Unhandled Rejection" e a execução falharia.
      await act(async () => {
        emVoo.rejeitar(new Error('Falha no pagamento'))
      })
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(servicos.redirecionar).not.toHaveBeenCalled()
      await esperaCarrinhoIntacto(user, tituloDoDestino)
    },
  )

  it('L-1: voltar ao Checkout e confirmar de novo é uma tentativa nova -> redireciona UMA vez', async () => {
    const { emVoo, servicos, user } = await sairComACriacaoEmVoo('← Voltar ao cardápio')
    await preencherEConfirmar(user) // segunda tentativa, com a primeira ainda em voo
    expect(servicos.criarPedido).toHaveBeenCalledTimes(2)
    expect(servicos.redirecionar).toHaveBeenCalledTimes(1)
    expect(servicos.redirecionar).toHaveBeenCalledWith(URL_STRIPE)
    await act(async () => {
      emVoo.resolver({ url: 'https://checkout.stripe.com/c/pay/cs_test_da_tentativa_abandonada' })
    })
    expect(servicos.redirecionar).toHaveBeenCalledTimes(1) // a resposta da tentativa abandonada segue ignorada
  })

  it('L-1: sem sair do Checkout, a rejeição continua virando alerta', async () => {
    const emVoo = promessaControlada<{ url: string }>()
    const servicos = criarServicos()
    servicos.criarPedido.mockReturnValueOnce(emVoo.promessa)
    const { user } = renderApp(null, servicos)
    await irAoCardapioEAdicionarMargherita(user)
    await preencherEConfirmar(user)
    await act(async () => {
      emVoo.rejeitar(new Error('Falha no pagamento'))
    })
    expect(screen.getByRole('alert')).toHaveTextContent(ALERTA_ENVIO)
    expect(servicos.redirecionar).not.toHaveBeenCalled()
  })
})

describe('App — retorno do pagamento sob <StrictMode> (achado 1)', () => {
  function renderEstrito(servicos: ReturnType<typeof criarServicos>) {
    render(
      <StrictMode>
        <App servicos={servicos} />
      </StrictMode>,
    )
  }

  it('sucesso + pago -> "Pedido confirmado" com o número', async () => {
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockResolvedValue(PAGO)
    renderEstrito(servicos)
    expect(await screen.findByRole('heading', { level: 1, name: TITULO_CONFIRMADO })).toBeInTheDocument()
    expect(screen.getByText('Pedido #1234')).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalled()
  })

  it('cancelado com itens -> Checkout com o item no aside', async () => {
    const servicos = criarServicos(CANCELADO)
    servicos.recuperarCarrinho.mockResolvedValue([margheritaM])
    renderEstrito(servicos)
    expect(await screen.findByRole('heading', { level: 1, name: TITULO_CHECKOUT })).toBeInTheDocument()
    expect(within(screen.getByRole('complementary')).getByText('Margherita da casa')).toBeInTheDocument()
  })

  it('sucesso + aguardando -> aviso "aguardando", sem limpar a URL', async () => {
    const servicos = criarServicos(SUCESSO)
    renderEstrito(servicos)
    expect(await screen.findByRole('heading', { level: 1, name: TITULO_AGUARDANDO })).toBeInTheDocument()
    expect(servicos.limparUrl).not.toHaveBeenCalled()
  })
})

describe('App — retorno com sucesso', () => {
  it('enquanto a 1ª consulta não volta: só o header, sem aviso, e a URL não é limpa', async () => {
    const consulta = promessaControlada<ResultadoConfirmacao>()
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockReturnValueOnce(consulta.promessa)
    renderApp(SUCESSO, servicos)
    expect(wordmark()).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByRole('main')).not.toBeInTheDocument()
    expect(servicos.consultarConfirmacao).toHaveBeenCalledWith('cs_test_abc')
    expect(servicos.limparUrl).not.toHaveBeenCalled()

    await act(async () => {
      consulta.resolver(PAGO)
    })
    expect(titulo(TITULO_CONFIRMADO)).toBeInTheDocument()
    expect(screen.getByText('Pedido #1234')).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1) // só DEPOIS de a consulta resolver
    expect(document.body.textContent).not.toContain('Ana Exemplo')
    expect(document.body.textContent).not.toContain('90000-0000')
  })

  it('pago -> "Voltar para o início" -> Home; o Cardápio está vazio', async () => {
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockResolvedValue(PAGO)
    const { user } = renderApp(SUCESSO, servicos)
    expect(await screen.findByRole('heading', { level: 1, name: TITULO_CONFIRMADO })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Voltar para o início' }))
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    expect(screen.getByText('Nenhuma pizza ainda')).toBeInTheDocument()
  })

  it('aguardando duas vezes e depois pago: uma consulta a cada 2 s; a URL só é limpa na confirmação', async () => {
    vi.useFakeTimers()
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockResolvedValueOnce(AGUARDANDO).mockResolvedValueOnce(AGUARDANDO).mockResolvedValueOnce(PAGO)
    renderApp(SUCESSO, servicos)
    await avancar()
    expect(titulo(TITULO_AGUARDANDO)).toBeInTheDocument()
    expect(screen.getByText(TEXTO_AGUARDANDO)).toBeInTheDocument()
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(1)
    await avancar(1999)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(1)
    await avancar(1)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(2)
    expect(titulo(TITULO_AGUARDANDO)).toBeInTheDocument()
    expect(servicos.limparUrl).not.toHaveBeenCalled()
    await avancar(2000)
    expect(titulo(TITULO_CONFIRMADO)).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1)
    await avancar(60_000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(3)
  })

  it('falha transitória (achado 7a): duas rejeições mostram "aguardando", nunca "não encontrado"; depois confirma', async () => {
    vi.useFakeTimers()
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao
      .mockRejectedValueOnce(new Error('Falha no pagamento'))
      .mockRejectedValueOnce(new Error('Falha no pagamento'))
      .mockResolvedValueOnce(PAGO)
    renderApp(SUCESSO, servicos)
    await avancar()
    expect(titulo(TITULO_AGUARDANDO)).toBeInTheDocument()
    semTitulo(TITULO_NAO_ENCONTRADO)
    await avancar(2000)
    expect(titulo(TITULO_AGUARDANDO)).toBeInTheDocument()
    semTitulo(TITULO_NAO_ENCONTRADO)
    expect(servicos.limparUrl).not.toHaveBeenCalled()
    await avancar(2000)
    expect(titulo(TITULO_CONFIRMADO)).toBeInTheDocument()
  })

  it.each([
    ['30 respostas "aguardando"', () => Promise.resolve(AGUARDANDO)],
    ['30 rejeições seguidas', () => Promise.reject(new Error('Falha no pagamento'))],
  ])('tempo esgotado (achado 7b) com %s: não há 31ª consulta, copy de PG-6, URL mantida', async (_nome, resposta) => {
    vi.useFakeTimers()
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockImplementation(resposta)
    renderApp(SUCESSO, servicos)
    await avancar()
    await avancar(28 * 2000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(29)
    expect(titulo(TITULO_AGUARDANDO)).toBeInTheDocument()
    await avancar(2000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(30)
    expect(titulo(TITULO_TEMPO_ESGOTADO)).toBeInTheDocument()
    expect(screen.getByText(TEXTO_TEMPO_ESGOTADO)).toBeInTheDocument()
    await avancar(120_000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(30)
    expect(servicos.limparUrl).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Voltar para o início' }))
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1)
  })

  it('não encontrado: copy de PG-3, URL limpa, sem nova consulta; "Voltar para o início" -> Home', async () => {
    vi.useFakeTimers()
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockResolvedValue({ estado: 'nao_encontrado' })
    renderApp(SUCESSO, servicos)
    await avancar()
    expect(titulo(TITULO_NAO_ENCONTRADO)).toBeInTheDocument()
    expect(screen.getByText(TEXTO_NAO_ENCONTRADO)).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1)
    await avancar(60_000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Voltar para o início' }))
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
  })

  it('desmontar durante a espera cancela o temporizador: nenhuma consulta nova', async () => {
    vi.useFakeTimers()
    const { servicos, unmount } = renderApp(SUCESSO)
    await avancar()
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(1)
    unmount()
    await avancar(60_000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(1)
  })
})

describe('App — sair da tela de retorno encerra a consulta (achado 17)', () => {
  it('wordmark durante "aguardando": Home, URL limpa, nenhuma consulta nova, e um "pago" tardio não tira da Home', async () => {
    vi.useFakeTimers()
    const { servicos } = renderApp(SUCESSO)
    await avancar()
    expect(titulo(TITULO_AGUARDANDO)).toBeInTheDocument()
    fireEvent.click(wordmark())
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1)
    servicos.consultarConfirmacao.mockResolvedValue(PAGO)
    await avancar(60_000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    semTitulo(TITULO_CONFIRMADO)
  })

  it('consulta em voo que resolve "pago" DEPOIS da saída é ignorada', async () => {
    vi.useFakeTimers()
    const emVoo = promessaControlada<ResultadoConfirmacao>()
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockResolvedValueOnce(AGUARDANDO).mockReturnValueOnce(emVoo.promessa)
    renderApp(SUCESSO, servicos)
    await avancar()
    await avancar(2000) // a 2ª consulta saiu e está pendente
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(2)
    fireEvent.click(wordmark())
    await act(async () => {
      emVoo.resolver(PAGO)
    })
    await avancar(60_000)
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    semTitulo(TITULO_CONFIRMADO)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(2)
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1) // só a da saída
  })

  it('cancelado: recuperarCarrinho que resolve depois da saída é ignorado (Home, carrinho vazio)', async () => {
    const emVoo = promessaControlada<ItemCarrinho[] | null>()
    const servicos = criarServicos(CANCELADO)
    servicos.recuperarCarrinho.mockReturnValueOnce(emVoo.promessa)
    const { user } = renderApp(CANCELADO, servicos)
    await user.click(wordmark())
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    await act(async () => {
      emVoo.resolver([margheritaM])
    })
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    expect(screen.getByText('Nenhuma pizza ainda')).toBeInTheDocument()
  })
})

describe('App — retorno cancelado', () => {
  it('com itens: Checkout com o item no aside e os campos vazios; a URL é limpa; voltar mostra o carrinho', async () => {
    const servicos = criarServicos(CANCELADO)
    servicos.recuperarCarrinho.mockResolvedValue([margheritaM])
    const { user } = renderApp(CANCELADO, servicos)
    expect(await screen.findByRole('heading', { level: 1, name: TITULO_CHECKOUT })).toBeInTheDocument()
    expect(servicos.recuperarCarrinho).toHaveBeenCalledWith(CANCELADO.ref)
    expect(servicos.consultarConfirmacao).not.toHaveBeenCalled()
    expect(within(screen.getByRole('complementary')).getByText('Margherita da casa')).toBeInTheDocument()
    expect(screen.getByLabelText('Seu nome')).toHaveValue('')
    expect(screen.getByLabelText('Telefone (com DDD)')).toHaveValue('')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: '← Voltar ao cardápio' }))
    expect(screen.getByText('1 pizza no carrinho')).toBeInTheDocument()
  })

  it('sem pedido (null): Cardápio com "Nenhuma pizza ainda"; a URL é limpa', async () => {
    const { servicos } = renderApp(CANCELADO)
    expect(await screen.findByRole('heading', { name: 'Nossas pizzas' })).toBeInTheDocument()
    expect(screen.getByText('Nenhuma pizza ainda')).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1)
  })
})
