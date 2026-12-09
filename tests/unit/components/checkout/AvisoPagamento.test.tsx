import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AvisoPagamento } from '../../../../src/components/checkout/AvisoPagamento'

describe('AvisoPagamento', () => {
  it('título em <h1> e texto em <p>, só com tokens', () => {
    render(<AvisoPagamento titulo="Estamos confirmando seu pagamento" texto="Costuma levar só alguns segundos." onInicio={vi.fn()} />)
    const titulo = screen.getByRole('heading', { level: 1, name: 'Estamos confirmando seu pagamento' })
    expect(titulo).toHaveStyle({
      fontFamily: 'var(--font-display)',
      fontWeight: 'var(--fw-regular)',
      fontSize: 'var(--fs-title)',
      lineHeight: 'var(--lh-title)',
      color: 'var(--text-title)',
    })
    const texto = screen.getByText('Costuma levar só alguns segundos.')
    expect(texto.tagName).toBe('P')
    expect(texto).toHaveStyle({ fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-body)', color: 'var(--text-body)' })
    expect(texto.getAttribute('style')).toContain('margin: 0px')
  })

  it('usa a casca PaginaCartao: um único <main>, conteúdo limitado a 520px', () => {
    render(<AvisoPagamento titulo="t" texto="x" onInicio={vi.fn()} />)
    const main = screen.getByRole('main')
    expect(main).toHaveStyle({ maxWidth: '1200px' })
    expect(main.firstElementChild).toHaveStyle({ maxWidth: '520px' })
    expect(main).toContainElement(screen.getByRole('heading', { level: 1, name: 't' }))
  })

  it('botão "Voltar para o início" (primary, largura total) chama onInicio', async () => {
    const onInicio = vi.fn()
    render(<AvisoPagamento titulo="t" texto="x" onInicio={onInicio} />)
    const botao = screen.getByRole('button', { name: 'Voltar para o início' })
    expect(botao).toHaveStyle({ width: '100%', background: 'var(--action-primary)' })
    await userEvent.click(botao)
    expect(onInicio).toHaveBeenCalledTimes(1)
  })
})
