import { useEffect, useState } from 'react'
import {
  calcularFrete,
  calcularSubtotal,
  calcularTotal,
  ehFreteGratis,
  type ItemCarrinho,
} from '../../domain/carrinho'
import {
  formatarCPF,
  formatarTelefone,
  temErros,
  validarDadosCliente,
  type DadosCliente,
  type ErrosCliente,
} from '../../domain/cliente'
import { formatarPreco } from '../../domain/moeda'
import { Button } from '../ui/Button'
import { FormularioCliente } from './FormularioCliente'
import { ResumoPedido } from './ResumoPedido'
import { itemResumoDe } from './itemResumoDe'

export interface CheckoutPageProps {
  carrinho: ItemCarrinho[]
  onVoltar: () => void
  /** Cria o pedido e redireciona para o pagamento. Rejeita se a criação falhar. */
  onConfirmar: (dados: DadosCliente) => Promise<void>
}

const SEM_ERROS: ErrosCliente = { nome: null, telefone: null, cpf: null }

export function CheckoutPage({ carrinho, onVoltar, onConfirmar }: CheckoutPageProps) {
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [querCPF, setQuerCPF] = useState(false)
  const [cpf, setCpf] = useState('')
  const [tentou, setTentou] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erroEnvio, setErroEnvio] = useState(false)

  // Volta pelo histórico do navegador (bfcache): a página reaparece como saiu, com o botão desabilitado.
  useEffect(() => {
    function aoMostrarPagina(evento: PageTransitionEvent) {
      if (evento.persisted) setEnviando(false)
    }
    window.addEventListener('pageshow', aoMostrarPagina)
    return () => window.removeEventListener('pageshow', aoMostrarPagina)
  }, [])

  const dados: DadosCliente = { nome, telefone, querCPF, cpf }
  const erros = validarDadosCliente(dados)

  const subtotal = calcularSubtotal(carrinho)
  const frete = calcularFrete(subtotal, carrinho.length > 0)
  const gratis = ehFreteGratis(subtotal)
  const total = calcularTotal(subtotal, frete)

  function handleQuerCPF(marcado: boolean) {
    setQuerCPF(marcado)
    if (!marcado) setCpf('') // P-3 -> A: descarta o CPF (minimização)
  }

  async function handleConfirmar() {
    if (temErros(erros)) {
      setTentou(true)
      return
    }
    if (enviando) return // sem envio duplo
    setErroEnvio(false)
    setEnviando(true)
    try {
      await onConfirmar(dados) // em sucesso `enviando` fica true: o navegador está saindo para o Stripe
    } catch {
      setEnviando(false)
      setErroEnvio(true)
    }
  }

  return (
    <main
      style={{
        maxWidth: '1200px',
        margin: '0 auto',
        padding: 'var(--sp-6) var(--sp-8) var(--sp-10)',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ marginBottom: 'var(--sp-5)' }}>
        <Button variant="secondary" size="sm" onClick={onVoltar}>
          ← Voltar ao cardápio
        </Button>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) 320px',
          gap: 'var(--sp-8)',
          alignItems: 'start',
        }}
      >
        <FormularioCliente
          valores={dados}
          erros={tentou ? erros : SEM_ERROS}
          rotuloConfirmar={`Confirmar pedido · ${formatarPreco(total)}`}
          enviando={enviando}
          erroEnvio={erroEnvio}
          onNome={setNome}
          onTelefone={(v) => setTelefone(formatarTelefone(v))}
          onQuerCPF={handleQuerCPF}
          onCPF={(v) => setCpf(formatarCPF(v))}
          onConfirmar={handleConfirmar}
        />
        <aside style={{ position: 'sticky', top: 'var(--sp-6)' }}>
          <ResumoPedido
            itens={carrinho.map(itemResumoDe)}
            subtotalFormatado={formatarPreco(subtotal)}
            freteFormatado={gratis ? 'Grátis' : formatarPreco(frete)}
            freteGratis={gratis}
            totalFormatado={formatarPreco(total)}
            onAlterar={onVoltar}
          />
        </aside>
      </div>
    </main>
  )
}
