# Marca da Dona Massa na página de pagamento do Stripe (feature 3.1) — Plano de implementação

> **Para agentes executores:** o método é `superpowers:executing-plans` / `superpowers:subagent-driven-development`,
> uma task por vez. Os passos usam checkbox (`- [ ]`). Sem branch/commit por papel (D1/D10): no lugar de
> "commit", **registre os arquivos tocados no relatório**.

**Objetivo:** a Checkout Session passa a ser criada com `branding_settings` (nome, cor do botão, cor de fundo,
cantos e fonte da Dona Massa), com os hex presos aos tokens de `src/styles/tokens.css` por um teste.

**Arquitetura:** duas constantes exportadas em `server/gatewayStripe.ts` (`CORES_DA_MARCA` e `MARCA_DO_CHECKOUT`)
e uma chave nova no objeto `params` de `criarSessao`. O servidor não lê CSS: um teste novo
(`tests/server/marcaCheckout.test.ts`) lê `tokens.css`, resolve cada token até o hex e falha se a constante
divergir. Nenhuma tela do app muda; `src/domain` não muda.

**Stack:** TypeScript 6, SDK `stripe` 23.2.0 (API `2026-11-18.endive`), Vitest 4 (ambiente `node`).

**Spec:** `docs/superpowers/specs/2026-11-30-marca-checkout-stripe-design.md` (leia por inteiro; este plano
argumenta a partir dela).

> Nota de método: `superpowers:writing-plans` não foi invocável pela ferramenta `Skill` nesta sessão de
> subagente ("Unknown skill"). O planejador leu o `SKILL.md` direto do plugin (`superpowers` 6.3.0) e seguiu o
> formato e o self-review dele.

## Como este plano foi conferido (2026-11-30, pelo planejador)

- Linha `revisor-spec` = `aprova` na tabela da spec; a linha seguinte do `especificador` registra as correções 1-4.
- `server/gatewayStripe.ts:117-126`: `params` sem `branding_settings` (F1 confere).
- `tests/server/gatewayStripe.test.ts:129-170`: caso "criarSessao envia EXATAMENTE os parâmetros da spec e devolve
  id + url" com `toEqual` do objeto inteiro (F11 confere); a guarda de dado pessoal está em `:168-169`.
- `src/styles/tokens.css`: L11 `--molho-600:#A62B1F` no meio de uma linha com 5 declarações; L12
  `--massa-100:#F6EDDC`; L18 `--surface-page:var(--massa-100);--surface-card:var(--branco);...`; L20
  `--action-primary:var(--molho-600);...`; L25 `--focus-ring:0 0 0 3px var(--molho-100),0 0 0 5px var(--molho-500);`;
  L33-34 com comentário `/* @kind ... */` ENTRE declarações da mesma linha; L6 `@import url('...0,400;0,500;...')`
  com `;` dentro da URL. O resolvedor do caso 2 tem de aguentar tudo isso. **Conferido:** o código de
  `declaracoes`/`resolverHex` do Passo 1.2, rodado por `node` fora do projeto contra o `tokens.css` real, leu 72
  declarações sem duplicata, deu `--molho-600`=`#A62B1F`, `--surface-card`=`var(--branco)`, `--lh-title`=`1.2`,
  resolveu `--action-primary`→`#A62B1F` e `--surface-page`→`#F6EDDC`, e lançou nos 3 casos de erro (inexistente,
  `--focus-ring`, ciclo) com as mensagens que os asserts esperam.
- `tsconfig.server.json` inclui `server` e `tests/server` → o arquivo de teste novo entra no `npx tsc -b`.
- `tests/server/guardas.test.ts:69-72`: só `server/gatewayStripe.ts` pode importar `stripe` fora de `tests/`.
  O teste novo importa de `../../server/gatewayStripe` (não de `'stripe'`), então a guarda não muda.
- Base medida agora: `npx vitest run tests/server/gatewayStripe.test.ts tests/server/guardas.test.ts tests/server/gatewayStripe.padrao.test.ts`
  → **3 arquivos, 36 testes, todos verdes**; `npx vitest run tests/server` → **7 arquivos, 160 testes**.
