// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

// O plugin pertence ao projeto TS `tsconfig.node.json` (nodenext). Para este arquivo (projeto `tsconfig.server.json`)
// não o puxar para um segundo projeto, ele entra por import dinâmico com o caminho numa variável: o Vitest
// carrega o módulo, o `tsc` não o segue. A forma usada aqui é declarada à mão, só com o que o teste toca.
type Proximo = () => void
type Middleware = (req: { url?: string }, res: RespostaFalsa, next: Proximo) => void
interface ServidorFalso {
  ssrLoadModule: (caminho: string) => Promise<Record<string, unknown>>
  middlewares: { use: (middleware: Middleware) => void }
  httpServer: { address: () => { port: number } | string | null } | null
}
interface PluginSobTeste {
  name: string
  configureServer: (server: ServidorFalso) => void
}
type FabricaDoPlugin = (opcoes: { modo: string; env: Record<string, string> }) => PluginSobTeste

const CAMINHO_DO_PLUGIN = '../../server/pluginPagamento.ts'
async function carregarPlugin(): Promise<FabricaDoPlugin> {
  const modulo = (await import(/* @vite-ignore */ CAMINHO_DO_PLUGIN)) as { pluginPagamento: FabricaDoPlugin }
  return modulo.pluginPagamento
}

interface RespostaFalsa {
  statusCode: number
  headersSent: boolean
  cabecalhos: Record<string, string>
  corpo: string | null
  setHeader: (nome: string, valor: string) => void
  end: (corpo?: string) => void
}

function resFalsa(): RespostaFalsa {
  return {
    statusCode: 0,
    headersSent: false,
    cabecalhos: {},
    corpo: null,
    setHeader(nome, valor) {
      this.cabecalhos[nome] = valor
    },
    end(corpo) {
      this.corpo = corpo ?? ''
    },
  }
}

