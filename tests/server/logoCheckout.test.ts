// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(import.meta.dirname, '../..')
const ARQUIVO = path.join(RAIZ, 'design/marca/logo-checkout.png')

/** Lido dentro de cada teste: sem o arquivo, cada teste falha com ENOENT (em vez de o arquivo não ser coletado). */
const lerPng = () => readFileSync(ARQUIVO)

/** Concatena os dados dos chunks IDAT (o PNG começa com 8 bytes de assinatura; cada chunk = 4 tamanho + 4 tipo + dados + 4 CRC). */
function dadosIdat(png: Buffer): Buffer {
  const partes: Buffer[] = []
  let pos = 8
  while (pos + 8 <= png.length) {
    const tamanho = png.readUInt32BE(pos)
    const tipo = png.toString('latin1', pos + 4, pos + 8)
    if (tipo === 'IDAT') partes.push(png.subarray(pos + 8, pos + 8 + tamanho))
    if (tipo === 'IEND') break
    pos += 12 + tamanho
  }
  return Buffer.concat(partes)
}

describe('design/marca/logo-checkout.png (requisitos do Stripe e da spec 2026-12-02)', () => {
  it('começa com a assinatura PNG e o primeiro chunk é IHDR', () => {
    const png = lerPng()
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    expect(png.toString('latin1', 12, 16)).toBe('IHDR')
  })

  it('largura e altura de pelo menos 128 px', () => {
    const png = lerPng()
    expect(png.readUInt32BE(16)).toBeGreaterThanOrEqual(128)
    expect(png.readUInt32BE(20)).toBeGreaterThanOrEqual(128)
  })

  it('profundidade 8 e tipo de cor 6 (RGBA)', () => {
    const png = lerPng()
    expect(png[24]).toBe(8)
    expect(png[25]).toBe(6)
  })

  it('menor que 512.000 bytes', () => {
    expect(lerPng().length).toBeLessThan(512000)
  })

  it('pixel (0,0) transparente (alfa 0)', () => {
    const png = lerPng()
    // Pré-condição: só com RGBA de 8 bits o byte de índice 4 é o alfa do 1º pixel (1 de filtro + R, G, B).
    expect(png[24]).toBe(8)
    expect(png[25]).toBe(6)
    // No 1º pixel da 1ª linha nenhum filtro PNG tem vizinho: o byte filtrado é o próprio valor.
    expect(inflateSync(dadosIdat(png))[4]).toBe(0)
  })
})
