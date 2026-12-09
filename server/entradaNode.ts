import type { IncomingMessage, ServerResponse } from 'node:http'
import { limiteDeCorpo, respostaDeErro, tratar, type Contexto } from './app'

/** Só estes cabeçalhos chegam às rotas. `Host`, cookies e o resto ficam de fora. */
const CABECALHOS_REPASSADOS = ['content-type', 'origin', 'stripe-signature']

/** Lê o corpo como BYTES CRUS (o webhook é verificado sobre eles). `null` = passou do limite. */
function lerCorpo(req: IncomingMessage, limite: number): Promise<Uint8Array | null> {
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = []
    let lidos = 0
    let estourou = false
    req.on('data', (parte: Buffer) => {
      if (estourou) return // o resto é descartado, sem acumular
      lidos += parte.length
      if (lidos > limite) {
        estourou = true
        partes.length = 0
        resolve(null)
        return
      }
      partes.push(parte)
    })
    req.on('end', () => {
      if (!estourou) resolve(new Uint8Array(Buffer.concat(partes)))
    })
    req.on('error', reject)
  })
}

async function escrever(res: ServerResponse, resposta: Response): Promise<void> {
  res.statusCode = resposta.status
  resposta.headers.forEach((valor, nome) => res.setHeader(nome, valor))
  res.end(Buffer.from(await resposta.arrayBuffer()))
}

const METODOS_RECUSADOS_PELO_REQUEST = new Set(['CONNECT', 'TRACE', 'TRACK'])

/**
 * Ponte entre o servidor HTTP do Node e `tratar`. A `porta` é a porta RESOLVIDA em que o servidor escuta.
 * `tratarFn` existe para os testes; em produção é sempre `tratar`.
 */
export async function atender(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: Contexto,
  porta: number,
  tratarFn: typeof tratar = tratar,
): Promise<void> {
  let resposta: Response
  try {
    const metodo = req.method ?? 'GET'
    // O Request do Node recusa estes métodos (lançaria): a spec manda 404 para método não listado, sem log.
    if (METODOS_RECUSADOS_PELO_REQUEST.has(metodo.toUpperCase())) {
      await escrever(res, respostaDeErro(404, 'rota_nao_encontrada'))
      return
    }
    // A base é fixa: o cabeçalho Host da requisição nunca entra na URL.
    const url = new URL(req.url ?? '/', `http://localhost:${porta}`)
    const limite = limiteDeCorpo(metodo, url.pathname)
    const corpo = limite > 0 ? await lerCorpo(req, limite) : undefined
    if (corpo === null) {
      resposta = respostaDeErro(413, 'corpo_grande_demais')
    } else {
      const headers = new Headers()
      for (const nome of CABECALHOS_REPASSADOS) {
        const valor = req.headers[nome]
        if (typeof valor === 'string') headers.set(nome, valor)
      }
      resposta = await tratarFn(new Request(url, { method: metodo, headers, body: corpo }), ctx, porta)
    }
  } catch {
    console.error('[pagamento] erro_interno') // sem message, stack nem o objeto de erro
    resposta = respostaDeErro(500, 'erro_interno')
  }
  await escrever(res, resposta)
}