/** Monta o plugin sobre um servidor falso: nenhum Vite, nenhuma porta, nenhum módulo real do servidor. */
async function montar(modo = 'development') {
  const contexto = { estado: 'o-contexto-do-teste' }
  const criarContexto = vi.fn((_opcoes: Record<string, unknown>) => contexto)
  const criarGatewayStripe = vi.fn()
  const gatewayDuble = { duble: true }
  const criarGatewayDuble = vi.fn(() => gatewayDuble)
  const atender = vi.fn(async (_req: { url?: string }, res: RespostaFalsa, _contexto: unknown, _porta: number) => {
    res.statusCode = 200
    res.end('{"ok":true}')
  })
  const modulos: Record<string, Record<string, unknown>> = {
    '/server/app.ts': { criarContexto },
    '/server/gatewayStripe.ts': { criarGatewayStripe },
    '/tests/e2e/apoio/gatewayDuble.ts': { criarGatewayDuble },
    '/server/entradaNode.ts': { atender },
  }
  const ssrLoadModule = vi.fn(async (caminho: string) => {
    const modulo = modulos[caminho]
    if (!modulo) throw new Error(`módulo inesperado: ${caminho}`)
    return modulo
  })
  let middleware: Middleware | null = null
  const servidor: ServidorFalso = {
    ssrLoadModule,
    middlewares: { use: (m) => void (middleware = m) },
    httpServer: { address: () => ({ port: 3102 }) },
  }
  const env = { STRIPE_SECRET_KEY: 'rk_test_ficticia' }
  const plugin = (await carregarPlugin())({ modo, env })
  plugin.configureServer(servidor)

  /** Entrega uma requisição ao middleware e espera a resposta (ou o `next`). */
  const pedir = (url: string) =>
    new Promise<{ res: RespostaFalsa; passouAdiante: boolean }>((resolve) => {
      const res = resFalsa()
      const end = res.end.bind(res)
      res.end = (corpo) => {
        end(corpo)
        resolve({ res, passouAdiante: false })
      }
      ;(middleware as Middleware)({ url }, res, () => resolve({ res, passouAdiante: true }))
    })

  return { pedir, modulos, ssrLoadModule, criarContexto, criarGatewayStripe, criarGatewayDuble, gatewayDuble, atender, contexto, env }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('pluginPagamento (sem Vite: servidor falso)', () => {
  it.each(['/', '/src/main.tsx', '/apix', '/api-docs'])('%s não é da API: passa adiante sem carregar nada', async (url) => {
    const m = await montar()
    expect((await m.pedir(url)).passouAdiante).toBe(true)
    expect(m.ssrLoadModule).not.toHaveBeenCalled()
  })

  it.each(['/api', '/api/nada', '/api/pedidos/confirmacao?session_id=cs_test_abc'])(
    '%s é da API: entrega a atender com o contexto e a porta resolvida, e NUNCA passa adiante',
    async (url) => {
      const m = await montar()
      const { res, passouAdiante } = await m.pedir(url)
      expect(passouAdiante).toBe(false)
      expect(res.statusCode).toBe(200)
      expect(m.atender).toHaveBeenCalledTimes(1)
      const [req, , contexto, porta] = m.atender.mock.calls[0]
      expect(req.url).toBe(url)
      expect(contexto).toBe(m.contexto)
      expect(porta).toBe(3102)
    },
  )

  it('o contexto é criado UMA vez, com modo, env e a fábrica do gateway real; fora do modo e2e o dublê não é carregado', async () => {
    const m = await montar('development')
    await m.pedir('/api/nada')
    await m.pedir('/api/nada')
    await Promise.all([m.pedir('/api/nada'), m.pedir('/api/nada')])
    expect(m.criarContexto).toHaveBeenCalledTimes(1)
    expect(m.criarContexto).toHaveBeenCalledWith({
      modo: 'development',
      env: m.env,
      criarGatewayStripe: m.criarGatewayStripe,
      gatewayDuble: undefined,
    })
    expect(m.ssrLoadModule.mock.calls.map(([caminho]) => caminho)).not.toContain('/tests/e2e/apoio/gatewayDuble.ts')
    expect(m.atender).toHaveBeenCalledTimes(4)
  })

  it('duas primeiras requisições simultâneas compartilham o mesmo contexto', async () => {
    const m = await montar()
    await Promise.all([m.pedir('/api/nada'), m.pedir('/api/nada')])
    expect(m.criarContexto).toHaveBeenCalledTimes(1)
  })

  it('modo e2e: carrega o dublê e o injeta em criarContexto', async () => {
    const m = await montar('e2e')
    await m.pedir('/api/nada')
    expect(m.criarGatewayDuble).toHaveBeenCalledTimes(1)
    expect(m.criarContexto.mock.calls[0][0].gatewayDuble).toBe(m.gatewayDuble)
    expect(m.criarContexto.mock.calls[0][0].modo).toBe('e2e')
  })

  it('falha ao ATENDER não zera o estado: 500 de código fixo e o contexto continua o mesmo (achado 5)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const m = await montar()
    await m.pedir('/api/nada')
    m.atender.mockRejectedValueOnce(new Error('falhou com Ana Exemplo'))
    const { res } = await m.pedir('/api/nada')
    expect(res.statusCode).toBe(500)
    expect(res.cabecalhos['content-type']).toBe('application/json; charset=utf-8')
    expect(res.corpo).toBe('{"erro":"erro_interno"}')
    expect(log.mock.calls).toEqual([['[pagamento] erro_interno']])
    await m.pedir('/api/nada')
    expect(m.criarContexto).toHaveBeenCalledTimes(1) // o contexto (e os pedidos em memória) NÃO foi recriado
    expect(m.atender.mock.calls.map((chamada) => chamada[2])).toEqual([m.contexto, m.contexto, m.contexto])
  })

  it('falha ao CRIAR o contexto: 500, e a requisição seguinte tenta criar de novo', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const m = await montar()
    m.criarContexto.mockImplementationOnce(() => {
      throw new Error('falha na criação')
    })
    const primeira = await m.pedir('/api/nada')
    expect(primeira.res.statusCode).toBe(500)
    expect(primeira.res.corpo).toBe('{"erro":"erro_interno"}')
    expect(m.atender).not.toHaveBeenCalled()
    const segunda = await m.pedir('/api/nada')
    expect(segunda.res.statusCode).toBe(200)
    expect(m.criarContexto).toHaveBeenCalledTimes(2)
    expect(log.mock.calls).toEqual([['[pagamento] erro_interno']])
  })

  it('módulo recarregado: o contexto é reaproveitado e quem atende é o atender NOVO', async () => {
    const m = await montar()
    await m.pedir('/api/nada')
    // o Vite recarregou os módulos do servidor: ssrLoadModule passa a devolver objetos novos
    const atenderNovo = vi.fn(async (_req: { url?: string }, res: RespostaFalsa, _contexto: unknown, _porta: number) => {
      res.statusCode = 200
      res.end('{"ok":"novo"}')
    })
    const criarContextoNovo = vi.fn(() => ({ estado: 'outro-contexto' }))
    m.modulos['/server/entradaNode.ts'] = { atender: atenderNovo }
    m.modulos['/server/app.ts'] = { criarContexto: criarContextoNovo }
    const { res } = await m.pedir('/api/nada')
    expect(res.corpo).toBe('{"ok":"novo"}')
    expect(atenderNovo).toHaveBeenCalledTimes(1)
    expect(atenderNovo.mock.calls[0][2]).toBe(m.contexto) // o MESMO contexto: os pedidos em memória sobrevivem
    expect(m.atender).toHaveBeenCalledTimes(1)
    expect(m.criarContexto).toHaveBeenCalledTimes(1)
    expect(criarContextoNovo).not.toHaveBeenCalled()
  })

  it('ssrLoadModule rejeita ao carregar o contexto: 500 de código fixo, e a requisição seguinte tenta de novo', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const m = await montar()
    m.ssrLoadModule.mockRejectedValueOnce(new Error('falha de transformação com Ana Exemplo'))
    const primeira = await m.pedir('/api/nada')
    expect(primeira.passouAdiante).toBe(false)
    expect(primeira.res.statusCode).toBe(500)
    expect(primeira.res.cabecalhos['content-type']).toBe('application/json; charset=utf-8')
    expect(primeira.res.corpo).toBe('{"erro":"erro_interno"}')
    expect(m.criarContexto).not.toHaveBeenCalled()
    expect((await m.pedir('/api/nada')).res.statusCode).toBe(200)
    expect(m.criarContexto).toHaveBeenCalledTimes(1)
    expect(log.mock.calls).toEqual([['[pagamento] erro_interno']])
  })

  it('ssrLoadModule rejeita ao carregar entradaNode, com o contexto já criado: 500 e o contexto é mantido', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const m = await montar()
    await m.pedir('/api/nada')
    m.ssrLoadModule.mockRejectedValueOnce(new Error('falha ao recarregar'))
    const { res } = await m.pedir('/api/nada')
    expect(res.statusCode).toBe(500)
    expect(res.corpo).toBe('{"erro":"erro_interno"}')
    expect(log.mock.calls).toEqual([['[pagamento] erro_interno']])
    await m.pedir('/api/nada')
    expect(m.criarContexto).toHaveBeenCalledTimes(1)
    expect(m.atender.mock.calls.map((chamada) => chamada[2])).toEqual([m.contexto, m.contexto])
  })

  it('sem servidor HTTP (middlewareMode): a porta entregue é 0', async () => {
    const m = await montar()
    const plugin = (await carregarPlugin())({ modo: 'development', env: {} })
    let middleware: Middleware | null = null
    plugin.configureServer({ ssrLoadModule: m.ssrLoadModule, middlewares: { use: (x) => void (middleware = x) }, httpServer: null })
    await new Promise<void>((resolve) => {
      const res = resFalsa()
      const end = res.end.bind(res)
      res.end = (corpo) => {
        end(corpo)
        resolve()
      }
      ;(middleware as unknown as Middleware)({ url: '/api/nada' }, res, () => resolve())
    })
    expect(m.atender.mock.calls[0][3]).toBe(0)
  })
})
