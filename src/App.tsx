import { useEffect, useRef, useState } from 'react'
import { CardapioHeader } from './components/cardapio/CardapioHeader'
import { CardapioPage } from './components/cardapio/CardapioPage'
import { AvisoPagamento } from './components/checkout/AvisoPagamento'
import { CheckoutPage } from './components/checkout/CheckoutPage'
import { PedidoConfirmado } from './components/checkout/PedidoConfirmado'
import { HomePage } from './components/home/HomePage'
import type { ItemCarrinho } from './domain/carrinho'
import type { DadosCliente } from './domain/cliente'
import type { ResumoConfirmacao } from './domain/pedido'
import { servicosPagamento, type ResultadoConfirmacao, type ServicosPagamento } from './servicos/pagamento'

type Tela = 'home' | 'cardapio' | 'checkout' | 'confirmacao' | 'retorno'
type EstadoRetorno = 'consultando' | 'aguardando' | 'nao_encontrado' | 'tempo_esgotado'

// Parâmetros da consulta na volta do pagamento (spec, dúvida 4): 30 consultas, uma a cada 2 s.
const MAXIMO_DE_CONSULTAS = 30
const INTERVALO_ENTRE_CONSULTAS_MS = 2000

// Copy aprovada pelo PO em PG-3 e PG-6.
const AVISOS: Record<Exclude<EstadoRetorno, 'consultando'>, { titulo: string; texto: string }> = {
  aguardando: {
    titulo: 'Estamos confirmando seu pagamento',
    texto: 'Costuma levar só alguns segundos. Pode deixar esta página aberta.',
  },
  nao_encontrado: {
    titulo: 'Não achamos esse pedido por aqui',
    texto: 'Se você já pagou, chama a gente que a gente resolve. Volta pro início pra pedir de novo.',
  },
  tempo_esgotado: {
    titulo: 'Ainda não deu pra confirmar seu pagamento',
    texto: 'Atualiza a página pra gente checar de novo. Se você já pagou, chama a gente que a gente resolve.',
  },
}

export interface AppProps {
  /** Só os testes passam: dublês no lugar das chamadas à API local e da URL do navegador. */
  servicos?: ServicosPagamento
}

