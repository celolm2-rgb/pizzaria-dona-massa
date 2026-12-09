/** Upload do PNG do logo ao Stripe (`purpose: business_logo`). Sem o pacote `stripe` (guarda F15a): `fetch` direto. */

export interface OpcoesUpload {
  chave: string
  png: Uint8Array
  /** Injetado: os testes passam um falso; a entrada passa globalThis.fetch. */
  fetch: typeof globalThis.fetch
}

export interface ResultadoUpload {
  codigoSaida: 0 | 1
  /** A ÚNICA coisa que a entrada imprime. Nunca contém a chave nem o `message` do Stripe. */
  linha: string
}

const URL_DE_UPLOAD = 'https://files.stripe.com/v1/files'
const CHAVE_ACEITA = /^(sk|rk)_test_[A-Za-z0-9]+$/
const FORMATO_ID = /^file_[A-Za-z0-9]{1,200}$/
const ASSINATURA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const LIMITE_DE_BYTES = 512000

function falha(codigo: string): ResultadoUpload {
  return { codigoSaida: 1, linha: `subir-logo: ${codigo}` }
}

/** Só identificadores simples; qualquer outra coisa vira `-`. Nunca `message`. */
function campoSeguro(valor: unknown): string {
  return typeof valor === 'string' && /^[A-Za-z0-9_]{1,60}$/.test(valor) ? valor : '-'
}

/** Corpo como JSON, ou `null` se não for JSON (HTML de proxy, vazio, texto). O corpo nunca é ecoado. */
async function lerJson(resposta: Response): Promise<Record<string, unknown> | null> {
  try {
    const json: unknown = JSON.parse(await resposta.text())
    return typeof json === 'object' && json !== null ? (json as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export async function subirLogo({ chave, png, fetch }: OpcoesUpload): Promise<ResultadoUpload> {
  if (!CHAVE_ACEITA.test(chave)) return falha('chave_recusada')
  const ehPng = png.byteLength >= ASSINATURA_PNG.length && ASSINATURA_PNG.every((byte, i) => png[i] === byte)
  if (!ehPng || png.byteLength >= LIMITE_DE_BYTES) return falha('arquivo_invalido')
  const corpo = new FormData()
  corpo.append('purpose', 'business_logo')
  corpo.append('file', new Blob([png], { type: 'image/png' }), 'logo-checkout.png')
  let resposta: Response
  try {
    resposta = await fetch(URL_DE_UPLOAD, { method: 'POST', headers: { Authorization: `Bearer ${chave}` }, body: corpo })
  } catch {
    return falha('rede_falhou')
  }
  const json = await lerJson(resposta)
  if (!resposta.ok) {
    const erro = json !== null && typeof json.error === 'object' && json.error !== null ? (json.error as Record<string, unknown>) : {}
    return falha(`stripe_falhou ${resposta.status} ${campoSeguro(erro.type)}/${campoSeguro(erro.code)}`)
  }
  const id = json?.id
  if (typeof id !== 'string' || !FORMATO_ID.test(id)) return falha('resposta_inesperada')
  return { codigoSaida: 0, linha: `STRIPE_LOGO_FILE=${id}` }
}
