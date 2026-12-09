// Sobe design/marca/logo-checkout.png ao sandbox do Stripe e imprime SO a linha `STRIPE_LOGO_FILE=file_...`.
// Uso (pelo usuario): node --env-file=.env scripts/marca/subir-logo-checkout.ts
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { subirLogo } from './subirLogo.ts'

const RAIZ = path.resolve(import.meta.dirname, '../..')
const png = readFileSync(path.join(RAIZ, 'design/marca/logo-checkout.png'))
const { codigoSaida, linha } = await subirLogo({ chave: process.env.STRIPE_SECRET_KEY ?? '', png, fetch: globalThis.fetch })
if (codigoSaida === 0) console.log(linha)
else console.error(linha)
process.exitCode = codigoSaida