- Árvore já suja de outra feature, sem commit (nota 5 do revisor-spec). **`server/` e `tests/server/` inteiros são
  untracked** (`?? server/`, `?? tests/server/` no `git status --short`): por isso `git diff --stat` NÃO enxerga
  as mudanças do dev nesses arquivos. O estado de antes/depois usa `git status --short --untracked-files=all`
  (**60 linhas** medidas agora) + `git hash-object` de cada arquivo de `server/` e `tests/server/` (Passos 0.1 e
  2.6). Hashes medidos agora (referência; o dev mede de novo no 0.1 e vale o dele):
  `server/gatewayStripe.ts` = `0388e5bd2728ae1c80556c94ffb91e394a63140f`,
  `tests/server/gatewayStripe.test.ts` = `643b7bbf043e59398d14a6386e0df2554e3fe620`.
- **O dev server já rodando NÃO pega a mudança sozinho:** `server/pluginPagamento.ts:15-16,44` cria o contexto da
  API uma vez e o guarda em `contextoPendente`, e o gateway nasce dentro dele (`server/app.ts:64`,
  `opcoes.criarGatewayStripe(...)`). O `criarSessao` com `branding_settings` só vale depois de reiniciar o
  `npm run dev` (Task 3, Passo 3.2).

## Restrições globais (valem para TODA task)

- **Arquivos que o dev pode tocar, e só estes:** `server/gatewayStripe.ts`, `tests/server/gatewayStripe.test.ts`,
  `tests/server/marcaCheckout.test.ts` (novo). Qualquer outro = PARE e reporte. **Única exceção:** o dev
  acrescenta SÓ a própria linha ao fim da tabela `## Assinaturas do pipeline` da spec
  `docs/superpowers/specs/2026-11-30-marca-checkout-stripe-design.md` (Passo 2.7), sem alterar nenhuma outra linha
  nem outra seção da spec.
- **Nenhum caminho compartilhado é tocado** (constituição, "Caminhos compartilhados"). `src/styles/tokens.css` é
  **SÓ LEITURA** (o teste lê; ninguém edita, nem para mutação). `package.json` **intocado** (sem dependência nem
  script novo). `.env.example`, `.claude/**`, `docs/**` (fora este plano) intocados.
- Valores exatos (copiados da spec, "Contrato"): `display_name: 'Pizzaria Dona Massa'`, `button_color: '#A62B1F'`,
  `background_color: '#F6EDDC'`, `border_style: 'rounded'`, `font_family: 'lato'`. **Sem** `logo` e **sem** `icon`.
- O resto de `params` **não muda** (mesmas chaves e valores de hoje).
- **Nenhum dado pessoal** (nome, telefone, CPF do cliente) em `params`, em `branding_settings` ou em log. Nenhum
  `console.*` novo. O log de falha continua só `type/code` (`gatewayStripe.ts:86-95`).
- Só `server/gatewayStripe.ts` importa `stripe` (guarda F10). O teste novo NÃO importa `'stripe'`.
- O dev **não** roda `npm run gate` nem o E2E, **não** sobe nem mata processo (dev server na 3100 e `stripe listen`
  estão rodando e são do usuário).

## Instruções ao dev — checklist recorrente dos revisores (obrigatório)

1. **Teste com vermelho real:** os asserts do caso 1 e do caso 2 são escritos e vistos FALHANDO antes do código.
   Nada de assert vazio, regex no fonte ou fixture que já satisfaz o teste. Como o vermelho do caso 2 é fraco
   (só falta o export), a **prova por mutação** do Passo 2.4 é obrigatória.
2. **Valores literais nos asserts:** o `toEqual` do caso 1 usa os literais (`'#A62B1F'`, `'lato'`...), NUNCA
   `MARCA_DO_CHECKOUT` nem `CORES_DA_MARCA` importados — senão o teste aceita qualquer valor da constante.
3. **Dado pessoal:** a guarda existente (`JSON.stringify(params)` sem nenhum `DADOS_PESSOAIS_FICTICIOS`) continua
   no mesmo caso, intacta.
4. **Caminho compartilhado:** nenhum (ver "Restrições globais").
5. **Guarda `tests/server/guardas.test.ts`** roda verde no Passo 2.3 (só `gatewayStripe.ts` importa `stripe`).
6. **`npx tsc -b`** com exit 0 antes de reportar. Atenção (spec, Testes 4): `tsc` limpo NÃO prova `'rounded'`/
   `'lato'` (tipos abertos por `OtherString`); quem prova é o `toEqual` literal.
