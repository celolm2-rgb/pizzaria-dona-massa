# Marca em texto como logo na página de pagamento do Stripe (feature 3.2) — Plano de implementação

> **Para agentes executores:** o método é `superpowers:executing-plans` / `superpowers:subagent-driven-development`,
> uma task por vez. Os passos usam checkbox (`- [ ]`). Sem branch/commit por papel (D1/D10): no lugar de
> "commit", **registre os arquivos tocados no relatório**.

**Objetivo:** gerar `design/marca/logo-checkout.png` ("Pizzaria Dona Massa" em Young Serif, cor `--text-title`,
fundo transparente) a partir dos tokens, dar ao usuário um script que o envia ao Stripe e imprime
`STRIPE_LOGO_FILE=file_...`, e fazer o servidor mandar `branding_settings.logo` na Checkout Session quando essa
variável opcional existe e tem o formato certo.

**Arquitetura:** (1) `server/gatewayStripe.ts` ganha `marcaDoCheckout(idLogo)` e `ConfigStripe.idLogo`; a marca é
calculada uma vez na criação do gateway, com um log fixo `[pagamento] logo_ignorado` se o valor vier fora do
formato. (2) `server/app.ts` repassa `env.STRIPE_LOGO_FILE ?? ''` à fábrica. (3) `scripts/marca/subirLogo.ts`
(função pura com `fetch` injetado, sem o pacote `stripe`) + entrada mínima `subir-logo-checkout.ts`. (4)
`scripts/marca/gerar-logo-checkout.mjs` renderiza o texto com Playwright e grava o PNG, conferido por um teste que
lê os bytes do PNG. Nenhuma tela do app muda; `src/domain` não muda.

**Stack:** TypeScript 6, SDK `stripe` 23.2.0 (só tipos, no servidor), Vitest 4 (ambiente `node`), Playwright
(`chromium`), Node v24.12.0 (roda `.ts` direto).

**Spec:** `docs/superpowers/specs/2026-12-02-logo-checkout-stripe-design.md` (leia por INTEIRO; este plano
argumenta a partir dela).

> Nota de método: `superpowers:writing-plans` não foi invocável pela ferramenta `Skill` nesta sessão de
> subagente ("Unknown skill: superpowers:writing-plans"). O planejador leu o `SKILL.md` direto do plugin
> (`superpowers` 6.3.0) e seguiu o formato e o self-review dele.

## Como este plano foi conferido (2026-12-04, pelo planejador)

- Tabela da spec: `revisor-spec` = `aprova` (2026-12-02); a linha seguinte do `especificador` (2026-12-04)
  registra P-1 = (a), P-2 = sim e as correções 1-5 / notas 6-8.
- `server/gatewayStripe.ts`: `MARCA_DO_CHECKOUT` em L30-37 (comentário L30); `ConfigStripe` em L62-67;
  `criarGatewayStripe` em L130-167, `branding_settings: MARCA_DO_CHECKOUT` em L144.
- `server/app.ts`: `ConfigGatewayStripe` em L15-18; `criarContexto` em L51-66, chamada da fábrica em L64.
- `tests/server/gatewayStripe.test.ts:129-184`: caso "criarSessao envia EXATAMENTE..." (fica como está);
  `afterEach(vi.restoreAllMocks)` em L48-50; `clienteFalso()` em L26-34.
- `tests/server/app.test.ts`: `toHaveBeenCalledWith({ chave, segredoWebhook: SEGREDO_WEBHOOK_FICTICIO })` em L265;
  caso e2e em L268-279; `afterEach` de L97-106 proíbe `CHAVE_FICTICIA` e dados pessoais em qualquer argumento de
  `console.*`.
- `tests/server/guardas.test.ts:79`: `expect(linhas).toEqual(['STRIPE_SECRET_KEY=', 'STRIPE_WEBHOOK_SECRET='])`.
  A guarda L56-58 varre TODOS os arquivos (inclusive este plano e o PNG): nenhuma chave fictícia pode ter 10+
  caracteres depois do prefixo (a do plano, `rk_test_ficticia`, tem 8).
- `tsconfig.server.json`: `include` = `server`, `tests/server`, `tests/apoio`, `tests/e2e/apoio`;
  `allowImportingTsExtensions: true`; `lib: ["ES2023"]` + `types: ["node"]`. `tsconfig.node.json` e
  `tsconfig.app.json` não incluem `scripts/` (decisão 8 da spec confere).
- `.gitignore`: `git check-ignore design/marca/logo-checkout.png` → exit 1 (não ignorado; o PNG é versionável).
- **Base medida agora:** `npx vitest run tests/server` → **8 arquivos, 170 testes, verdes**.
  `git status --short --untracked-files=all` → **63 linhas** antes deste plano (64 com ele). `server/`,
  `tests/server/` e `.env.example` são **untracked** (`??`): `git diff` não os enxerga, por isso os hashes.
- **Hashes de antes (medidos agora, um por arquivo; o dev mede de novo no Passo 0.1 e vale o dele):**
  `server/app.ts` `a4960ca8...`, `server/gatewayStripe.ts` `b942f843...`, `tests/server/app.test.ts` `3af32326...`,
  `tests/server/gatewayStripe.test.ts` `2a1a9a73...`, `tests/server/guardas.test.ts` `1dcfa813...`,
  `.env.example` `a7462673...`, `scripts/screenshot.mjs` `19125b3a...` (16 arquivos no total).
  **Atenção:** a forma `git hash-object A B C | paste - <(ls A B C)` PAREIA ERRADO quando os globs não saem em
  ordem alfabética (o `ls` reordena, o `hash-object` não). Use o laço `for` do Passo 0.1.
- **Código deste plano provado fora do repositório (scratchpad, 2026-12-04):**
  - `subirLogo.ts` do Passo 4.3: `tsc` com as opções do `tsconfig.server.json` → exit 0; rodado no Node 24 contra
    `fetch` falso, deu exatamente as linhas da tabela do Contrato B (inclusive `stripe_falhou 502 -/-`,
    `resposta_inesperada` para `'ok'`, `{}` e `file_ab-c`, e 511.999 bytes aceito / 512.000 recusado); a
    requisição saiu com URL, `POST`, `Authorization: Bearer ...`, chaves do `FormData` `['purpose','file']`,
    `image/png` e nome `logo-checkout.png`.
  - `gerar-logo-checkout.mjs` do Passo 5.3: gerou PNG **1368x192, profundidade 8, tipo de cor 6, alfa (0,0) = 0,
    25.443 bytes**, Young Serif conferida a olho. Mutações: sem o `<style>` de fundo transparente → **tipo de cor
    2**; com `border-left: var(--sp-4) solid var(--text-title)` → tipo 6, **alfa 255**; sem o `@import` da fonte →
    `gerar-logo: fonte_nao_carregou`, exit 1, PNG anterior intacto (mesmo hash); com `var(--text-titulo-inexistente)`
    → `gerar-logo: cor_nao_resolveu`, exit 1, PNG intacto. Regerar com o script revertido deu o **mesmo hash**
    (geração determinística nesta máquina).
- **O dev server rodando NÃO pega a mudança de `server/**`** (spec F12: `server/pluginPagamento.ts:15-16,44-48`):
  a verificação manual (Task 7) começa com reinício.

## Restrições globais (valem para TODA task)

- **Arquivos que o dev pode tocar, e só estes** (spec, "Arquivos que o dev toca"):
  `server/gatewayStripe.ts`, `server/app.ts`, `tests/server/gatewayStripe.test.ts`, `tests/server/app.test.ts`,
  `tests/server/guardas.test.ts`, `.env.example`, e os NOVOS `scripts/marca/gerar-logo-checkout.mjs`,
  `scripts/marca/subirLogo.ts`, `scripts/marca/subir-logo-checkout.ts`, `design/marca/logo-checkout.png`,
  `tests/server/subirLogo.test.ts`, `tests/server/logoCheckout.test.ts`. Qualquer outro = PARE e reporte.
  **Única exceção:** o dev acrescenta SÓ a própria linha ao fim da tabela `## Assinaturas do pipeline` da spec
  `docs/superpowers/specs/2026-12-02-logo-checkout-stripe-design.md` (Passo 6.5), sem alterar nenhuma outra linha
  nem outra seção da spec.
