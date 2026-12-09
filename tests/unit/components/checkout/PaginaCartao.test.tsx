import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PaginaCartao } from '../../../../src/components/checkout/PaginaCartao'

describe('PaginaCartao (casca das telas de cartão único)', () => {
  it('renderiza os filhos dentro de um único <main>', () => {
    render(
      <PaginaCartao>
        <p>primeiro</p>
        <p>segundo</p>
      </PaginaCartao>,
    )
    expect(screen.getAllByRole('main')).toHaveLength(1)
    const main = screen.getByRole('main')
    expect(main).toContainElement(screen.getByText('primeiro'))
    expect(main).toContainElement(screen.getByText('segundo'))
  })

  it('casca literal do PedidoConfirmado: main 1200px centralizado > div 520px > Card > coluna gap sp-5', () => {
    render(
      <PaginaCartao>
        <p>conteúdo</p>
      </PaginaCartao>,
    )
    const main = screen.getByRole('main')
    expect(main).toHaveStyle({ maxWidth: '1200px', display: 'flex', justifyContent: 'center', boxSizing: 'border-box' })
    expect(main.getAttribute('style')).toContain('margin: 0px auto')
    expect(main.getAttribute('style')).toContain('padding: var(--sp-8)')
    const limite = main.firstElementChild as HTMLElement
    expect(main.children).toHaveLength(1)
    expect(limite).toHaveStyle({ width: '100%', maxWidth: '520px' })
    const card = limite.firstElementChild as HTMLElement
    expect(limite.children).toHaveLength(1)
    expect(card.getAttribute('style')).toContain('padding: var(--sp-8)')
    const coluna = card.firstElementChild as HTMLElement
    expect(card.children).toHaveLength(1)
    expect(coluna).toHaveStyle({ display: 'flex', flexDirection: 'column' })
    expect(coluna.getAttribute('style')).toContain('gap: var(--sp-5)')
    expect(coluna).toContainElement(screen.getByText('conteúdo'))
    expect(screen.getByText('conteúdo').parentElement).toBe(coluna)
  })
})