7. **Valor cru:** os únicos hex permitidos são `#A62B1F` e `#F6EDDC`, que estão na lista fechada da spec
   ("Contrato"). Nenhum outro hex, `px` ou `s` cru entra no código.
8. **Estado da árvore antes e depois** (Task 0 e Passo 2.6), e lista EXATA dos arquivos tocados.

## Mapa de arquivos

| Arquivo | Task | Mudança |
|---|---|---|
| `tests/server/gatewayStripe.test.ts` | 1 | caso 1 da spec: `toEqual` ganha `branding_settings` literal + assert das chaves |
| `tests/server/marcaCheckout.test.ts` | 1 | novo: caso 2 da spec (resolvedor de tokens + amarração das constantes) |
| `server/gatewayStripe.ts` | 2 | exporta `CORES_DA_MARCA` e `MARCA_DO_CHECKOUT`; `params` ganha `branding_settings: MARCA_DO_CHECKOUT` |

## Donos e ordem

Task 0 → Task 1 → Task 2 são do **dev**, nesta ordem. Task 3 é da **sessão principal**, depois de testador e
revisor (PR) e do `npm run gate` verde.

---

### Task 0: Pré-condições e estado de ANTES (dev)

- [ ] **Passo 0.1: Registrar o estado da árvore ANTES de tocar em qualquer coisa.** A árvore já tem arquivos
  modificados de outra feature, sem commit; é preciso separar o que é seu do que já estava lá.

```bash
cd "/c/AI-Projects/Conquest One/pizzaria-dona-massa"
git status --short --untracked-files=all
git diff --stat
git hash-object server/*.ts tests/server/*.ts | paste - <(ls server/*.ts tests/server/*.ts)
```

Copie as TRÊS saídas, inteiras, para o relatório, sob o título "Estado ANTES". Esperado (medido pelo planejador):
60 linhas no `git status --short --untracked-files=all`, com `server/*.ts` e `tests/server/*.ts` todos como `??`
(untracked: o `git diff --stat` não os mostra, e é por isso que os hashes são obrigatórios); 13 linhas de hash
(6 de `server/`, 7 de `tests/server/`). Se `tests/server/marcaCheckout.test.ts` já existir, PARE e reporte.

- [ ] **Passo 0.2: Base verde dos testes focados.**

Run: `npx vitest run tests/server/gatewayStripe.test.ts tests/server/guardas.test.ts tests/server/gatewayStripe.padrao.test.ts`
Expected: PASS — 3 arquivos, 36 testes. Diferente disso: PARE e reporte (a base não é a que o plano supõe).

---

### Task 1: Testes vermelhos (casos 1 e 2 da spec)

**Files:**
- Modify: `tests/server/gatewayStripe.test.ts:137-170` (caso "criarSessao envia EXATAMENTE os parâmetros da spec e devolve id + url")
- Create: `tests/server/marcaCheckout.test.ts`

**Interfaces:**
- Consumes: nada de task anterior.
- Produces: exige de `server/gatewayStripe.ts` (Task 2) dois exports com estes nomes exatos:
  `CORES_DA_MARCA: { readonly '--action-primary': '#A62B1F'; readonly '--surface-page': '#F6EDDC' }` e
  `MARCA_DO_CHECKOUT: Stripe.Checkout.SessionCreateParams.BrandingSettings`.

- [ ] **Passo 1.1: Caso 1 — atualizar o `toEqual` de `params`.** Em `tests/server/gatewayStripe.test.ts`, no
  objeto do `expect(params).toEqual({...})`, logo depois da linha
  `integration_identifier: 'donamassa_checkout_hospedado_qkzvbrtm',` acrescente (valores LITERAIS, sem importar
  constante):

```ts
      branding_settings: {
        display_name: 'Pizzaria Dona Massa',
        button_color: '#A62B1F',
        background_color: '#F6EDDC',
        border_style: 'rounded',
        font_family: 'lato',
      },
```

  E, logo depois do fechamento `})` desse `toEqual` (antes do `for (const chave of ['payment_method_types', ...`),
  acrescente a prova de que `logo` e `icon` não vão:

```ts
    expect(Object.keys(params.branding_settings ?? {}).sort()).toEqual([
      'background_color',
      'border_style',
      'button_color',
      'display_name',
      'font_family',
    ])
```

  Não mexa no resto do caso: o laço do "Nunca" e a guarda `for (const dado of DADOS_PESSOAIS_FICTICIOS) ...`
  ficam exatamente como estão.

- [ ] **Passo 1.2: Caso 2 — criar `tests/server/marcaCheckout.test.ts`** com este conteúdo:

```ts
// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CORES_DA_MARCA, MARCA_DO_CHECKOUT } from '../../server/gatewayStripe'

const RAIZ = path.resolve(import.meta.dirname, '../..')
const TOKENS_CSS = readFileSync(path.join(RAIZ, 'src/styles/tokens.css'), 'utf8')

/**
 * Declarações `--nome:valor` de um CSS. Lê declaração por declaração (o tokens.css tem várias por linha,
 * separadas por `;`, sem espaço depois do `:`), sem os comentários. Token declarado duas vezes = erro.
 */
function declaracoes(css: string): Map<string, string> {
  const semComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const mapa = new Map<string, string>()
  for (const trecho of semComentarios.split(/[;{}]/)) {
    const achado = /^\s*(--[A-Za-z0-9-]+)\s*:\s*([\s\S]*?)\s*$/.exec(trecho)
    if (!achado) continue
    if (mapa.has(achado[1])) throw new Error(`token declarado duas vezes: ${achado[1]}`)
    mapa.set(achado[1], achado[2])
  }
  return mapa
}

/**
 * Segue `var(--y)` até um `#RRGGBB` e devolve o hex em maiúsculas. Qualquer outra forma de valor (composto,
 * `rgba`, número), token inexistente ou ciclo = erro. Nunca devolve resultado parcial.
 */
