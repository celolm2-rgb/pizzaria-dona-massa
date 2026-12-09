import type { Plugin } from 'vite'

export interface OpcoesDoPlugin {
  /** Modo do Vite. Em `e2e` o gateway é o dublê de `tests/e2e/apoio/gatewayDuble.ts`. */
  modo: string
  /** Variáveis `STRIPE_*` lidas pelo `vite.config.ts` (vazio em modo `e2e`). */
  env: Record<string, string>
}

/**
 * Plugin SEM lógica: entrega `/api/**` a `server/entradaNode.ts`. Tudo o mais entra por `ssrLoadModule`
 * (string), para este arquivo não ter import estático de `server/**`, `src/**` nem `tests/**`.
 */
export function pluginPagamento({ modo, env }: OpcoesDoPlugin): Plugin {
  // Criado uma vez e guardado aqui: o estado dos pedidos sobrevive ao recarregamento dos módulos do servidor.
  let contextoPendente: Promise<unknown> | null = null

  return {
    name: 'dona-massa:pagamento',
    configureServer(server) {
      const carregarContexto = async (): Promise<unknown> => {
        const app = await server.ssrLoadModule('/server/app.ts')
        const stripe = await server.ssrLoadModule('/server/gatewayStripe.ts')
        const duble = modo === 'e2e' ? await server.ssrLoadModule('/tests/e2e/apoio/gatewayDuble.ts') : null
        return app.criarContexto({
          modo,
          env,
          criarGatewayStripe: stripe.criarGatewayStripe,
          gatewayDuble: duble?.criarGatewayDuble(),
        })
      }

      server.middlewares.use((req, res, next) => {
        const caminho = (req.url ?? '').split('?')[0]
        if (caminho !== '/api' && !caminho.startsWith('/api/')) {
          next()
          return
        }
        // Daqui em diante NUNCA chama next(): /api/** não cai no fallback de SPA do Vite.
        void (async () => {
          try {
            // Só a falha na CRIAÇÃO do contexto o descarta (a próxima requisição tenta de novo). Uma falha
            // ao atender não pode zerar o estado dos pedidos.
            contextoPendente ??= carregarContexto().catch((erro: unknown) => {
              contextoPendente = null
              throw erro
            })
            const contexto = await contextoPendente
            const entrada = await server.ssrLoadModule('/server/entradaNode.ts')
            const endereco = server.httpServer?.address()
            const porta = endereco !== null && typeof endereco === 'object' ? endereco.port : 0
            await entrada.atender(req, res, contexto, porta)
          } catch {
            console.error('[pagamento] erro_interno')
            if (!res.headersSent) {
              res.statusCode = 500
              res.setHeader('content-type', 'application/json; charset=utf-8')
              res.end('{"erro":"erro_interno"}')
            }
          }
        })()
      })
    },
  }
}
