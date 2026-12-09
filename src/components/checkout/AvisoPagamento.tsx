import { Button } from '../ui/Button'
import { PaginaCartao } from './PaginaCartao'

export interface AvisoPagamentoProps {
  titulo: string
  texto: string
  onInicio: () => void
}

/** Estados do retorno do pagamento sem mockup (PG-3 e PG-6): título, texto e "Voltar para o início". */
export function AvisoPagamento({ titulo, texto, onInicio }: AvisoPagamentoProps) {
  return (
    <PaginaCartao>
      <h1
        style={{
          margin: 0,
          fontFamily: 'var(--font-display)',
          fontWeight: 'var(--fw-regular)',
          fontSize: 'var(--fs-title)',
          lineHeight: 'var(--lh-title)',
          color: 'var(--text-title)',
        }}
      >
        {titulo}
      </h1>
      <p style={{ margin: 0, fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-body)', color: 'var(--text-body)' }}>
        {texto}
      </p>
      <Button variant="primary" size="md" fullWidth onClick={onInicio}>
        Voltar para o início
      </Button>
    </PaginaCartao>
  )
}
