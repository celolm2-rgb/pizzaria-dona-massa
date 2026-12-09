// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { subirLogo } from '../../scripts/marca/subirLogo'

// Chave FICTÍCIA com menos de 10 caracteres depois do prefixo (guarda de segredo em tests/server/guardas.test.ts).
const CHAVE = 'rk_test_ficticia'
const ASSINATURA = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const PNG = new Uint8Array([...ASSINATURA, 0, 0, 0, 0])
const ERRO_DO_STRIPE = {
  error: { type: 'invalid_request_error', code: 'parameter_invalid', message: 'contem rk_test_ficticia' },
}

function pngDeTamanho(bytes: number): Uint8Array {
  const png = new Uint8Array(bytes)
  png.set(ASSINATURA)
  return png
}

function fetchQueResponde(corpo: string, status = 200) {
  return vi.fn<typeof globalThis.fetch>(async () => new Response(corpo, { status }))
}

/** Roda e, em TODOS os casos, confere que a linha não carrega nenhuma chave fictícia nem o `message` do Stripe. */
async function rodar(opcoes: { chave?: string; png?: Uint8Array; fetch: typeof globalThis.fetch }) {
  const resultado = await subirLogo({ chave: opcoes.chave ?? CHAVE, png: opcoes.png ?? PNG, fetch: opcoes.fetch })
  expect(resultado.linha).not.toContain('ficticia')
  expect(resultado.linha).not.toContain('contem')
  return resultado
}

describe('subirLogo (Contrato B da spec 2026-12-02)', () => {
  it.each([[''], ['rk_live_ficticia'], ['sk_live_ficticia'], ['pk_test_ficticia'], ['xsk_test_ficticia']])(
    'chave %j -> chave_recusada, sem rede',
    async (chave) => {
      const fetch = fetchQueResponde(JSON.stringify({ id: 'file_Ficticio123' }))
      expect(await rodar({ chave, fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: chave_recusada' })
      expect(fetch).not.toHaveBeenCalled()
    },
  )

  it.each<[string, Uint8Array]>([
    ['sem a assinatura PNG', new Uint8Array([1, 2, 3])],
    ['de 8 bytes zerados', new Uint8Array(8)],
    ['com 512.000 bytes', pngDeTamanho(512000)],
  ])('arquivo %s -> arquivo_invalido, sem rede', async (_nome, png) => {
    const fetch = fetchQueResponde(JSON.stringify({ id: 'file_Ficticio123' }))
    expect(await rodar({ png, fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: arquivo_invalido' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('arquivo com 511.999 bytes passa (o limite é < 512.000)', async () => {
    const fetch = fetchQueResponde(JSON.stringify({ id: 'file_Ficticio123' }))
    expect(await rodar({ png: pngDeTamanho(511999), fetch })).toEqual({ codigoSaida: 0, linha: 'STRIPE_LOGO_FILE=file_Ficticio123' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('fetch lança -> rede_falhou', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => {
      throw new Error(`falhou com ${CHAVE}`)
    })
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: rede_falhou' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('não-2xx com JSON -> stripe_falhou <status> <type>/<code>, nunca o message', async () => {
    const fetch = fetchQueResponde(JSON.stringify(ERRO_DO_STRIPE), 400)
    expect(await rodar({ fetch })).toEqual({
      codigoSaida: 1,
      linha: 'subir-logo: stripe_falhou 400 invalid_request_error/parameter_invalid',
    })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('não-2xx com type/code fora do formato -> "-" no lugar de cada um', async () => {
    const fetch = fetchQueResponde(JSON.stringify({ error: { type: 'tipo com espaço', code: 42, message: 'contem rk_test_ficticia' } }), 401)
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: stripe_falhou 401 -/-' })
  })

  it('não-2xx com corpo NÃO-JSON (HTML de proxy) -> stripe_falhou 502 -/-, sem ecoar o corpo', async () => {
    const fetch = fetchQueResponde('<html>erro</html>', 502)
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: stripe_falhou 502 -/-' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('2xx com corpo NÃO-JSON -> resposta_inesperada', async () => {
    const fetch = fetchQueResponde('ok')
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: resposta_inesperada' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('2xx com JSON sem id -> resposta_inesperada', async () => {
    const fetch = fetchQueResponde('{}')
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: resposta_inesperada' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('2xx com id fora do formato -> resposta_inesperada', async () => {
    const fetch = fetchQueResponde(JSON.stringify({ id: 'file_ab-c' }))
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: resposta_inesperada' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('2xx com id válido -> STRIPE_LOGO_FILE=<id>; a requisição é a da spec', async () => {
    const fetch = fetchQueResponde(JSON.stringify({ id: 'file_Ficticio123', purpose: 'business_logo' }))
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 0, linha: 'STRIPE_LOGO_FILE=file_Ficticio123' })
    expect(fetch).toHaveBeenCalledTimes(1)
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('https://files.stripe.com/v1/files')
    expect(init?.method).toBe('POST')
    expect(init?.headers).toEqual({ Authorization: 'Bearer rk_test_ficticia' })
    const corpo = init?.body as FormData
    expect([...corpo.keys()]).toEqual(['purpose', 'file'])
    expect(corpo.get('purpose')).toBe('business_logo')
    const arquivo = corpo.get('file') as File
    expect(arquivo.type).toBe('image/png')
    expect(arquivo.name).toBe('logo-checkout.png')
    expect(new Uint8Array(await arquivo.arrayBuffer())).toEqual(PNG)
  })
})
