// Gera design/marca/logo-checkout.png: "Pizzaria Dona Massa" em Young Serif, cor --text-title, fundo transparente.
// Spec docs/superpowers/specs/2026-12-02-logo-checkout-stripe-design.md, Contrato A. Precisa de internet (Google Fonts).
// Uso: node scripts/marca/gerar-logo-checkout.mjs
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { chromium } from 'playwright'

const RAIZ = path.resolve(import.meta.dirname, '../..')
const TOKENS = path.join(RAIZ, 'src/styles/tokens.css')
const SAIDA = path.join(RAIZ, 'design/marca/logo-checkout.png')
/** Unico valor cru (spec, inventario linha 4): leva a caixa de 64 px CSS a ~192 px, acima do minimo de 128 px do Stripe. */
const ESCALA = 3

// Obrigatorio: o body de tokens.css pinta --surface-page; sem isto o recorte sai creme e o PNG sai RGB, sem alfa.
const ESTILO_DA_PAGINA = 'html, body { margin: 0; background: transparent; }'
// So tokens.
const ESTILO_DA_MARCA = `#marca { display: inline-block; white-space: nowrap; font-family: var(--font-display);
  font-weight: var(--fw-regular); color: var(--text-title); font-size: var(--fs-display);
  line-height: var(--lh-title); padding: var(--sp-2) var(--sp-4); }`

async function main() {
  const tokens = await readFile(TOKENS, 'utf8')
  const html = `<!doctype html><html><head><meta charset="utf-8">
<style>${tokens}</style>
<style>${ESTILO_DA_PAGINA}</style>
<style>${ESTILO_DA_MARCA}</style>
</head><body><span id="marca">Pizzaria Dona Massa</span></body></html>`
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ deviceScaleFactor: ESCALA })
    await page.setContent(html, { waitUntil: 'networkidle' })
    const conferido = await page.evaluate(async () => {
      const marca = document.getElementById('marca')
      await document.fonts.load(`400 ${getComputedStyle(marca).fontSize} "Young Serif"`)
      // Nao usar document.fonts.check(): devolve true quando nenhuma face casa (cai na fonte do sistema).
      const fonte = [...document.fonts].some((face) => face.family.replace(/["']/g, '') === 'Young Serif' && face.status === 'loaded')
      const token = getComputedStyle(document.documentElement).getPropertyValue('--text-title').trim()
      const cor = token !== '' && getComputedStyle(marca).color !== getComputedStyle(document.body).color
      return { fonte, cor }
    })
    if (!conferido.fonte) throw new Error('fonte_nao_carregou')
    if (!conferido.cor) throw new Error('cor_nao_resolveu')
    await mkdir(path.dirname(SAIDA), { recursive: true })
    await page.locator('#marca').screenshot({ path: SAIDA, omitBackground: true })
  } finally {
    await browser.close()
  }
  const png = await readFile(SAIDA)
  console.log(`${path.relative(RAIZ, SAIDA)} ${png.readUInt32BE(16)}x${png.readUInt32BE(20)} ${png.length} bytes`)
}

main().catch((erro) => {
  console.error(`gerar-logo: ${erro instanceof Error ? erro.message.split('\n')[0] : 'erro'}`)
  process.exitCode = 1
})
