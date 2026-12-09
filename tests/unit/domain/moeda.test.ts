import { describe, expect, it } from 'vitest'
import { formatarPreco, paraCentavos } from '../../../src/domain/moeda'

describe('formatarPreco', () => {
  it('formata um valor inteiro com vírgula decimal', () => {
    expect(formatarPreco(35)).toBe('R$ 35,00')
  })

  it('formata zero', () => {
    expect(formatarPreco(0)).toBe('R$ 0,00')
  })

  it('formata valores de dois dígitos e mais', () => {
    expect(formatarPreco(102)).toBe('R$ 102,00')
  })
})

describe('paraCentavos', () => {
  it.each([
    [45, 4500],
    [12, 1200],
    [0, 0],
    [105, 10500],
  ])('%d reais -> %d centavos', (reais, centavos) => {
    expect(paraCentavos(reais)).toBe(centavos)
  })

  it('arredonda o ruído de ponto flutuante: 0.1 + 0.2 -> 30', () => {
    expect(paraCentavos(0.1 + 0.2)).toBe(30)
  })
})
