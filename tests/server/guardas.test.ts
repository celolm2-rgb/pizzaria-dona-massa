// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// ATENÇÃO: este arquivo NASCE VERDE. Cada guarda só vale com a prova por mutação do plano (plantar o defeito,
// ver o vermelho, reverter), registrada no relatório do dev.

const RAIZ = path.resolve(import.meta.dirname, '../..')

/** Versionados + novos ainda não versionados, sem os ignorados (o `.env` fica de fora pelo `.gitignore`). */
function listarArquivos(): string[] {
  const saida = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: RAIZ,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  return saida.split('\0').filter((arquivo) => arquivo !== '')
}

/** `null` para arquivo listado pelo git que já não existe no disco (apagado e ainda não versionado). */
function ler(arquivo: string): string | null {
  try {
    return readFileSync(path.join(RAIZ, arquivo), 'latin1')
  } catch {
    return null
  }
}

const ARQUIVOS = listarArquivos()
const EH_CODIGO = /\.(ts|tsx|js|jsx|mjs|cjs)$/
// Chave de API (secreta ou restrita, de teste ou de produção) ou segredo de webhook, com 10+ caracteres depois do
// prefixo. As chaves FICTÍCIAS do projeto têm menos de 10 de propósito.
const PADRAO_DE_SEGREDO = /(sk|rk)_(test|live)_[A-Za-z0-9]{10,}|whsec_[A-Za-z0-9]{10,}/
const IMPORTA_STRIPE = /(from\s+|import\s*\(\s*|require\s*\(\s*|^\s*import\s+)['"]stripe['"]/m
const IMPORTA_SERVIDOR = /(from\s+|import\s*\(\s*|require\s*\(\s*)['"][^'"]*\bserver\//

function arquivosQueCasam(arquivos: string[], padrao: RegExp): string[] {
  return arquivos.filter((arquivo) => {
    const conteudo = ler(arquivo)
    return conteudo !== null && padrao.test(conteudo)
  })
}

describe('guardas de segredo e de fronteira', () => {
  it('a lista de arquivos do git não vem vazia e inclui o código do projeto', () => {
    expect(ARQUIVOS.length).toBeGreaterThan(50)
    expect(ARQUIVOS).toContain('src/App.tsx')
    expect(ARQUIVOS).toContain('server/gatewayStripe.ts')
    expect(ARQUIVOS).toContain('.env.example')
    expect(ARQUIVOS).not.toContain('.env')
    expect(ARQUIVOS.some((arquivo) => arquivo.startsWith('node_modules/'))).toBe(false)
  })

  it('nenhum arquivo do repositório tem chave do Stripe nem segredo de webhook', () => {
    expect(arquivosQueCasam(ARQUIVOS, PADRAO_DE_SEGREDO)).toEqual([])
  })

  it('src/** não conhece segredo, process.env, o pacote stripe nem o servidor', () => {
    const fonte = ARQUIVOS.filter((arquivo) => arquivo.startsWith('src/'))
    expect(fonte.length).toBeGreaterThan(20)
    expect(arquivosQueCasam(fonte, /STRIPE_/)).toEqual([])
    expect(arquivosQueCasam(fonte, /process\.env/)).toEqual([])
    expect(arquivosQueCasam(fonte, IMPORTA_STRIPE)).toEqual([])
    expect(arquivosQueCasam(fonte, IMPORTA_SERVIDOR)).toEqual([])
  })

  it('server/gatewayStripe.ts é o ÚNICO arquivo de código fora de tests/ que importa o pacote stripe', () => {
    const codigo = ARQUIVOS.filter((arquivo) => EH_CODIGO.test(arquivo) && !arquivo.startsWith('tests/'))
    expect(arquivosQueCasam(codigo, IMPORTA_STRIPE)).toEqual(['server/gatewayStripe.ts'])
  })

  it('.env.example só tem NOMES: toda linha que não é comentário termina em "="', () => {
    const linhas = (ler('.env.example') ?? '')
      .split(/\r?\n/)
      .map((linha) => linha.trim())
      .filter((linha) => linha !== '' && !linha.startsWith('#'))
    expect(linhas).toEqual(['STRIPE_SECRET_KEY=', 'STRIPE_WEBHOOK_SECRET=', 'STRIPE_LOGO_FILE='])
  })

  it('.gitignore ignora .env e .env.*, e libera .env.example', () => {
    const linhas = (ler('.gitignore') ?? '').split(/\r?\n/).map((linha) => linha.trim())
    for (const linha of ['.env', '.env.*', '!.env.example']) expect(linhas).toContain(linha)
  })
})
