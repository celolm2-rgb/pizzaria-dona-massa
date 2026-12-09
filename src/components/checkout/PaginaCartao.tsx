import type { ReactNode } from 'react'
import { Card } from '../ui/Card'

export interface PaginaCartaoProps {
  children: ReactNode
}

/** Casca das telas de cartão único do fluxo de pedido ("Pedido confirmado" e os avisos de pagamento). */
export function PaginaCartao({ children }: PaginaCartaoProps) {
  return (
    <main
      style={{
        maxWidth: '1200px',
        margin: '0 auto',
        padding: 'var(--sp-8)',
        boxSizing: 'border-box',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div style={{ width: '100%', maxWidth: '520px' }}>
        <Card padding="var(--sp-8)">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>{children}</div>
        </Card>
      </div>
    </main>
  )
}