- **Caminho compartilhado — autorização LITERAL (spec, P-2 = sim, 2026-12-04):** "O dev está autorizado a editar
  `.env.example` exclusivamente para acrescentar a linha `STRIPE_LOGO_FILE=` e um comentário de uma linha;
  nenhuma outra mudança nesse arquivo." Nenhum outro caminho compartilhado é tocado: `src/styles/tokens.css` é
  **SÓ LEITURA** (o script de geração lê; ninguém edita, nem para mutação); `package.json` intocado (C-4: sem
  script nem dependência); `vite.config.ts`, `src/**`, `.claude/**`, `docs/**` (fora a linha de assinatura),
  `CLAUDE.md`, `docs/constitution.md`, `AI_HANDOFF.md` intocados.
- **`.env` intocado e NÃO LIDO:** o dev não abre, não imprime, não faz `cat`/`grep` do `.env`.
- **O dev NÃO roda `scripts/marca/subir-logo-checkout.ts` e NÃO chama o Stripe** (nenhum `curl`, `stripe ...`,
  nenhuma chave real). Os testes usam `fetch` falso. Quem sobe o logo é o usuário (Task 7).
- **O dev gera o PNG** com `node scripts/marca/gerar-logo-checkout.mjs` (Playwright; precisa de internet para o
  Google Fonts). Esse script não abre porta nem toca no dev server.
- **Nenhuma chave nem ID real impressos** em relatório, log ou arquivo: só `rk_test_ficticia` (8 caracteres depois
  do prefixo, abaixo do limite da guarda) e `file_Ficticio123`.
- Valores exatos (spec, "Contrato"): formato do ID `^file_[A-Za-z0-9]{1,200}$`; log `[pagamento] logo_ignorado`;
  `logo: { type: 'file', file: <id> }`; **nunca** `icon`; os 5 campos da 3.1 (`display_name: 'Pizzaria Dona Massa'`,
  `button_color: '#A62B1F'`, `background_color: '#F6EDDC'`, `border_style: 'rounded'`, `font_family: 'lato'`)
  não mudam; o resto de `params` não muda.
- **Nenhum dado pessoal** em `params`, log, linha do script ou PNG. Nenhum `console.*` novo no servidor além de
  `console.error('[pagamento] logo_ignorado')`.
- Só `server/gatewayStripe.ts` importa o pacote `stripe` (guarda F15a). Os scripts e os testes novos NÃO importam
  `'stripe'`.
- O dev **não** roda `npm run gate` nem o E2E, **não** sobe nem mata processo (dev server na 3100 e
  `stripe listen` estão rodando e são do usuário).

## Instruções ao dev — checklist recorrente dos revisores (obrigatório)

1. **Estado de antes e depois** com `git status --short --untracked-files=all` + `git hash-object` arquivo a
   arquivo (laço `for`) de `server/`, `tests/server/`, `scripts/` e `design/marca/` + `.env.example` (Passos 0.1
   e 6.4). Vários são untracked: `git diff` NÃO serve.
2. **Lista EXATA dos arquivos tocados** no relatório (Passo 6.4).
3. **Vermelho real antes do código**, com a mensagem COPIADA da saída (Passos 1.2, 2.2, 3.2, 4.2, 5.2). Nada de
   assert vazio, regex no fonte ou fixture que já satisfaz o teste.
4. **Valores literais nos asserts:** os `toEqual` usam literais (`'#A62B1F'`, `'file_Ficticio123'`,
   `'subir-logo: chave_recusada'`, `[137, 80, 78, 71, 13, 10, 26, 10]`...), NUNCA `MARCA_DO_CHECKOUT`,
   `marcaDoCheckout(...)` ou constantes importadas do código testado.
5. **Mutações registradas e revertidas**, cada reversão conferida por `git hash-object` contra o hash anotado
   logo antes da mutação (Passos 1.5, 4.5, 5.5). Arquivo untracked: `git diff` não serve.
6. **`npx tsc -b`** com exit 0 e **testes focados** verdes antes de reportar (Passo 6.1). O dev NÃO roda o gate.
7. **Guarda `tests/server/guardas.test.ts`** verde no fim (só `gatewayStripe.ts` importa `stripe`; nenhum segredo
   em arquivo; `.env.example` só com nomes, agora 3).
8. **Valor cru:** o único valor cru permitido nos scripts é `deviceScaleFactor: 3` (constante `ESCALA`; spec,
   inventário de paridade, linha 4). Todo o CSS do script de geração é `var(--token)`. Conferência por grep no
   Passo 6.2.
9. **Dado pessoal:** a guarda de `JSON.stringify(params)` sem `DADOS_PESSOAIS_FICTICIOS` é repetida no caso com
   logo (Passo 1.1); o `afterEach` de `app.test.ts` continua valendo.
10. Itens do checklist do brief que NÃO se aplicam: regra de negócio (nada de `src/domain`), componentes `ui`
    (sem tela), tela com mockup / viewport 1280x720 (sem tela do app; a imagem não tem mockup, spec gate cruzado
    eixo 3), match exato em E2E (sem E2E novo), mockup por cópia local (D6; sem mockup).

## Mapa de arquivos

| Arquivo | Task | Mudança |
|---|---|---|
| `tests/server/gatewayStripe.test.ts` | 1 | novo `describe` com 14 testes (teste 1 da spec) |
| `server/gatewayStripe.ts` | 1 | `FORMATO_ID_LOGO`, `marcaDoCheckout`, `ConfigStripe.idLogo`, log, `branding_settings: marca`; comentário de `MARCA_DO_CHECKOUT` |
| `tests/server/app.test.ts` | 2 | L265 espera `idLogo: ''`; 1 teste novo; caso e2e com `STRIPE_LOGO_FILE` |
| `server/app.ts` | 2 | `ConfigGatewayStripe.idLogo`; repassa `env.STRIPE_LOGO_FILE ?? ''` |
| `tests/server/guardas.test.ts` | 3 | lista esperada do `.env.example` com `'STRIPE_LOGO_FILE='` |
| `.env.example` (**caminho compartilhado, autorização literal P-2**) | 3 | + 1 comentário + `STRIPE_LOGO_FILE=` |
| `tests/server/subirLogo.test.ts` | 4 | novo, 17 testes (teste 3 da spec) |
| `scripts/marca/subirLogo.ts` | 4 | novo (Contrato B) |
| `scripts/marca/subir-logo-checkout.ts` | 4 | novo, entrada (Contrato B); **o dev não roda** |
| `tests/server/logoCheckout.test.ts` | 5 | novo, 5 testes (teste 4 da spec) |
| `scripts/marca/gerar-logo-checkout.mjs` | 5 | novo (Contrato A) |
| `design/marca/logo-checkout.png` | 5 | novo, gerado pelo script (o dev roda) |

## Donos e ordem

Task 0 → 1 → 2 → 3 → 4 → 5 → 6 são do **dev**, nesta ordem (servidor antes dos scripts; o teste do PNG depois do
script que o gera). Task 7 e Task 8 são da **sessão principal**, depois de testador (`confirma`) e revisor (PR)
(`aprova`) sobre o mesmo estado dos arquivos.

---

### Task 0: Pré-condições e estado de ANTES (dev)

- [ ] **Passo 0.1: Registrar o estado ANTES de tocar em qualquer coisa.**

```bash
cd "/c/AI-Projects/Conquest One/pizzaria-dona-massa"
git status --short --untracked-files=all | wc -l
git status --short --untracked-files=all
for f in server/*.ts tests/server/*.ts scripts/*.mjs scripts/marca/* design/marca/* .env.example; do [ -f "$f" ] && echo "$(git hash-object "$f")  $f"; done
```

Copie as três saídas, inteiras, para o relatório, sob "Estado ANTES". Esperado (medido pelo planejador com este
plano já no disco): **64 linhas** de status; **16 linhas de hash** (6 de `server/`, 8 de `tests/server/`,
`scripts/screenshot.mjs`, `.env.example`), nenhuma de `scripts/marca/` nem de `design/marca/`. Se qualquer um dos
arquivos NOVOS do mapa já existir, PARE e reporte.

