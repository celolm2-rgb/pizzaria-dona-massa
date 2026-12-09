import { createHmac } from 'node:crypto'

/** Segredo de webhook FICTÍCIO, só para testes e para o modo `e2e`. Não usa o prefixo do segredo real, de propósito. */
export const SEGREDO_WEBHOOK_FICTICIO = 'segredo-ficticio-de-teste'

export interface OpcoesDeAssinatura {
  /** Carimbo em segundos (padrão: agora). */
  carimbo?: number
  /** Esquema da assinatura (padrão: `v1`). */
  esquema?: string
}

/**
 * Gera o cabeçalho `Stripe-Signature` pelo algoritmo documentado (https://docs.stripe.com/webhooks.md,
 * "Verificar manualmente"): `t=<carimbo>,v1=HMAC-SHA256(segredo, "<carimbo>.<corpo>")` em hexadecimal.
 */
export function assinarWebhook(corpo: string | Buffer, segredo: string, opcoes: OpcoesDeAssinatura = {}): string {
  const carimbo = opcoes.carimbo ?? Math.floor(Date.now() / 1000)
  const assinatura = createHmac('sha256', segredo).update(`${carimbo}.`).update(corpo).digest('hex')
  return `t=${carimbo},${opcoes.esquema ?? 'v1'}=${assinatura}`
}