function resolverHex(css: string, token: string): string {
  const mapa = declaracoes(css)
  const vistos = new Set<string>()
  let atual = token
  for (;;) {
    if (vistos.has(atual)) throw new Error(`ciclo de var() em ${atual}`)
    vistos.add(atual)
    const valor = mapa.get(atual)
    if (valor === undefined) throw new Error(`token inexistente: ${atual}`)
    if (/^#[0-9A-Fa-f]{6}$/.test(valor)) return valor.toUpperCase()
    const referencia = /^var\(\s*(--[A-Za-z0-9-]+)\s*\)$/.exec(valor)
    if (!referencia) throw new Error(`valor não resolvível em ${atual}: ${valor}`)
    atual = referencia[1]
  }
}

describe('resolvedor de tokens (sobre o tokens.css real)', () => {
  it('lê declarações no meio da linha, sem espaço depois do ":"', () => {
    const mapa = declaracoes(TOKENS_CSS)
    expect(mapa.get('--molho-600')).toBe('#A62B1F')
    expect(mapa.get('--surface-card')).toBe('var(--branco)')
    expect(mapa.get('--lh-title')).toBe('1.2')
  })

  it('segue var() até o hex', () => {
    expect(resolverHex(TOKENS_CSS, '--action-primary')).toBe('#A62B1F')
    expect(resolverHex(TOKENS_CSS, '--surface-page')).toBe('#F6EDDC')
  })

  it('aceita espaço opcional depois do ":" e compara em maiúsculas', () => {
    expect(resolverHex(':root{--a: var(--b);--b: #a62b1f}', '--a')).toBe('#A62B1F')
  })

  it('falha com token inexistente (não passa por não achar nada)', () => {
    expect(() => resolverHex(TOKENS_CSS, '--token-que-nao-existe')).toThrow('token inexistente: --token-que-nao-existe')
  })

  it('falha com valor composto, como o --focus-ring', () => {
    expect(() => resolverHex(TOKENS_CSS, '--focus-ring')).toThrow('valor não resolvível em --focus-ring')
  })

  it('falha com ciclo de var()', () => {
    expect(() => resolverHex(':root{--a:var(--b);--b:var(--a)}', '--a')).toThrow('ciclo de var()')
  })
})

describe('cores da marca na página do Stripe = tokens do site', () => {
  it('o mapeamento é EXATAMENTE --action-primary e --surface-page', () => {
    expect(Object.keys(CORES_DA_MARCA).sort()).toEqual(['--action-primary', '--surface-page'])
  })

  it.each(Object.entries(CORES_DA_MARCA))('%s em tokens.css resolve para o hex da constante (%s)', (token, hex) => {
    expect(resolverHex(TOKENS_CSS, token)).toBe(hex.toUpperCase())
  })

  it('MARCA_DO_CHECKOUT usa as cores da constante', () => {
    expect(MARCA_DO_CHECKOUT.button_color).toBe(CORES_DA_MARCA['--action-primary'])
    expect(MARCA_DO_CHECKOUT.background_color).toBe(CORES_DA_MARCA['--surface-page'])
  })
})
```

  Observações para o dev:
  - O teste NÃO importa `'stripe'` (guarda F10) e NÃO edita `tokens.css`.
  - Se `import.meta.dirname` acusar tipo, use exatamente a mesma forma de `tests/server/guardas.test.ts:10` (que
    já compila no `tsconfig.server.json`).
  - `it.each(Object.entries(CORES_DA_MARCA))` com a constante ainda ausente gera erro de coleta; é parte do
    vermelho esperado (Passo 1.3).

- [ ] **Passo 1.3: Confirmar o vermelho.**

Run: `npx vitest run tests/server/gatewayStripe.test.ts tests/server/marcaCheckout.test.ts`
Expected:
- `gatewayStripe.test.ts`: **exatamente 1 teste falhando** — "criarSessao envia EXATAMENTE os parâmetros da spec e
  devolve id + url" — com o diff do `toEqual` mostrando `branding_settings` ausente em `params`. Os demais verdes.
- `marcaCheckout.test.ts`: FALHA. Como o Vite transforma o import, o export ausente pode aparecer como erro de
  import/coleta do arquivo OU como `undefined` (`TypeError` em `Object.keys`/`Object.entries`/`.button_color`).
  Registre a mensagem REAL. Os testes do bloco "resolvedor de tokens" podem passar já agora (eles testam o
  resolvedor contra o `tokens.css`, que existe); se passarem, diga isso no relatório — eles não são o vermelho
  da feature.
- Se o caso 1 passar, ou se falhar outro teste do `gatewayStripe.test.ts`: PARE (o teste não tem dentes ou a base
  mudou).

  Copie para o relatório a linha de cada teste que falhou e a mensagem.

- [ ] **Passo 1.4: Registrar.** No relatório: arquivos tocados até aqui (`tests/server/gatewayStripe.test.ts`,
  `tests/server/marcaCheckout.test.ts`) e a saída do vermelho.

---

### Task 2: Constantes da marca e `branding_settings` em `criarSessao`

**Files:**
- Modify: `server/gatewayStripe.ts` (constantes logo depois de `OPCOES_DO_CLIENTE`, ~L19; `params` em L117-126)
- Test: `tests/server/gatewayStripe.test.ts`, `tests/server/marcaCheckout.test.ts`

**Interfaces:**
- Consumes: os testes da Task 1.
- Produces: `export const CORES_DA_MARCA` e `export const MARCA_DO_CHECKOUT` (forma exata abaixo).

- [ ] **Passo 2.1: Constantes.** Em `server/gatewayStripe.ts`, logo depois da linha
  `const OPCOES_DO_CLIENTE = { timeout: 10000, maxNetworkRetries: 1 }`, insira (texto da spec, "Contrato"):

```ts

/**
 * Cores da marca na página hospedada do Stripe. O servidor não lê CSS: cada hex é o valor do token em
 * src/styles/tokens.css, e tests/server/marcaCheckout.test.ts falha se divergirem.
 */
export const CORES_DA_MARCA = {
  '--action-primary': '#A62B1F',
  '--surface-page': '#F6EDDC',
} as const

/** Marca da Dona Massa na Checkout Session. Sem `logo`/`icon`: vêm do Dashboard (spec 2026-11-30, D-2). */
export const MARCA_DO_CHECKOUT: Stripe.Checkout.SessionCreateParams.BrandingSettings = {
  display_name: 'Pizzaria Dona Massa',
  button_color: CORES_DA_MARCA['--action-primary'],
  background_color: CORES_DA_MARCA['--surface-page'],
  border_style: 'rounded',
  font_family: 'lato',
}
```

- [ ] **Passo 2.2: `params`.** No objeto `params` de `criarSessao`, logo depois de
  `integration_identifier: IDENTIFICADOR_DA_INTEGRACAO,`, acrescente uma linha:

```ts
        branding_settings: MARCA_DO_CHECKOUT,
```

  Nenhuma outra chave de `params` muda. Nenhum `console.*` novo.

- [ ] **Passo 2.3: Verde + guardas + typecheck.**

Run: `npx vitest run tests/server/gatewayStripe.test.ts tests/server/marcaCheckout.test.ts tests/server/guardas.test.ts tests/server/gatewayStripe.padrao.test.ts`
Expected: PASS em 4 arquivos; `gatewayStripe.test.ts` + `guardas.test.ts` + `gatewayStripe.padrao.test.ts` com os
mesmos 36 de antes e `marcaCheckout.test.ts` com 10 (6 do resolvedor + 1 do mapeamento + 2 do `it.each` + 1 da
amarração) → **46 testes**. Se o número divergir, explique no relatório (não ajuste o teste para bater).

Run: `npx tsc -b`
Expected: exit 0, sem saída.

- [ ] **Passo 2.4: Prova por mutação (obrigatória, spec "Testes" caso 2).**
  1. Em `server/gatewayStripe.ts`, troque SÓ em `CORES_DA_MARCA` o valor `'#A62B1F'` por `'#A62B20'`.
  2. Run: `npx vitest run tests/server/gatewayStripe.test.ts tests/server/marcaCheckout.test.ts`
     Expected: FALHA em `marcaCheckout.test.ts` no teste "--action-primary em tokens.css resolve para o hex da
     constante (#A62B20)" (esperado `#A62B20`, recebido `#A62B1F`) **e** em `gatewayStripe.test.ts` no caso
     "criarSessao envia EXATAMENTE..." (diff em `branding_settings.button_color`). Copie as duas linhas de falha
     para o relatório. Se algum dos dois NÃO falhar: PARE e reporte (o teste não tem dentes).
  3. Reverta para `'#A62B1F'`.
  4. Repita para o fundo: troque SÓ em `CORES_DA_MARCA` o valor `'#F6EDDC'` por `'#F6EDDD'` e rode o mesmo comando
     do item 2. Expected: FALHA em `marcaCheckout.test.ts` no teste "--surface-page em tokens.css resolve para o
     hex da constante (#F6EDDD)" (esperado `#F6EDDD`, recebido `#F6EDDC`) **e** no caso "criarSessao envia
     EXATAMENTE..." (diff em `branding_settings.background_color`). Copie as duas linhas de falha. Se algum dos
     dois NÃO falhar: PARE e reporte. Reverta para `'#F6EDDC'`.
  5. Run de novo o comando do Passo 2.3 (vitest e `npx tsc -b`). Expected: os mesmos 46 verdes e exit 0.
  6. Confira que as duas mutações foram revertidas (o arquivo é untracked, então `git diff` não serve):

```bash
cd "/c/AI-Projects/Conquest One/pizzaria-dona-massa"
grep -n "#A62B" server/gatewayStripe.ts
grep -n "#F6ED" server/gatewayStripe.ts
```

     Expected: a 1a mostra uma única linha, com `#A62B1F` (nenhum `#A62B20`); a 2a, uma única linha, com
     `#F6EDDC` (nenhum `#F6EDDD`). Copie as saídas para o relatório.

  `src/styles/tokens.css` NÃO é usado para mutação (caminho compartilhado, só leitura).

- [ ] **Passo 2.5: `npm test` focado no servidor.**

Run: `npx vitest run tests/server`
Expected: PASS — **8 arquivos, 170 testes** (base de 7 arquivos/160 medida pelo planejador + o arquivo novo com 10;
o caso 1 ganha asserts, não testes). Inclui rotas e plugin, que não mudam (F12). Copie a linha de resumo
(`Test Files ... Tests ...`) para o relatório; se o número divergir, explique. O dev NÃO roda `npm run gate` nem o E2E.

- [ ] **Passo 2.6: Estado DEPOIS e lista exata dos arquivos tocados.**

```bash
cd "/c/AI-Projects/Conquest One/pizzaria-dona-massa"
git status --short --untracked-files=all
git diff --stat
git hash-object server/*.ts tests/server/*.ts | paste - <(ls server/*.ts tests/server/*.ts)
```

  Copie as três saídas para o relatório, sob "Estado DEPOIS". Compare com o "Estado ANTES" (Passo 0.1). Esperado:
  - `git status --short --untracked-files=all`: as mesmas 60 linhas + **uma** nova,
    `?? tests/server/marcaCheckout.test.ts` → **61 linhas** (a spec e este plano já são `??` antes, então a
    assinatura do Passo 2.7 não muda a contagem);
  - `git diff --stat`: idêntico ao de antes (os 3 arquivos do dev e a spec são untracked e não entram nele);
  - hashes: mudam SÓ `server/gatewayStripe.ts` e `tests/server/gatewayStripe.test.ts`, e aparece a linha nova de
    `tests/server/marcaCheckout.test.ts`; os outros 11 hashes ficam idênticos.
  Qualquer outra diferença = reporte e explique. Liste no relatório EXATAMENTE os arquivos criados/alterados por
  você.

- [ ] **Passo 2.7: Assinatura do dev.** Acrescente na tabela da spec (sem sobrescrever linha nenhuma):
  `| dev | 2026-11-30 | <arquivos tocados>; vermelho: <resumo do Passo 1.3>; verde: <resumo do 2.3 e 2.5>; mutacao #A62B20: <2 falhas>; mutacao #F6EDDD: <2 falhas>; revertidas (grep); hashes antes/depois: so os 2 arquivos + 1 novo; tsc exit 0 | - |`

---

### Task 3: Gate e verificação manual no sandbox (SESSÃO PRINCIPAL, não o dev)

Depois de testador (`confirma`) e revisor (PR) (`aprova`) sobre o mesmo estado dos 3 arquivos.

- [ ] **Passo 3.1: Gate.** A sessão principal roda `npm run gate` (test + lint + typecheck + e2e). Esperado: verde
  (o E2E usa o dublê e não monta `params`, F12). Evidência fresca no relatório da sessão.

- [ ] **Passo 3.2a: Reiniciar o `npm run dev` (porta 3100) ANTES do pedido de teste — a sessão principal, nunca o
  dev.** Motivo, a dizer ao usuário: o contexto da API (com o gateway do Stripe dentro) é criado UMA vez e
  guardado (`server/pluginPagamento.ts:15-16,44`, `contextoPendente`; `server/app.ts:64`), então o dev server que
  já estava rodando continua com o `criarSessao` ANTIGO, sem `branding_settings`, e a verificação daria falso
  "não aplicou". Avisar antes que o reinício **zera os pedidos em memória** (nada persiste, por desenho). O
  `stripe listen` NÃO precisa reiniciar (só encaminha para `localhost:3100/api/stripe/webhook`). Conferir que o
  dev server voltou na 3100 (`strictPort`: se a porta estiver presa, falha alto) antes de seguir.

- [ ] **Passo 3.2: Verificação manual** (spec, "Verificação manual no sandbox"). Com o app recém-reiniciado
  (3.2a) e o `stripe listen` rodando, fazer um pedido com dados FICTÍCIOS (CPF de teste
  `123.456.789-09` se o campo for usado; cartão de teste da doc do Stripe), clicar em "Confirmar pedido" e
  conferir na página do Stripe:
  1. o topo mostra "Pizzaria Dona Massa";
  2. botão de pagar vermelho molho (`#A62B1F`) e fundo creme (`#F6EDDC`);
  3. fonte Lato e cantos arredondados;
  4. o selo "Área restrita" continua lá (esperado, C-1);
  5. pagar com o cartão de teste e chegar em "Pedido confirmado".

- [ ] **Passo 3.3: Registro na spec.** A sessão principal acrescenta na spec, logo ANTES de "## Assinaturas do
  pipeline", a seção `## Resultado da verificação manual` com: data; um resultado por item 1-5 (`ok` ou
  `diverge: <o que se viu>`); a resposta observada para as "Afirmações que NÃO verifiquei" 1, 3, 4 e 5. Prints só
  com dados fictícios.
  - Item 1 a 3 com `diverge` → volta para a spec (decisão do PO), não para o dev.
  - **Se a API recusar algum campo** (alerta de PG-3 no formulário e `[pagamento] stripe_falhou <type>/<code>` no
    terminal): registrar só `type/code` (nunca `message`) e abrir nova rodada de dev que retira o campo recusado
    de `MARCA_DO_CHECKOUT` e do `toEqual` do caso 1 (ou `branding_settings` inteiro, se não der para isolar),
    com o item virando `corta` em "Escopo" ("recusado pela API em <data>"). Retirar é a ação padrão.

- [ ] **Passo 3.4: Fechamento.** Só com os itens 1-5 registrados e a tabela de assinaturas completa sem
  `bloqueia`/`refuta` em aberto, a spec passa a `<!-- pipeline: fechado -->`. Atualizar os artefatos de
  continuidade (M-4) na mesma leva.

---

## Para a sessão principal — proposta de defesa M-6 (NÃO aplicada pelo planejador)

O achado 1 do revisor (plano), de 2026-11-30, é uma classe: uma verificação manual feita num servidor de longa
duração que guarda o código carregado na primeira requisição mostra o comportamento ANTIGO. Ele se repete em
toda mudança de `server/**` que precise ser verificada à mão. A defesa natural é um item no "Checklist do brief"
de `docs/patterns/pipeline-de-papeis.md`, que é **caminho compartilhado** (constituição, "Caminhos
compartilhados"). Por isso o planejador NÃO o edita e só propõe o texto; quem decide e aplica é a sessão
principal, com o usuário:

> - Verificação manual de mudança em `server/**` começa REINICIANDO o `npm run dev` (quem reinicia é a sessão
>   principal, que avisa o usuário de que isso zera os pedidos em memória): o contexto da API, com o gateway, é
>   criado uma vez e fica guardado (`server/pluginPagamento.ts`, `contextoPendente`), então o servidor que já
>   estava rodando mostra o código antigo. Prova: achado 1 do revisor (plano), marca do Checkout, 2026-11-30 — o
>   plano mandava verificar no dev server 3100 já rodando.

---

## Self-review do planejador (checklist da `writing-plans`)

1. **Cobertura da spec:** T1-T3 → Task 2 (constantes + `params`) e Task 1 (caso 1, valores literais); decisão 6
   (constante presa ao token) → caso 2 + mutação (2.4); "Testes" 1-4 → Passos 1.1, 1.2, 2.3, 2.5 e regra 6 do
   checklist; "Confidencialidade" → restrições globais + guarda de dado pessoal preservada (1.1); "Verificação
   manual", critério de fechamento e retirada de campo recusado → Task 3; "Arquivos que o dev toca" → restrições
   globais + 2.6; D-1/D-2/C-1..C-3 não têm código (fora, por decisão da spec). Nota 5 do revisor-spec → 0.1 e 2.6.
   Achados do revisor (plano), 2026-11-30: (1) reinício do dev server → 3.2a + proposta M-6 acima; (2) untracked
   → `--untracked-files=all` + `git hash-object` em 0.1/2.6, `grep` no lugar de `git diff` em 2.4.6, contagens
   medidas de novo (60/61 linhas, 160→170 testes em `tests/server`); (3) exceção da assinatura do dev nas
   restrições globais; (4) mutação também em `--surface-page` (2.4.4).
2. **Placeholders:** nenhum TBD; os únicos `<...>` são campos que o dev preenche com saída real (2.7, 3.3).
3. **Consistência de nomes:** `CORES_DA_MARCA`, `MARCA_DO_CHECKOUT`, `resolverHex`, `declaracoes` iguais em todas
   as tasks; chaves `'--action-primary'`/`'--surface-page'` iguais no contrato, no teste e na mutação.
4. **Checklist do brief (`docs/patterns/pipeline-de-papeis.md`):** vermelho real (1.3, 2.4); dado pessoal (1.1,
   restrições); regra de negócio fora de `src/domain` — n/a, nada de domínio muda; tokens/`ui` — n/a para tela,
   hex presos a token pelo caso 2; tela com mockup — n/a (sem tela); `npx tsc -b` (2.3); valor cru só da lista
   fechada (regra 7); match exato de texto — n/a (sem E2E novo); mockup por cópia local — n/a.