- [ ] **Passo 0.2: Base verde.**

Run: `npx vitest run tests/server`
Expected: PASS — **8 arquivos, 170 testes**. Diferente disso: PARE e reporte (a base não é a que o plano supõe).

---

### Task 1: `marcaDoCheckout` e `idLogo` no gateway (teste 1 da spec)

**Files:**
- Modify: `tests/server/gatewayStripe.test.ts` (novo `describe` no FIM do arquivo, depois do `})` da L278)
- Modify: `server/gatewayStripe.ts` (L30 comentário; depois de L37 a constante e a função; L62-67 `ConfigStripe`;
  L130-145 `criarGatewayStripe`)

**Interfaces:**
- Consumes: nada de task anterior.
- Produces: `ConfigStripe.idLogo?: string` (padrão `''`) e
  `export function marcaDoCheckout(idLogo: string): Stripe.Checkout.SessionCreateParams.BrandingSettings`.
  A Task 2 passa `idLogo` pela fábrica.

- [ ] **Passo 1.1: Escrever os testes.** No FIM de `tests/server/gatewayStripe.test.ts`, acrescente (nada acima
  muda; o caso "criarSessao envia EXATAMENTE..." fica como está e continua provando que sem `idLogo` não vai
  `logo` nem `icon`):

```ts

describe('criarGatewayStripe com logo (STRIPE_LOGO_FILE, spec 2026-12-02)', () => {
  const montarComLogo = (idLogo?: string) => {
    const falso = clienteFalso()
    const config: ConfigStripe = { chave: 'rk_test_ficticia', segredoWebhook: SEGREDO_WEBHOOK_FICTICIO, criarCliente: () => falso.cliente }
    if (idLogo !== undefined) config.idLogo = idLogo
    return { ...falso, gateway: criarGatewayStripe(config) }
  }

  it('idLogo válido -> branding_settings com logo { type: file } e SEM icon; o resto de params não muda', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const comLogo = montarComLogo('file_Ficticio123')
    await comLogo.gateway.criarSessao(PEDIDO)
    const params = comLogo.create.mock.calls[0][0]
    expect(params.branding_settings).toEqual({
      display_name: 'Pizzaria Dona Massa',
      button_color: '#A62B1F',
      background_color: '#F6EDDC',
      border_style: 'rounded',
      font_family: 'lato',
      logo: { type: 'file', file: 'file_Ficticio123' },
    })
    expect(Object.keys(params.branding_settings ?? {}).sort()).toEqual([
      'background_color',
      'border_style',
      'button_color',
      'display_name',
      'font_family',
      'logo',
    ])
    const semLogo = montarComLogo()
    await semLogo.gateway.criarSessao(PEDIDO)
    expect({ ...params, branding_settings: undefined }).toEqual({ ...semLogo.create.mock.calls[0][0], branding_settings: undefined })
    expect(log).not.toHaveBeenCalled()
    const texto = JSON.stringify(params)
    for (const dado of DADOS_PESSOAIS_FICTICIOS) expect(texto).not.toContain(dado)
  })

  it.each([
    ['file_'],
    ['arquivo_abc'],
    ['FILE_abc'],
    [' file_abc'],
    ['file_abc '],
    ['file_abc\n'],
    ['file_ab-c'],
    ['file_abc/../x'],
    ['https://exemplo.invalid/logo.png'],
    ['file_' + 'a'.repeat(201)],
  ])('idLogo inválido %j -> sem logo e UM log logo_ignorado, sem o valor', async (idLogo) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { gateway, create } = montarComLogo(idLogo)
    await gateway.criarSessao(PEDIDO)
    expect(Object.keys(create.mock.calls[0][0].branding_settings ?? {}).sort()).toEqual([
      'background_color',
      'border_style',
      'button_color',
      'display_name',
      'font_family',
    ])
    expect(log.mock.calls).toEqual([['[pagamento] logo_ignorado']])
  })

  it.each([['vazio', ''], ['ausente', undefined]])('idLogo %s -> sem logo e nenhum log', async (_nome, idLogo) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { gateway, create } = montarComLogo(idLogo)
    await gateway.criarSessao(PEDIDO)
    expect(Object.keys(create.mock.calls[0][0].branding_settings ?? {}).sort()).toEqual([
      'background_color',
      'border_style',
      'button_color',
      'display_name',
      'font_family',
    ])
    expect(log).not.toHaveBeenCalled()
  })

  it('o log logo_ignorado é na criação do gateway: duas sessões, um log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { gateway } = montarComLogo('arquivo_abc')
    await gateway.criarSessao(PEDIDO)
    await gateway.criarSessao(PEDIDO)
    expect(log.mock.calls).toEqual([['[pagamento] logo_ignorado']])
  })
})
```

  `ConfigStripe`, `criarGatewayStripe`, `clienteFalso`, `PEDIDO`, `SEGREDO_WEBHOOK_FICTICIO`,
  `DADOS_PESSOAIS_FICTICIOS`, `vi` já estão importados/definidos no arquivo. `config.idLogo` acusa tipo no `tsc`
  até o Passo 1.3 — esperado; o vitest roda assim mesmo.

- [ ] **Passo 1.2: Confirmar o vermelho.**

Run: `npx vitest run tests/server/gatewayStripe.test.ts`
Expected: **12 falhando**, todos no `describe` novo: "idLogo válido..." (diff do `toEqual` sem `logo`), os 10 do
`it.each` de inválidos (no assert do log: recebido `[]`) e "duas sessões, um log" (recebido `[]`). Os 2 de
"vazio"/"ausente" PASSAM já agora (o comportamento de hoje é "sem logo, sem log"); diga isso no relatório — eles
não são o vermelho da feature. Todos os testes antigos do arquivo verdes. Se o número de falhas divergir, PARE e
reporte. Copie para o relatório a linha de cada falha e a mensagem.

- [ ] **Passo 1.3: Implementar em `server/gatewayStripe.ts`.**
  1. Troque o comentário da L30 por:

```ts
/**
 * Marca da Dona Massa na Checkout Session. Sem `logo`/`icon` aqui: o `logo` entra por `marcaDoCheckout` quando
 * STRIPE_LOGO_FILE existe (spec 2026-12-02); o `icon`/favicon vem do Dashboard (spec 2026-11-30, D-2).
 */
```

  2. Logo depois do `}` que fecha `MARCA_DO_CHECKOUT` (L37), insira:

```ts

/** Formato do ID de arquivo do Stripe aceito em STRIPE_LOGO_FILE. Fora dele, a sessão sai sem logo. */
const FORMATO_ID_LOGO = /^file_[A-Za-z0-9]{1,200}$/

/** Marca da sessão: MARCA_DO_CHECKOUT + `logo` (tipo `file`) só quando `idLogo` tem o formato. Nunca `icon`. */
export function marcaDoCheckout(idLogo: string): Stripe.Checkout.SessionCreateParams.BrandingSettings {
  if (!FORMATO_ID_LOGO.test(idLogo)) return { ...MARCA_DO_CHECKOUT }
  return { ...MARCA_DO_CHECKOUT, logo: { type: 'file', file: idLogo } }
}
```

  3. Em `ConfigStripe`, logo depois de `segredoWebhook: string`, acrescente:

```ts
  /** ID do arquivo do logo (STRIPE_LOGO_FILE). Vazio ou fora do formato = sessão sem logo. */
  idLogo?: string
```

  4. Troque a assinatura e as duas primeiras linhas de `criarGatewayStripe` por:

```ts
export function criarGatewayStripe({ chave, segredoWebhook, idLogo = '', criarCliente = criarClienteReal }: ConfigStripe): GatewayPagamento {
  const stripe = criarCliente(chave, OPCOES_DO_CLIENTE)
  const verificarEvento = criarVerificadorDeEvento(segredoWebhook)
  const marca = marcaDoCheckout(idLogo)
  if (idLogo !== '' && !FORMATO_ID_LOGO.test(idLogo)) console.error('[pagamento] logo_ignorado') // nunca o valor
```

  5. Em `params`, troque `branding_settings: MARCA_DO_CHECKOUT,` por `branding_settings: marca,`. Nenhuma outra
     chave de `params` muda.