function App({ servicos = servicosPagamento }: AppProps) {
  // Lido UMA vez, sem efeito colateral: em StrictMode o inicializador roda duas vezes e lê o mesmo valor.
  const [retornoInicial] = useState(() => servicos.lerRetorno())
  const [retornoAtivo, setRetornoAtivo] = useState(retornoInicial !== null)
  const [tela, setTela] = useState<Tela>(retornoInicial !== null ? 'retorno' : 'home')
  const [retorno, setRetorno] = useState<EstadoRetorno>('consultando')
  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([]) // P-6: sobrevive Home <-> Cardápio
  const [confirmacao, setConfirmacao] = useState<ResumoConfirmacao | null>(null) // sem nome/telefone/CPF completo
  // L-1: identidade da tentativa de criar o pedido. Toda saída do Checkout a invalida.
  const tentativaDeEnvio = useRef(0)

  // Efeito REEXECUTÁVEL (StrictMode: efeito -> limpeza -> efeito). Tudo o que muda estado, limpa a URL ou
  // agenda nova consulta só acontece com `ativo`; a limpeza anula a execução e cancela o temporizador.
  // `servicos` entra nas dependências só para o lint: é estável (constante do módulo ou dublê fixo do teste).
  useEffect(() => {
    if (retornoInicial === null || !retornoAtivo) return
    let ativo = true
    let temporizador: ReturnType<typeof setTimeout> | undefined

    if (retornoInicial.tipo === 'cancelado') {
      void servicos.recuperarCarrinho(retornoInicial.ref).then((itens) => {
        if (!ativo) return
        if (itens !== null) {
          setCarrinho(itens)
          setTela('checkout')
        } else {
          setTela('cardapio')
        }
        servicos.limparUrl()
        setRetornoAtivo(false)
      })
    } else {
      const { idSessao } = retornoInicial
      let consultasFeitas = 0
      const consultar = async () => {
        consultasFeitas += 1
        let resultado: ResultadoConfirmacao
        try {
          resultado = await servicos.consultarConfirmacao(idSessao)
        } catch {
          resultado = { estado: 'aguardando_pagamento' } // falha transitória (502, 500, rede): conta e tenta de novo
        }
        if (!ativo) return
        if (resultado.estado === 'pago') {
          setConfirmacao(resultado.confirmacao)
          setTela('confirmacao')
          servicos.limparUrl()
          setRetornoAtivo(false)
        } else if (resultado.estado === 'nao_encontrado') {
          setRetorno('nao_encontrado')
          servicos.limparUrl()
          setRetornoAtivo(false)
        } else if (consultasFeitas >= MAXIMO_DE_CONSULTAS) {
          setRetorno('tempo_esgotado') // a URL fica: F5 é o "checar de novo"
          setRetornoAtivo(false)
        } else {
          setRetorno('aguardando') // a URL fica: F5 retoma a consulta
          temporizador = setTimeout(() => void consultar(), INTERVALO_ENTRE_CONSULTAS_MS)
        }
      }
      void consultar()
    }

    return () => {
      ativo = false
      clearTimeout(temporizador)
    }
  }, [retornoInicial, retornoAtivo, servicos])

  // Único caminho de saída da tela de retorno (header e "Voltar para o início"): encerra a consulta e limpa a URL.
  function irParaHome() {
    tentativaDeEnvio.current += 1
    setRetornoAtivo(false)
    setConfirmacao(null)
    setTela('home')
    servicos.limparUrl()
  }

  // "← Voltar ao cardápio" e "Alterar pedido": saem do Checkout e invalidam a tentativa em voo (L-1).
  function voltarAoCardapio() {
    tentativaDeEnvio.current += 1
    setTela('cardapio')
  }

  async function handleConfirmar(dados: DadosCliente) {
    tentativaDeEnvio.current += 1
    const estaTentativa = tentativaDeEnvio.current
    const aindaVale = () => tentativaDeEnvio.current === estaTentativa
    let url: string
    try {
      // O servidor recalcula preço, frete e total pelo catálogo: daqui só saem a chave e a quantidade.
      const criado = await servicos.criarPedido(
        carrinho.map(({ key, qty }) => ({ key, qty })),
        dados,
      )
      url = criado.url
    } catch (erro) {
      if (!aindaVale()) return // o cliente saiu do Checkout: sem alerta e sem rejeição não tratada
      throw erro // ainda no Checkout: o CheckoutPage mostra o alerta
    }
    if (!aindaVale()) return // o cliente saiu do Checkout: a resposta é ignorada, sem redirecionamento
    servicos.redirecionar(url) // o carrinho e a tela ficam como estão: o navegador está saindo
  }

  if (tela === 'home') {
    return <HomePage onNavigateToCardapio={() => setTela('cardapio')} />
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--surface-page)',
        fontFamily: 'var(--font-body)',
        color: 'var(--text-body)',
      }}
    >
      <CardapioHeader onNavigateToHome={irParaHome} />
      {tela === 'cardapio' && (
        <main style={{ maxWidth: '1200px', margin: '0 auto', padding: 'var(--sp-10) var(--sp-8) var(--sp-16)' }}>
          <CardapioPage carrinho={carrinho} onCarrinhoChange={setCarrinho} onFinalizar={() => setTela('checkout')} />
        </main>
      )}
      {tela === 'checkout' && (
        <CheckoutPage carrinho={carrinho} onVoltar={voltarAoCardapio} onConfirmar={handleConfirmar} />
      )}
      {tela === 'confirmacao' && confirmacao && <PedidoConfirmado confirmacao={confirmacao} onInicio={irParaHome} />}
      {tela === 'retorno' && retorno !== 'consultando' && <AvisoPagamento {...AVISOS[retorno]} onInicio={irParaHome} />}
    </div>
  )
}

export default App
