// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CORES_DA_MARCA, MARCA_DO_CHECKOUT } from '../../server/gatewayStripe'

const RAIZ = path.resolve(import.meta.dirname, '../..')
const TOKENS_CSS = readFileSync(path.join(RAIZ, 'src/styles/tokens.css'), 'utf8')

/**
 * Declarações `--nome:valor` de um CSS. Lê declaração por declaração (o tokens.css tem várias por linha,
 * separadas por `;`, sem espaço depois do `:`), sem os comentários. Token declarado duas vezes = erro.
 */
function declaracoes(css: string): Map<string, string> {
  const semComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const mapa = new Map<string, string>()
  for (const trecho of semComentarios.split(/[;{}]/)) {
    const achado = /^\s*(--[A-Za-z0-9-]+)\s*:\s*([\s\S]*?)\s*$/.exec(trecho)
    if (!achado) continue
    if (mapa.has(achado[1])) throw new Error(`token declarado duas vezes: ${achado[1]}`)
    mapa.set(achado[1], achado[2])
  }
  return mapa
}

/**
 * Segue `var(--y)` até um `#RRGGBB` e devolve o hex em maiúsculas. Qualquer outra forma de valor (composto,
 * `rgba`, número), token inexistente ou ciclo = erro. Nunca devolve resultado parcial.
 */
function resolverHex(css: string, token: string): string {
  const mapa = declaracoes(css)
  const vistos = new Set<string>()
  let atual = token
  for (;;) {
    if (vistos.has(atual)) throw new Error(`ciclo de var() em ${atual}`)
    vistos.add(atual)
    const valor = mapa.get(atual)
    if (valor === undefined) throw new Error(`token inexistente: ${atual}`)
    if (/^#[0-9A-Fa-f]{6}$/.test(valor)) return valor.toUpperCase()
    const referencia = /^var\(\s*(--[A-Za-z0-9-]+)\s*\)$/.exec(valor)
    if (!referencia) throw new Error(`valor não resolvível em ${atual}: ${valor}`)
    atual = referencia[1]
  }
}

describe('resolvedor de tokens (sobre o tokens.css real)', () => {
  it('lê declarações no meio da linha, sem espaço depois do ":"', () => {
    const mapa = declaracoes(TOKENS_CSS)
    expect(mapa.get('--molho-600')).toBe('#A62B1F')
    expect(mapa.get('--surface-card')).toBe('var(--branco)')
    expect(mapa.get('--lh-title')).toBe('1.2')
  })

  it('segue var() até o hex', () => {
    expect(resolverHex(TOKENS_CSS, '--action-primary')).toBe('#A62B1F')
    expect(resolverHex(TOKENS_CSS, '--surface-page')).toBe('#F6EDDC')
  })

  it('aceita espaço opcional depois do ":" e compara em maiúsculas', () => {
    expect(resolverHex(':root{--a: var(--b);--b: #a62b1f}', '--a')).toBe('#A62B1F')
  })

  it('falha com token inexistente (não passa por não achar nada)', () => {
    expect(() => resolverHex(TOKENS_CSS, '--token-que-nao-existe')).toThrow('token inexistente: --token-que-nao-existe')
  })

  it('falha com valor composto, como o --focus-ring', () => {
    expect(() => resolverHex(TOKENS_CSS, '--focus-ring')).toThrow('valor não resolvível em --focus-ring')
  })

  it('falha com ciclo de var()', () => {
    expect(() => resolverHex(':root{--a:var(--b);--b:var(--a)}', '--a')).toThrow('ciclo de var()')
  })
})

describe('cores da marca na página do Stripe = tokens do site', () => {
  it('o mapeamento é EXATAMENTE --action-primary e --surface-page', () => {
    expect(Object.keys(CORES_DA_MARCA).sort()).toEqual(['--action-primary', '--surface-page'])
  })

  it.each(Object.entries(CORES_DA_MARCA))('%s em tokens.css resolve para o hex da constante (%s)', (token, hex) => {
    expect(resolverHex(TOKENS_CSS, token)).toBe(hex.toUpperCase())
  })

  it('MARCA_DO_CHECKOUT usa as cores da constante', () => {
    expect(MARCA_DO_CHECKOUT.button_color).toBe(CORES_DA_MARCA['--action-primary'])
    expect(MARCA_DO_CHECKOUT.background_color).toBe(CORES_DA_MARCA['--surface-page'])
  })
})