- [ ] **Passo 1.4: Verde + typecheck.**

Run: `npx vitest run tests/server/gatewayStripe.test.ts tests/server/gatewayStripe.padrao.test.ts tests/server/marcaCheckout.test.ts`
Expected: PASS, 0 falhas; `gatewayStripe.test.ts` com 14 testes a mais que no Passo 0.2. Copie a linha de resumo.

Run: `npx tsc -b`
Expected: exit 0, sem saída (o erro de tipo de `config.idLogo` some aqui). Se acusar erro em `tests/server/app.test.ts`
ou `server/app.ts`, é porque a Task 2 ainda não foi feita: não deveria haver (o `idLogo` é opcional); reporte.

- [ ] **Passo 1.5: Mutações (spec, teste 1) — registrar e reverter.** Antes, anote o hash:
  `git hash-object server/gatewayStripe.ts` → H1. Para cada mutação: aplique, rode
  `npx vitest run tests/server/gatewayStripe.test.ts`, copie as linhas de falha, reverta e confira
  `git hash-object server/gatewayStripe.ts` = H1.
  - (i) em `FORMATO_ID_LOGO`, `{1,200}` → `+`. Esperado: falha o caso `"file_aaaa..."` (201 caracteres) do
    `it.each` de inválidos (aparece `logo` e não há log).
  - (ii) em `FORMATO_ID_LOGO`, tirar o `^`. Esperado: falha o caso `" file_abc"`.
  - (iii) em `marcaDoCheckout`, devolver `{ ...MARCA_DO_CHECKOUT, logo: { type: 'file', file: idLogo }, icon: { type: 'file', file: idLogo } }`.
    Esperado: falha "idLogo válido..." no `toEqual` (o `Object.keys` nem roda).
  Se alguma mutação NÃO derrubar o teste esperado: PARE e reporte (o teste não tem dentes). Depois das três, rode de
  novo o comando do Passo 1.4 (vitest + `npx tsc -b`): verdes e exit 0.

- [ ] **Passo 1.6: Registrar** no relatório: arquivos tocados até aqui (`tests/server/gatewayStripe.test.ts`,
  `server/gatewayStripe.ts`), vermelho, verde, as 3 mutações com as falhas e H1 conferido 3 vezes.

---

### Task 2: `criarContexto` repassa `STRIPE_LOGO_FILE` (teste 2 da spec)

**Files:**
- Modify: `tests/server/app.test.ts:261-279`
- Modify: `server/app.ts:15-18, 64`

**Interfaces:**
- Consumes: `ConfigStripe.idLogo` da Task 1 (a fábrica real aceita o objeto com `idLogo`).
- Produces: `ConfigGatewayStripe = { chave: string; segredoWebhook: string; idLogo: string }`.

- [ ] **Passo 2.1: Escrever os testes.** Em `tests/server/app.test.ts`:
  1. Na L265, troque
     `expect(fabrica).toHaveBeenCalledWith({ chave, segredoWebhook: SEGREDO_WEBHOOK_FICTICIO })` por
     `expect(fabrica).toHaveBeenCalledWith({ chave, segredoWebhook: SEGREDO_WEBHOOK_FICTICIO, idLogo: '' })`.
     (`''` literal, não `undefined`: `toHaveBeenCalledWith` trata propriedade `undefined` como ausente.)
  2. Logo depois do `})` desse `it.each` (L266), acrescente:

```ts

  it('STRIPE_LOGO_FILE no env -> a fábrica recebe idLogo com o valor', async () => {
    const { ctx, fabrica } = montar({
      env: { STRIPE_SECRET_KEY: CHAVE_FICTICIA, STRIPE_WEBHOOK_SECRET: SEGREDO_WEBHOOK_FICTICIO, STRIPE_LOGO_FILE: 'file_Ficticio123' },
    })
    expect((await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA)).status).toBe(201)
    expect(fabrica).toHaveBeenCalledTimes(1)
    expect(fabrica).toHaveBeenCalledWith({ chave: CHAVE_FICTICIA, segredoWebhook: SEGREDO_WEBHOOK_FICTICIO, idLogo: 'file_Ficticio123' })
  })
```

  3. No caso "modo e2e: env ignorado, fábrica real nunca chamada, a url é a do dublê", troque
     `env: { STRIPE_SECRET_KEY: CHAVE_FICTICIA, STRIPE_WEBHOOK_SECRET: 'x' },` por
     `env: { STRIPE_SECRET_KEY: CHAVE_FICTICIA, STRIPE_WEBHOOK_SECRET: 'x', STRIPE_LOGO_FILE: 'file_Ficticio123' },`.
     O resto do caso (inclusive `expect(fabrica).not.toHaveBeenCalled()`) fica igual.

- [ ] **Passo 2.2: Confirmar o vermelho.**

Run: `npx vitest run tests/server/app.test.ts`
Expected: **3 falhando**: os 2 do `it.each` "chave %s -> 201; a fábrica recebe a chave e o segredo"
(`rk_test_ficticia` e `sk_test_ficticia`, diff com `idLogo` ausente na chamada) e "STRIPE_LOGO_FILE no env -> ...".
O caso e2e PASSA (o ramo e2e já ignora `env`). Qualquer outra falha: PARE e reporte. Copie as falhas.

- [ ] **Passo 2.3: Implementar em `server/app.ts`.**
  1. Em `ConfigGatewayStripe`, depois de `segredoWebhook: string`, acrescente:

```ts
  /** STRIPE_LOGO_FILE (opcional). `''` quando ausente; o gateway decide se o formato serve. */
  idLogo: string
```

  2. Troque a L64 por:

```ts
  const idLogo = opcoes.env.STRIPE_LOGO_FILE ?? ''
  const gateway = CHAVE_ACEITA.test(chave) ? opcoes.criarGatewayStripe({ chave, segredoWebhook, idLogo }) : null
```

  O ramo `e2e` (L57-61) não muda.

- [ ] **Passo 2.4: Verde + typecheck.**

Run: `npx vitest run tests/server/app.test.ts tests/server/pluginPagamento.test.ts tests/server/entradaNode.test.ts`
Expected: PASS, 0 falhas; `app.test.ts` com 1 teste a mais. Copie a linha de resumo.

Run: `npx tsc -b`
Expected: exit 0.

- [ ] **Passo 2.5: Registrar** arquivos tocados (`tests/server/app.test.ts`, `server/app.ts`), vermelho e verde.

---

### Task 3: `.env.example` com `STRIPE_LOGO_FILE=` (teste 5 da spec) — CAMINHO COMPARTILHADO

**Este passo toca `.env.example`, que é CAMINHO COMPARTILHADO** (constituição, "Caminhos compartilhados").
Autorização LITERAL (spec, P-2 = sim, 2026-12-04): "O dev está autorizado a editar `.env.example`
exclusivamente para acrescentar a linha `STRIPE_LOGO_FILE=` e um comentário de uma linha; nenhuma outra mudança
nesse arquivo."

**Files:**
- Modify: `tests/server/guardas.test.ts:79`
- Modify: `.env.example` (acrescentar 2 linhas ao fim)

- [ ] **Passo 3.1: Teste.** Em `tests/server/guardas.test.ts`, L79, troque
  `expect(linhas).toEqual(['STRIPE_SECRET_KEY=', 'STRIPE_WEBHOOK_SECRET='])` por
  `expect(linhas).toEqual(['STRIPE_SECRET_KEY=', 'STRIPE_WEBHOOK_SECRET=', 'STRIPE_LOGO_FILE='])`.
  Nada mais no arquivo muda.

- [ ] **Passo 3.2: Vermelho.**

Run: `npx vitest run tests/server/guardas.test.ts`
Expected: **1 falhando**: ".env.example só tem NOMES: ..." (falta `'STRIPE_LOGO_FILE='`). Copie a falha.

- [ ] **Passo 3.3: `.env.example`.** Anote antes `git hash-object .env.example` (deve ser o do Passo 0.1).
  Acrescente ao FIM, sem mexer nas 3 linhas existentes, exatamente estas 2 linhas (ASCII):

