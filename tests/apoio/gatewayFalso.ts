import { vi } from 'vitest'
import { ErroAssinatura, type EventoPagamento, type GatewayPagamento, type PedidoParaCobrar, type SituacaoSessao } from '../../server/gateway'

/** Dados fictícios da casa (os mesmos da feature 2). Nenhum outro dado pessoal entra em teste. */
export const CLIENTE_FICTICIO = { nome: 'Ana Exemplo', telefone: '(11) 90000-0000', querCPF: true, cpf: '123.456.789-09' }
export const CLIENTE_COM_ERROS = { nome: '', telefone: '(11) 9000', querCPF: true, cpf: '123.456.789-00' }
export const DADOS_PESSOAIS_FICTICIOS = ['Ana Exemplo', 'Exemplo', '11900000000', '90000-0000', '12345678909', '123.456.789-09']

export interface GatewayFalso extends GatewayPagamento {
  criarSessao: ReturnType<typeof vi.fn<GatewayPagamento['criarSessao']>>
  consultarSessao: ReturnType<typeof vi.fn<GatewayPagamento['consultarSessao']>>
  verificarEvento: ReturnType<typeof vi.fn<GatewayPagamento['verificarEvento']>>
  /** O que `consultarSessao` responde para um id de sessão. */
  situacoes: Map<string, SituacaoSessao>
}

/**
 * Dublê do gateway, sem rede. `criarSessao` devolve `cs_test_falso_<n>`; `consultarSessao` responde o que
 * estiver em `situacoes` (padrão: `unpaid`); `verificarEvento` aceita só a assinatura literal `assinatura-valida`
 * e lê o corpo como JSON `{ tipo, sessao }`.
 */
export function criarGatewayFalso(): GatewayFalso {
  let n = 0
  const situacoes = new Map<string, SituacaoSessao>()
  return {
    situacoes,
    criarSessao: vi.fn(async (_pedido: PedidoParaCobrar) => {
      n += 1
      return { id: `cs_test_falso_${n}`, url: `https://checkout.stripe.com/c/pay/cs_test_falso_${n}` }
    }),
    consultarSessao: vi.fn(
      async (idSessao: string): Promise<SituacaoSessao> =>
        situacoes.get(idSessao) ?? { id: idSessao, statusPagamento: 'unpaid', totalCentavos: null, moeda: 'brl' },
    ),
    verificarEvento: vi.fn((corpoCru: Buffer, assinatura: string | null): EventoPagamento => {
      if (assinatura !== 'assinatura-valida') throw new ErroAssinatura()
      return JSON.parse(corpoCru.toString('utf8')) as EventoPagamento
    }),
  }
}

/** Relógio e gerador de `ref` controlados pelo teste. */
export function criarRelogio(inicio = 1_800_000_000_000) {
  let agora = inicio
  let n = 0
  return {
    agora: () => agora,
    avancar: (ms: number) => {
      agora += ms
    },
    gerarRef: () => {
      n += 1
      return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
    },
  }
}