```
# Opcional: ID do logo do Checkout, impresso por scripts/marca/subir-logo-checkout.ts (sem ele, a sessao sai sem logo).
STRIPE_LOGO_FILE=
```

- [ ] **Passo 3.4: Verde.**

Run: `npx vitest run tests/server/guardas.test.ts`
Expected: PASS, 0 falhas. Copie o resumo e o conteúdo inteiro de `.env.example` (`cat .env.example`: 5 linhas, só
nomes, nenhum valor) para o relatório.

- [ ] **Passo 3.5: Registrar** arquivos tocados (`tests/server/guardas.test.ts`, `.env.example` — **caminho
  compartilhado, autorização literal P-2**).

---

### Task 4: Upload do logo — `subirLogo.ts` + entrada (teste 3 da spec)

**Files:**
- Create: `tests/server/subirLogo.test.ts`
- Create: `scripts/marca/subirLogo.ts`
- Create: `scripts/marca/subir-logo-checkout.ts`

**Interfaces:**
- Consumes: nada de task anterior.
- Produces: `export interface OpcoesUpload { chave: string; png: Uint8Array; fetch: typeof globalThis.fetch }`,
  `export interface ResultadoUpload { codigoSaida: 0 | 1; linha: string }`,
  `export async function subirLogo(opcoes: OpcoesUpload): Promise<ResultadoUpload>`.

- [ ] **Passo 4.1: Escrever `tests/server/subirLogo.test.ts`:**

```ts
// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { subirLogo } from '../../scripts/marca/subirLogo'

// Chave FICTÍCIA com menos de 10 caracteres depois do prefixo (guarda de segredo em tests/server/guardas.test.ts).
const CHAVE = 'rk_test_ficticia'
const ASSINATURA = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const PNG = new Uint8Array([...ASSINATURA, 0, 0, 0, 0])
const ERRO_DO_STRIPE = {
  error: { type: 'invalid_request_error', code: 'parameter_invalid', message: 'contem rk_test_ficticia' },
}

function pngDeTamanho(bytes: number): Uint8Array {
  const png = new Uint8Array(bytes)
  png.set(ASSINATURA)
  return png
}

function fetchQueResponde(corpo: string, status = 200) {
  return vi.fn<typeof globalThis.fetch>(async () => new Response(corpo, { status }))
}

/** Roda e, em TODOS os casos, confere que a linha não carrega nenhuma chave fictícia nem o `message` do Stripe. */
async function rodar(opcoes: { chave?: string; png?: Uint8Array; fetch: typeof globalThis.fetch }) {
  const resultado = await subirLogo({ chave: opcoes.chave ?? CHAVE, png: opcoes.png ?? PNG, fetch: opcoes.fetch })
  expect(resultado.linha).not.toContain('ficticia')
  expect(resultado.linha).not.toContain('contem')
  return resultado
}

describe('subirLogo (Contrato B da spec 2026-12-02)', () => {
  it.each([[''], ['rk_live_ficticia'], ['sk_live_ficticia'], ['pk_test_ficticia'], ['xsk_test_ficticia']])(
    'chave %j -> chave_recusada, sem rede',
    async (chave) => {
      const fetch = fetchQueResponde(JSON.stringify({ id: 'file_Ficticio123' }))
      expect(await rodar({ chave, fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: chave_recusada' })
      expect(fetch).not.toHaveBeenCalled()
    },
  )

  it.each<[string, Uint8Array]>([
    ['sem a assinatura PNG', new Uint8Array([1, 2, 3])],
    ['de 8 bytes zerados', new Uint8Array(8)],
    ['com 512.000 bytes', pngDeTamanho(512000)],
  ])('arquivo %s -> arquivo_invalido, sem rede', async (_nome, png) => {
    const fetch = fetchQueResponde(JSON.stringify({ id: 'file_Ficticio123' }))
    expect(await rodar({ png, fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: arquivo_invalido' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('arquivo com 511.999 bytes passa (o limite é < 512.000)', async () => {
    const fetch = fetchQueResponde(JSON.stringify({ id: 'file_Ficticio123' }))
    expect(await rodar({ png: pngDeTamanho(511999), fetch })).toEqual({ codigoSaida: 0, linha: 'STRIPE_LOGO_FILE=file_Ficticio123' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('fetch lança -> rede_falhou', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => {
      throw new Error(`falhou com ${CHAVE}`)
    })
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: rede_falhou' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('não-2xx com JSON -> stripe_falhou <status> <type>/<code>, nunca o message', async () => {
    const fetch = fetchQueResponde(JSON.stringify(ERRO_DO_STRIPE), 400)
    expect(await rodar({ fetch })).toEqual({
      codigoSaida: 1,
      linha: 'subir-logo: stripe_falhou 400 invalid_request_error/parameter_invalid',
    })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('não-2xx com type/code fora do formato -> "-" no lugar de cada um', async () => {
    const fetch = fetchQueResponde(JSON.stringify({ error: { type: 'tipo com espaço', code: 42, message: 'contem rk_test_ficticia' } }), 401)
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: stripe_falhou 401 -/-' })
  })

  it('não-2xx com corpo NÃO-JSON (HTML de proxy) -> stripe_falhou 502 -/-, sem ecoar o corpo', async () => {
    const fetch = fetchQueResponde('<html>erro</html>', 502)
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: stripe_falhou 502 -/-' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('2xx com corpo NÃO-JSON -> resposta_inesperada', async () => {
    const fetch = fetchQueResponde('ok')
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: resposta_inesperada' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('2xx com JSON sem id -> resposta_inesperada', async () => {
    const fetch = fetchQueResponde('{}')
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: resposta_inesperada' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('2xx com id fora do formato -> resposta_inesperada', async () => {
    const fetch = fetchQueResponde(JSON.stringify({ id: 'file_ab-c' }))
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 1, linha: 'subir-logo: resposta_inesperada' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('2xx com id válido -> STRIPE_LOGO_FILE=<id>; a requisição é a da spec', async () => {
    const fetch = fetchQueResponde(JSON.stringify({ id: 'file_Ficticio123', purpose: 'business_logo' }))
    expect(await rodar({ fetch })).toEqual({ codigoSaida: 0, linha: 'STRIPE_LOGO_FILE=file_Ficticio123' })
    expect(fetch).toHaveBeenCalledTimes(1)
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('https://files.stripe.com/v1/files')
    expect(init?.method).toBe('POST')
    expect(init?.headers).toEqual({ Authorization: 'Bearer rk_test_ficticia' })
    const corpo = init?.body as FormData
    expect([...corpo.keys()]).toEqual(['purpose', 'file'])
    expect(corpo.get('purpose')).toBe('business_logo')
    const arquivo = corpo.get('file') as File
    expect(arquivo.type).toBe('image/png')
    expect(arquivo.name).toBe('logo-checkout.png')
    expect(new Uint8Array(await arquivo.arrayBuffer())).toEqual(PNG)
  })
})
```

  O teste NÃO importa `'stripe'` e não faz rede (todo `fetch` é falso).

- [ ] **Passo 4.2: Vermelho.**

Run: `npx vitest run tests/server/subirLogo.test.ts`
Expected: FALHA na carga do arquivo (o módulo `../../scripts/marca/subirLogo` não existe). Copie a mensagem REAL.
Vermelho fraco (só falta o módulo): por isso a mutação do Passo 4.5 é obrigatória.

- [ ] **Passo 4.3: Criar `scripts/marca/subirLogo.ts`** (código provado no scratchpad, ver "Como este plano foi
  conferido"):

```ts
/** Upload do PNG do logo ao Stripe (`purpose: business_logo`). Sem o pacote `stripe` (guarda F15a): `fetch` direto. */

export interface OpcoesUpload {
  chave: string
  png: Uint8Array
  /** Injetado: os testes passam um falso; a entrada passa globalThis.fetch. */
  fetch: typeof globalThis.fetch
}

export interface ResultadoUpload {
  codigoSaida: 0 | 1
  /** A ÚNICA coisa que a entrada imprime. Nunca contém a chave nem o `message` do Stripe. */
  linha: string
}

const URL_DE_UPLOAD = 'https://files.stripe.com/v1/files'
const CHAVE_ACEITA = /^(sk|rk)_test_[A-Za-z0-9]+$/
const FORMATO_ID = /^file_[A-Za-z0-9]{1,200}$/
const ASSINATURA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const LIMITE_DE_BYTES = 512000

function falha(codigo: string): ResultadoUpload {
  return { codigoSaida: 1, linha: `subir-logo: ${codigo}` }
}

/** Só identificadores simples; qualquer outra coisa vira `-`. Nunca `message`. */
function campoSeguro(valor: unknown): string {
  return typeof valor === 'string' && /^[A-Za-z0-9_]{1,60}$/.test(valor) ? valor : '-'
}

/** Corpo como JSON, ou `null` se não for JSON (HTML de proxy, vazio, texto). O corpo nunca é ecoado. */
async function lerJson(resposta: Response): Promise<Record<string, unknown> | null> {
  try {
    const json: unknown = JSON.parse(await resposta.text())
    return typeof json === 'object' && json !== null ? (json as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export async function subirLogo({ chave, png, fetch }: OpcoesUpload): Promise<ResultadoUpload> {
  if (!CHAVE_ACEITA.test(chave)) return falha('chave_recusada')
  const ehPng = png.byteLength >= ASSINATURA_PNG.length && ASSINATURA_PNG.every((byte, i) => png[i] === byte)
  if (!ehPng || png.byteLength >= LIMITE_DE_BYTES) return falha('arquivo_invalido')
  const corpo = new FormData()
  corpo.append('purpose', 'business_logo')
  corpo.append('file', new Blob([png], { type: 'image/png' }), 'logo-checkout.png')
  let resposta: Response
  try {
    resposta = await fetch(URL_DE_UPLOAD, { method: 'POST', headers: { Authorization: `Bearer ${chave}` }, body: corpo })
  } catch {
    return falha('rede_falhou')
  }
  const json = await lerJson(resposta)
  if (!resposta.ok) {
    const erro = json !== null && typeof json.error === 'object' && json.error !== null ? (json.error as Record<string, unknown>) : {}
    return falha(`stripe_falhou ${resposta.status} ${campoSeguro(erro.type)}/${campoSeguro(erro.code)}`)
  }
  const id = json?.id
  if (typeof id !== 'string' || !FORMATO_ID.test(id)) return falha('resposta_inesperada')
  return { codigoSaida: 0, linha: `STRIPE_LOGO_FILE=${id}` }
}
```

- [ ] **Passo 4.4: Criar `scripts/marca/subir-logo-checkout.ts`** (entrada, ≤ 15 linhas, sem lógica; fica FORA do
  `tsc -b`, decisão 8 da spec; **o dev NÃO roda este arquivo**):

```ts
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
```

- [ ] **Passo 4.5: Verde, typecheck e mutação.**

Run: `npx vitest run tests/server/subirLogo.test.ts`
Expected: PASS — **17 testes**. Copie o resumo.

Run: `npx tsc -b`
Expected: exit 0 (`subirLogo.ts` entra pelo import do teste).

  Mutação (spec, teste 3): anote `git hash-object scripts/marca/subirLogo.ts` → H4. Na linha do `stripe_falhou`,
  troque o template por `` `stripe_falhou ${resposta.status} ${campoSeguro(erro.type)}/${campoSeguro(erro.code)} ${chave}` ``.
  Rode `npx vitest run tests/server/subirLogo.test.ts`. Esperado: **3 falhando** (os três casos `stripe_falhou`:
  400, 401 e 502), no assert `not.toContain('ficticia')`. Copie as falhas, reverta e confira
  `git hash-object scripts/marca/subirLogo.ts` = H4. Rode de novo: 17 verdes.

- [ ] **Passo 4.6: Registrar** arquivos criados (`tests/server/subirLogo.test.ts`, `scripts/marca/subirLogo.ts`,
  `scripts/marca/subir-logo-checkout.ts`), vermelho, verde, mutação e H4.

---

### Task 5: Imagem do logo — script de geração + PNG (teste 4 da spec)

**Files:**
- Create: `tests/server/logoCheckout.test.ts`
- Create: `scripts/marca/gerar-logo-checkout.mjs`
- Create (gerado): `design/marca/logo-checkout.png`

**Interfaces:**
- Consumes: `src/styles/tokens.css` (SÓ LEITURA).
- Produces: `design/marca/logo-checkout.png`, lido pela entrada da Task 4 (`subir-logo-checkout.ts`).

- [ ] **Passo 5.1: Escrever `tests/server/logoCheckout.test.ts`:**

```ts
// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(import.meta.dirname, '../..')
const ARQUIVO = path.join(RAIZ, 'design/marca/logo-checkout.png')

/** Lido dentro de cada teste: sem o arquivo, cada teste falha com ENOENT (em vez de o arquivo não ser coletado). */
const lerPng = () => readFileSync(ARQUIVO)

/** Concatena os dados dos chunks IDAT (o PNG começa com 8 bytes de assinatura; cada chunk = 4 tamanho + 4 tipo + dados + 4 CRC). */
function dadosIdat(png: Buffer): Buffer {
  const partes: Buffer[] = []
  let pos = 8
  while (pos + 8 <= png.length) {
    const tamanho = png.readUInt32BE(pos)
    const tipo = png.toString('latin1', pos + 4, pos + 8)
    if (tipo === 'IDAT') partes.push(png.subarray(pos + 8, pos + 8 + tamanho))
    if (tipo === 'IEND') break
    pos += 12 + tamanho
  }
  return Buffer.concat(partes)
}

describe('design/marca/logo-checkout.png (requisitos do Stripe e da spec 2026-12-02)', () => {
  it('começa com a assinatura PNG e o primeiro chunk é IHDR', () => {
    const png = lerPng()
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    expect(png.toString('latin1', 12, 16)).toBe('IHDR')
  })

  it('largura e altura de pelo menos 128 px', () => {
    const png = lerPng()
    expect(png.readUInt32BE(16)).toBeGreaterThanOrEqual(128)
    expect(png.readUInt32BE(20)).toBeGreaterThanOrEqual(128)
  })

  it('profundidade 8 e tipo de cor 6 (RGBA)', () => {
    const png = lerPng()
    expect(png[24]).toBe(8)
    expect(png[25]).toBe(6)
  })

  it('menor que 512.000 bytes', () => {
    expect(lerPng().length).toBeLessThan(512000)
  })

  it('pixel (0,0) transparente (alfa 0)', () => {
    const png = lerPng()
    // Pré-condição: só com RGBA de 8 bits o byte de índice 4 é o alfa do 1º pixel (1 de filtro + R, G, B).
    expect(png[24]).toBe(8)
    expect(png[25]).toBe(6)
    // No 1º pixel da 1ª linha nenhum filtro PNG tem vizinho: o byte filtrado é o próprio valor.
    expect(inflateSync(dadosIdat(png))[4]).toBe(0)
  })
})
```

- [ ] **Passo 5.2: Vermelho.**

Run: `npx vitest run tests/server/logoCheckout.test.ts`
Expected: **5 falhando**, todos com `ENOENT` (o PNG ainda não existe). Copie uma das mensagens.

- [ ] **Passo 5.3: Criar `scripts/marca/gerar-logo-checkout.mjs`** (Contrato A; código provado no scratchpad).
  Todo o CSS é `var(--token)`; o único valor cru é `ESCALA = 3`:

```js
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
```

- [ ] **Passo 5.4: Gerar o PNG e ver o verde.**

Run: `node scripts/marca/gerar-logo-checkout.mjs`
Expected: exit 0 e a linha `design\marca\logo-checkout.png 1368x192 25443 bytes` (ou equivalente: largura ~1.370 e
altura 192 são o esperado pela spec; tamanho em bytes pode variar com a versão da fonte). Sem internet o script sai
com `gerar-logo: fonte_nao_carregou` (ou erro de rede) e exit 1: isso é o comportamento certo, não contorne.
Anote `git hash-object design/marca/logo-checkout.png` → HP e `git hash-object scripts/marca/gerar-logo-checkout.mjs` → HG.

Run: `npx vitest run tests/server/logoCheckout.test.ts`
Expected: PASS — **5 testes**. Copie o resumo.

  Abra o PNG (ferramenta de leitura de imagem) e descreva no relatório: texto "Pizzaria Dona Massa" numa linha,
  serifa Young Serif, escuro, fundo transparente, sem corte.

- [ ] **Passo 5.5: Mutações (spec, teste 4) + caminhos de falha do script (Contrato A, 7).** Para cada uma:
  aplique em `scripts/marca/gerar-logo-checkout.mjs`, rode `node scripts/marca/gerar-logo-checkout.mjs` e (quando
  indicado) `npx vitest run tests/server/logoCheckout.test.ts`, copie as saídas, reverta e confira
  `git hash-object scripts/marca/gerar-logo-checkout.mjs` = HG.
  - (i) apague a linha `<style>${ESTILO_DA_PAGINA}</style>` do template `html`. Esperado: o script grava (exit 0);
    o teste falha em **"profundidade 8 e tipo de cor 6 (RGBA)"** (recebido `2`) e em "pixel (0,0) transparente" na
    PRÉ-CONDIÇÃO (`png[25]`, recebido `2`), não no alfa.
  - (ii) com o fundo transparente de volta, acrescente ao `#marca` em `ESTILO_DA_MARCA`, logo antes do `}` final,
    `border-left: var(--sp-4) solid var(--text-title);`. Esperado: tipo de cor 6 passa; falha só
    **"pixel (0,0) transparente"** no alfa (recebido `255`).
  - (iii) caminho de falha da fonte: troque `const tokens = await readFile(TOKENS, 'utf8')` por
    `const tokens = (await readFile(TOKENS, 'utf8')).replace(/^@import .*$/m, '')`. Esperado: saída
    `gerar-logo: fonte_nao_carregou`, exit 1, e o PNG NÃO é regravado (anote o hash do PNG antes e depois desta
    mutação: iguais).
  - (iv) caminho de falha da cor: troque `color: var(--text-title)` por `color: var(--text-titulo-inexistente)`.
    Esperado: `gerar-logo: cor_nao_resolveu`, exit 1, PNG não regravado (hash igual antes/depois).
  Depois das quatro, com o script = HG, rode `node scripts/marca/gerar-logo-checkout.mjs` de novo e confira
  `git hash-object design/marca/logo-checkout.png` = HP (no scratchpad a geração foi determinística). Se o hash
  diferir, reporte; vale o PNG regerado pelo script revertido, desde que o teste 4 passe. Rode
  `npx vitest run tests/server/logoCheckout.test.ts`: 5 verdes. Se alguma mutação NÃO der o resultado esperado:
  PARE e reporte.

- [ ] **Passo 5.6: Registrar** arquivos criados (`tests/server/logoCheckout.test.ts`,
  `scripts/marca/gerar-logo-checkout.mjs`, `design/marca/logo-checkout.png`), vermelho, verde, dimensões, as 4
  mutações, HG conferido e HP final.

---

### Task 6: Verificação do dev, estado DEPOIS e assinatura

- [ ] **Passo 6.1: Testes focados + typecheck + lint focado.**

Run: `npx vitest run tests/server`
Expected: PASS — **10 arquivos, 207 testes** (170 + 14 da Task 1 + 1 da Task 2 + 17 da Task 4 + 5 da Task 5).
Copie a linha `Test Files ... Tests ...`. Se o número divergir, explique (não ajuste teste para bater).

Run: `npx tsc -b`
Expected: exit 0, sem saída.

Run: `npx oxlint scripts/marca server/gatewayStripe.ts server/app.ts tests/server`
Expected: sem saída e exit 0 (o oxlint 1.74 não imprime nada sem diagnóstico; aviso, se houver, copiado e explicado). O dev NÃO roda `npm run gate` nem o E2E.

- [ ] **Passo 6.2: Valor cru e importações (checklist 7 e 8).**

```bash
cd "/c/AI-Projects/Conquest One/pizzaria-dona-massa"
grep -nE "[0-9]+(px|s)\b|#[0-9A-Fa-f]{3,8}\b|rgb" scripts/marca/gerar-logo-checkout.mjs
grep -nE "ESCALA|deviceScaleFactor" scripts/marca/gerar-logo-checkout.mjs
grep -rnE "from ['\"]stripe['\"]|import\(['\"]stripe" scripts/marca tests/server/subirLogo.test.ts tests/server/logoCheckout.test.ts
```

Expected: 1o grep **sem saída** (os comentários escrevem "64 px" com espaço); 2o grep mostra exatamente 2 linhas,
`const ESCALA = 3` e `deviceScaleFactor: ESCALA` (conferido na cópia provada); 3o grep **sem saída**. Copie as saídas.

- [ ] **Passo 6.3: Guarda.** Run: `npx vitest run tests/server/guardas.test.ts` → PASS (já incluído no 6.1;
  cite o resultado dele).

- [ ] **Passo 6.4: Estado DEPOIS e lista exata.**

```bash
cd "/c/AI-Projects/Conquest One/pizzaria-dona-massa"
git status --short --untracked-files=all | wc -l
git status --short --untracked-files=all
for f in server/*.ts tests/server/*.ts scripts/*.mjs scripts/marca/* design/marca/* .env.example; do [ -f "$f" ] && echo "$(git hash-object "$f")  $f"; done
```

  Copie as três saídas sob "Estado DEPOIS" e compare com o ANTES (Passo 0.1). Esperado:
  - status: as linhas de antes + **6 novas** — `?? design/marca/logo-checkout.png`,
    `?? scripts/marca/gerar-logo-checkout.mjs`, `?? scripts/marca/subir-logo-checkout.ts`,
    `?? scripts/marca/subirLogo.ts`, `?? tests/server/logoCheckout.test.ts`, `?? tests/server/subirLogo.test.ts`
    (64 → **70**). `.env.example` e a spec já eram `??`: não mudam a contagem;
  - hashes: **22 linhas**; mudam SÓ `server/app.ts`, `server/gatewayStripe.ts`, `tests/server/app.test.ts`,
    `tests/server/gatewayStripe.test.ts`, `tests/server/guardas.test.ts` e `.env.example`; aparecem as 6 linhas
    novas; os outros 10 hashes (`server/entradaNode.ts`, `server/gateway.ts`, `server/pedidos.ts`,
    `server/pluginPagamento.ts`, `tests/server/entradaNode.test.ts`, `tests/server/gatewayStripe.padrao.test.ts`,
    `tests/server/marcaCheckout.test.ts`, `tests/server/pedidos.test.ts`, `tests/server/pluginPagamento.test.ts`,
    `scripts/screenshot.mjs`) ficam IDÊNTICOS.
  Qualquer outra diferença = reporte e explique. Liste no relatório EXATAMENTE os 12 arquivos criados/alterados.

- [ ] **Passo 6.5: Assinatura do dev.** Acrescente ao FIM da tabela `## Assinaturas do pipeline` da spec (sem
  sobrescrever linha nenhuma; exceção das restrições globais):
  `| dev | AAAA-MM-DD | <12 arquivos tocados, .env.example com autorizacao P-2>; vermelho: <resumo 1.2/2.2/3.2/4.2/5.2>; verde: tests/server <N arquivos/N testes>; mutacoes: gateway (i)(ii)(iii), subirLogo (chave na linha), PNG (i) tipo de cor (ii) alfa (iii) fonte (iv) cor, todas revertidas (hash); estado antes/depois: +6 untracked, 6 hashes mudados, 10 identicos; tsc exit 0; oxlint 0 erro; PNG <LxA> | - |`

---

### Task 7: Gate e verificação manual no sandbox (SESSÃO PRINCIPAL, não o dev)

Depois de testador (`confirma`) e revisor (PR) (`aprova`) sobre o mesmo estado dos 12 arquivos.

- [ ] **Passo 7.1: Gate.** A sessão principal roda `npm run gate` (test + lint + typecheck + e2e). Esperado: verde
  (o E2E roda em modo `e2e`, que ignora `env`, F10/F11). Evidência fresca no relatório da sessão.

- [ ] **Passo 7.2: PNG a olho** (pré-requisito da spec): abrir `design/marca/logo-checkout.png` e conferir texto
  "Pizzaria Dona Massa" em Young Serif, escuro, fundo transparente, sem corte.

- [ ] **Passo 7.3: Fumaça da entrada, SEM rede** (opcional, recomendado antes do usuário):
  `env -u STRIPE_SECRET_KEY node scripts/marca/subir-logo-checkout.ts` → esperado `subir-logo: chave_recusada`,
  exit 1 (a chave é recusada antes de qualquer `fetch`; prova que a entrada carrega e importa `./subirLogo.ts`).
  Nunca rodar com `--env-file=.env` pelo agente.

- [ ] **Passo 7.4: Upload (O USUÁRIO).** ANTES deste passo, a sessão principal avisa o usuário de que **os pedidos
  em memória zeram**: o Vite reinicia o servidor sozinho assim que o `.env` é salvo (F12). O usuário roda `node --env-file=.env scripts/marca/subir-logo-checkout.ts`
  e cola a linha `STRIPE_LOGO_FILE=file_...` no `.env`. O agente não edita, não lê e não imprime o `.env`, e não
  copia o ID para nenhum arquivo.

- [ ] **Passo 7.5: Reiniciar o `npm run dev` (porta 3100).** O contexto da API, com o gateway, é criado uma vez e
  guardado (`server/pluginPagamento.ts:15-16,44-48`): sem reinício, a sessão sai com o código e o `.env` antigos.
  O Vite reinicia sozinho ao ver o `.env` mudar (F12), mas o reinício manual é a prova determinística. Quem
  reinicia é a **sessão principal** (dona do processo da 3100), com o aviso de pedidos zerados já dado no 7.4, e
  registra "por quem" (spec, critério de fechamento, passo 2). O `stripe listen` não reinicia. Conferir que o dev server voltou na 3100 (`strictPort`) antes de seguir.

- [ ] **Passo 7.6: Verificação** (spec, "Verificação manual no sandbox", passo 3). Pedido com dados FICTÍCIOS
  (CPF `123.456.789-09` se usado; cartão de teste da doc do Stripe), "Confirmar pedido", e na página do Stripe:
  1. logo no topo da coluna do resumo, legível, sem corte;
  2. o nome "Pizzaria Dona Massa" em texto aparece também? (sim/não);
  3. cores, fonte Lato e cantos da 3.1 inalterados;
  4. favicon (o que aparece; esperado: o do Dashboard);
  5. pagar e chegar em "Pedido confirmado".
  Opcional: `stripe checkout sessions retrieve <id>` filtrado para `branding_settings` (ex.:
  `stripe checkout sessions retrieve <id> | ConvertFrom-Json | % branding_settings`), ou omitir; a saída NÃO vai
  para o repo.

- [ ] **Passo 7.7: Registro na spec.** Logo ANTES de `## Assinaturas do pipeline`, a seção
  `## Resultado da verificação manual` com data e um resultado por item (`ok` / `diverge: <o que se viu>`):
  passo 1 (upload: saída 0 e uma linha impressa, ou a linha de erro fixa), passo 2 (reinício, por quem), itens
  3.1-3.5, e a resposta observada para as "Afirmações que NÃO verifiquei" 1, 2, 3, 4, 6 e 8 (a 8 pode ficar "não
  verificada" se o `.env` seguir com `sk_test_`, dito assim). **Sem IDs reais:** escrever
  `STRIPE_LOGO_FILE=file_<omitido>` e "sessão `<omitida>`"; nunca `file_...`, `cs_...` nem chave. Prints fora do repo.
  - Item 3.1 ou 3.2 com `diverge` → volta para a spec (decisão do PO), não para o dev.
  - **API recusou o logo** (upload ou sessão): registrar só `type/code`; apagar a linha `STRIPE_LOGO_FILE` do
    `.env` (o usuário) e reiniciar o dev server volta ao estado da 3.1 sem rodada de dev; T4 vira `adia` com o
    motivo.

---

### Task 8: Fechamento e continuidade M-4 (SESSÃO PRINCIPAL)

- [ ] **Passo 8.1:** só com a Task 7 registrada e a tabela de assinaturas completa, sem `bloqueia`/`refuta` em
  aberto, a spec passa a `<!-- pipeline: fechado -->`.
- [ ] **Passo 8.2 (decisão 9 da spec):** em `docs/constitution.md` (caminho compartilhado; a sessão principal edita),
  tabela "Stack e comandos": acrescentar `node scripts/marca/gerar-logo-checkout.mjs` (gera o PNG; precisa de
  internet) e `node --env-file=.env scripts/marca/subir-logo-checkout.ts` (o usuário; sobe o PNG e imprime
  `STRIPE_LOGO_FILE=...`), e a variável opcional `STRIPE_LOGO_FILE` na seção de Confidencialidade/`.env`; no "Log de
  decisões", uma entrada D12 da feature 3.2 com a evidência do gate e da verificação manual (sem IDs).
- [ ] **Passo 8.3:** `AI_HANDOFF.md` com os mesmos dois comandos e a variável.
- [ ] **Passo 8.4 (M-5 g, pergunta para a sessão principal decidir):** são CLASSE, candidatas a
  `docs/patterns/pipeline-de-papeis.md` ou `docs/fatos.md`? (a) o par `git hash-object A B | paste - <(ls A B)`
  pareia errado com globs fora de ordem alfabética (achado do planejador nesta rodada; o laço `for` do Passo 0.1
  é a forma certa); (b) o Chromium grava PNG RGB, sem alfa, quando há fundo pintado, mesmo com `omitBackground`
  (achado do revisor-spec). O planejador não edita esses caminhos.

---

## Self-review do planejador (checklist da `writing-plans`)

1. **Cobertura da spec:** T1/T2 + Contrato A + decisões 1-2 + inventário 1-5 → Task 5 (CSS só com tokens, ESCALA 3
   único cru, falha sem fonte/cor sem gravar). T3 + Contrato B + decisão 3 (upload por script, sem pacote
   `stripe`) → Task 4. T4 + Contrato C + decisão 3 (ausente/inválido sem logo, log único, nunca `icon`) → Tasks 1-2.
   C-1..C-4 → nada a implementar; C-4 nas restrições (sem `package.json`). Testes 1-5 → Passos 1.1, 2.1, 4.1, 5.1,
   3.1, com o vermelho esperado e as mutações exigidas (1: i/ii/iii; 3: chave na linha; 4: i/ii) + 2 de caminho de
   falha do Contrato A, 7. Teste 6 (nada mais muda) → Passo 6.1 (`tests/server` inteiro) + gate da Task 7.
   Confidencialidade → restrições globais, `rodar()` do teste 3, guarda de dado pessoal no caso com logo, Passo
   7.7 sem IDs. Verificação manual e critério de fechamento → Task 7. Decisão 7 (`.env.example`, P-2) → Task 3 com
   autorização literal. Decisão 8 (entrada fora do `tsc`) → Passo 4.4 + `oxlint` no 6.1. Decisão 9 (M-4) → Task 8.
2. **Placeholders:** nenhum TBD; os `<...>` são campos que o dev/sessão preenchem com saída real (6.5, 7.7) e os
   IDs omitidos por regra da spec.
3. **Consistência:** `marcaDoCheckout`, `FORMATO_ID_LOGO`, `idLogo`, `ConfigGatewayStripe.idLogo`, `subirLogo`,
   `OpcoesUpload`, `ResultadoUpload`, `logo-checkout.png`, `[pagamento] logo_ignorado`, `subir-logo: <código>` iguais
   em todas as tasks; contagens 14 + 1 + 17 + 5 = 37 testes novos → 170 + 37 = 207.
4. **Checklist do brief (`docs/patterns/pipeline-de-papeis.md`):** vermelho real (1.2, 2.2, 3.2, 4.2, 5.2 + mutações);
   dado pessoal (1.1, `afterEach` de `app.test.ts`, restrições); regra de negócio em `src/domain` — n/a (nada de
   preço/frete/CPF); tokens/`ui` — o CSS do script é só token (6.2); tela com mockup — n/a (sem tela; imagem sem
   mockup, regra F1); `npx tsc -b` (1.4, 2.4, 4.5, 6.1); valor cru só da lista fechada (`ESCALA`, 6.2); match exato
   em E2E — n/a; mockup por cópia local — n/a.
