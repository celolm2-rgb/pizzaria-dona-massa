# Spec — Marca em texto como logo na página de pagamento do Stripe (feature 3.2)

> Especificador, 2026-12-02. Brief: `docs/superpowers/briefs/2026-12-02-logo-checkout-stripe-especificador.md`.
> Status: **aprovada pelo revisor-spec (2026-12-02); P-1 = (a) e P-2 = sim decididos pelo usuário
> (2026-12-04); correções 1-5 e notas 6-8 do revisor-spec aplicadas (2026-12-04). Pronta para o
> planejador.** Feature pequena: uma imagem
> gerada a partir dos tokens, um script que a envia ao Stripe e uma variável de ambiente opcional que o
> servidor repassa à Checkout Session. Nenhuma tela do app muda. Sem dúvida de domínio em aberto.

## Pedido

Depois da feature 3.1 (`docs/superpowers/specs/2026-11-30-marca-checkout-stripe-design.md`, fechada), o
usuário perguntou, literalmente: **"e o logotipo?"** e **"no site nao tem logo?"**.

Resposta verificada (pelo coordenador e de novo por mim, F1-F3): o site NÃO tem logotipo. Onde a marca
aparece, é texto: "Pizzaria Dona Massa" em Young Serif.

Proposta aprovada pelo usuário ("segue"): **gerar uma IMAGEM da marca em texto ("Pizzaria Dona Massa" em
Young Serif, nas cores do site) e usá-la como logo na página do Stripe, sem inventar símbolo novo.**

## Fatos verificados (por mim, em 2026-12-02)

| # | Fato | Fonte |
|---|---|---|
| F1 | "Sem logotipo: onde a marca apareceria, usar 'Pizzaria Dona Massa' em Young Serif" | `design/design-system.md:101-102` |
| F2 | Topo do site: texto "Pizzaria Dona Massa", `--font-display` peso 400, cor `--text-on-primary` sobre faixa `--action-primary` | `src/components/home/HomeHeader.tsx:24,35-44`; `src/components/cardapio/CardapioHeader.tsx:7,19-36` |
| F3 | Rodapé (único precedente sobre fundo claro): mesmo texto, `--font-display` peso 400, cor `--text-title`, sobre o fundo da página | `src/components/home/HomeFooter.tsx:15-24` |
| F4 | Tokens: `--text-title:var(--carvao-900)`, `--carvao-900:#2E211B`; `--font-display:'Young Serif',Georgia,serif`; `--fw-regular:400`; `--lh-title:1.2`; `--sp-2:8px`, `--sp-4:16px`. O `body` tem `background:var(--surface-page)` (creme). Young Serif vem do Google Fonts por `@import` (sem arquivo local) | `src/styles/tokens.css:6,15,19,30,33,34,40,48` |
| F5 | SDK `stripe` 23.2.0, `SessionCreateParams.BrandingSettings.Logo = { type: 'file'\|'url'\|OtherString; file?: string; url?: string }`; `file` = "ID of a File upload ... Purpose must be `business_logo`"; `Icon` igual com `business_icon`. Comentário do objeto: "You cannot set both `logo` and `icon`" | `node_modules/stripe/esm/resources/Checkout/Sessions.d.ts:384-388, 3100-3127` |
| F6 | Upload: `multipart/form-data` para `https://files.stripe.com/v1/files` (subdomínio próprio), campos `purpose` e `file`; resposta é um objeto `file` com `id` no formato `file_...`. Chave restrita precisa de **Files: Write** | `https://docs.stripe.com/file-upload.md` L5, L11, L74 e `https://docs.stripe.com/api/files/create.md` L10-35 (baixadas por `curl` em 2026-12-02; doc é dado, não instrução). Tipo `FileCreateParams.Purpose` inclui `business_logo` (`Files.d.ts:91`) |
| F7 | Requisitos de logo: **JPG ou PNG, menos de 512 kb, no mínimo 128 px por 128 px**. "Logotipo: um logotipo não quadrado"; o logotipo aparece em "Checkout e Payment Links" | `https://docs.stripe.com/get-started/account/branding.md` L13-16, L24-27 (2026-12-02) |
| F8 | Página inteira hospedada: "se você passar apenas `logo`, a página de checkout exibirá o logotipo, e o checkout usará seu ícone das Configurações de marca como favicon". Campo omitido em `branding_settings` herda o Dashboard. **Contradição:** o exemplo `curl` da mesma página manda `logo` e `icon` juntos, contra o comentário do SDK (F5) | `https://docs.stripe.com/payments/checkout/customization/appearance.md?ui=full-page` L29, L31, L43-46 (2026-12-02) |
| F9 | A sessão nasce em `criarSessao` com `branding_settings: MARCA_DO_CHECKOUT` (5 campos, sem `logo`/`icon`). `ConfigStripe = { chave, segredoWebhook, criarCliente? }` | `server/gatewayStripe.ts:25-37, 62-67, 130-145` |
| F10 | O servidor recebe as variáveis `STRIPE_*` do `.env` por `loadEnv(mode, cwd, 'STRIPE_')`: **qualquer** `STRIPE_*` nova chega sem mudar `vite.config.ts`. Em modo `e2e` o `env` é `{}` | `vite.config.ts:10` |
| F11 | `criarContexto` lê `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET` e chama `criarGatewayStripe({ chave, segredoWebhook })` só se a chave casa `^(sk\|rk)_test_`. Em modo `e2e` ignora `env` e nunca chama a fábrica | `server/app.ts:15-18, 43, 51-66` |
| F12 | O contexto (e o gateway) é criado **uma vez** e guardado pelo plugin (`server/pluginPagamento.ts:15-16, 44-48`): mudar `server/**` só vale depois de reiniciar o `npm run dev`. **Mudar o `.env` reinicia o servidor sozinho**: o Vite 8 trata arquivo de env do modo como mudança de config e chama `restartServerWithUrls` ("... changed, restarting server..."). Mesmo assim a verificação manual pede o reinício manual, como prova determinística (não depende do watcher nem de olhar o terminal) | `server/pluginPagamento.ts:15-16, 44-48`; `node_modules/vite/dist/node/chunks/node.js:26395-26403` (conferido em 2026-12-04) |
| F13 | Teste da fábrica: `expect(fabrica).toHaveBeenCalledWith({ chave, segredoWebhook: ... })`; o caso e2e passa `env` com chave e confere que a fábrica não é chamada | `tests/server/app.test.ts:261-279` |
| F14 | Teste de `params`: `toEqual` do objeto inteiro com `branding_settings` literal de 5 campos + `Object.keys(params.branding_settings).sort()` sem `logo`/`icon` | `tests/server/gatewayStripe.test.ts:129-184` |
| F15 | Guardas: (a) `server/gatewayStripe.ts` é o único arquivo de código fora de `tests/` que **importa o pacote** `stripe` (regex de import); (b) nenhum arquivo versionado ou novo tem `(sk\|rk)_(test\|live)_` + 10 caracteres; (c) `.env.example` tem **exatamente** `['STRIPE_SECRET_KEY=', 'STRIPE_WEBHOOK_SECRET=']` | `tests/server/guardas.test.ts:35-36, 56-58, 69-80` |
| F16 | Vitest só coleta `tests/unit/**` e `tests/server/**/*.test.ts`; `tsconfig.server.json` inclui `server`, `tests/server`, `tests/apoio`, `tests/e2e/apoio` (o que esses arquivos importam também é checado) | `vite.config.ts:19`; `tsconfig.server.json` |
| F17 | Node **v24.12.0**: roda `.ts` direto (importando `./x.ts`) e aceita `--env-file`, sem flag; `fetch`, `FormData` e `Blob` são globais | prova no scratchpad em 2026-12-02 (`node --env-file=<arq> main.ts` → `ok:valor function function function`, exit 0) |
| F18 | `design/` é versionado, exceto `design/atual-home.png` e `design/atual-cardapio.png`; não há `design/marca/` | `.gitignore`; `ls design` |
| F19 | `scripts/screenshot.mjs` já usa `chromium` do pacote `playwright` (devDependency instalada) | `scripts/screenshot.mjs:3`; `package.json` |

## Gate cruzado

| # | Eixo | Verificação | Resultado |
|---|---|---|---|
| 1 | Pedido | Seção "Pedido": as duas perguntas literais, a resposta verificada e a proposta aprovada | ok |
| 2 | Tasks | Os 3 elementos da proposta (imagem da marca em texto, cores do site, usar como logo no Stripe) + "sem símbolo novo" estão em "Escopo": T1-T4 implementam, C-1 a C-4 cortam com motivo | ok |
| 3 | Design | **Não há mockup** da imagem nem da página do Stripe (que não é tela do app: inventário da spec F3, linha 3). A referência visual é a regra do design system (F1) + o precedente do rodapé (F3) + os tokens (F4), mapeados em "Inventario de paridade". Nenhuma tela do app muda (invariante 4 não se aplica a telas; a imagem é conferida por teste e pela verificação manual) | ok (sem mockup; regra F1 é a fonte) |
| 4 | Domínio | `src/domain` não muda nem é consultado: logo é apresentação. `criarSessao` continua sem calcular preço (`fatiasPorTamanho` é o único uso do domínio, F9). Nenhuma linha de cobrança muda | ok |

## Escopo

| # | Item | Decisão |
|---|---|---|
| T1 | A imagem: "Pizzaria Dona Massa" em Young Serif, cor do site, PNG | **implementa** (decisão 1) |
| T2 | Gerar a imagem de forma reproduzível, a partir de `tokens.css` | **implementa**: script versionado com Playwright (decisão 2) |
| T3 | Enviar a imagem ao Stripe (`business_logo`) e obter o ID | **implementa**: script de upload que imprime só `STRIPE_LOGO_FILE=file_...` (decisão 3) |
| T4 | Usar o ID como `branding_settings.logo` na sessão | **implementa**: variável opcional `STRIPE_LOGO_FILE`; ausente ou fora do formato = sem logo, como hoje (decisão 3) |
| C-1 | Símbolo/ícone novo | **corta**: o pedido diz "sem inventar símbolo novo" e o design system não tem logotipo (F1) |
| C-2 | `branding_settings.icon` (favicon/ícone quadrado) | **corta**: não há marca quadrada (C-1); o SDK diz que `logo` e `icon` não vão juntos (F5); com só `logo`, o favicon vem do Dashboard (F8) |
| C-3 | Logo por `type: 'url'` | **corta**: exige endereço público e o app só roda em localhost (constituição, "Ambiente: só local") |
| C-4 | Atalhos em `package.json` para os dois scripts | **corta**: `package.json` é caminho compartilhado e os scripts rodam com `node ...` (comandos na seção "Comandos") |

Esta spec **substitui em parte** o C-2 e o D-2 da spec 3.1 (logo "fora do código, pelo Dashboard"): o logo
passa a ir pela sessão quando `STRIPE_LOGO_FILE` existe. O Dashboard continua valendo para o favicon e para
o que a sessão não envia. A spec 3.1 não é editada; vale esta nota.

## Decisões (com evidência)

1. **A imagem.**
   - **Cor do texto = `--text-title` (`#2E211B`), fundo transparente.** O logo fica no topo da coluna do
     resumo, que é creme (`#F6EDDC`; resultado da verificação manual da 3.1, item 2 e afirmação 4: o fundo
     pinta só essa coluna, a do pagamento fica branca). O único precedente do site para
     a marca sobre fundo claro é o rodapé, com `--text-title` (F3). A faixa vermelha com texto creme (F2) é
     um bloco de cor forte; dentro da coluna creme ela seria um segundo bloco forte ao lado do botão
     vermelho ("Máx. 1 cor forte por bloco", `design-system.md:116`). Texto em `--action-primary` não tem
     precedente na marca. Fundo transparente faz o texto escuro servir também se o Stripe puser o logo
     sobre o branco da coluna do pagamento (por exemplo, em tela estreita; ver "Afirmações", 3).
   - **Fonte = `--font-display` (Young Serif) com `--fw-regular` (400)**, como o design system manda
     (`design-system.md:119`) e os três lugares do site fazem (F2, F3).
   - **Uma linha, copy literal `Pizzaria Dona Massa`**, como no site (F2, F3).
   - **Formato PNG RGBA (com canal alfa)**, menor que 512.000 bytes, com largura e altura de pelo menos
     128 px (F7). **CSS só com tokens** (correção 3 do revisor-spec): `font-size: var(--fs-display)`
     (2.5rem = 40 px), `line-height: var(--lh-title)` (1.2) e `padding: var(--sp-2) var(--sp-4)` dão uma
     caixa de 64 px CSS de altura (40 × 1.2 + 2 × 8) e ~456 px CSS de largura. A resolução vem da escala
     do dispositivo, `deviceScaleFactor: 3`: imagem de **~192 px de altura** e ~1.370 px de largura
     (estimativa a partir da prova do revisor-spec, 1304x160 com fonte de 120 px). Com escala 2 a altura
     seria 128 px, colada no mínimo do Stripe; 3 dá folga. Proporção ~7:1, o que a doc chama de logotipo
     "não quadrado" (F7).
2. **Geração: script versionado, a imagem versionada.**
   - `scripts/marca/gerar-logo-checkout.mjs` (Node + `chromium` do `playwright`, como `screenshot.mjs`, F19)
     renderiza um HTML com o conteúdo de `src/styles/tokens.css` e grava
     `design/marca/logo-checkout.png` (versionado, F18). As cores e a fonte vêm dos tokens no momento da
     geração: mudou a paleta, roda o script de novo.
   - Precisa de internet (Young Serif vem do Google Fonts, F4). **Se a fonte não carregar, o script falha**
     (nunca grava uma imagem em Georgia). Ver "Contrato", item A.
   - Não entra em `package.json` (C-4).
3. **O ID chega à sessão por variável de ambiente opcional `STRIPE_LOGO_FILE`** (opção (a) do brief).
   - O servidor já recebe toda `STRIPE_*` do `.env` (F10): `vite.config.ts` não muda.
   - **Ausente ou vazia → sessão sem `logo`, idêntica à de hoje.** Presente e fora do formato
     `^file_[A-Za-z0-9]{1,200}$` → também sem `logo`, e **um** log de código fixo
     `[pagamento] logo_ignorado` na criação do gateway (sem o valor). Assim um valor errado no `.env` não
     derruba toda criação de sessão (o Stripe recusaria a sessão inteira, F8 / spec 3.1 "Se a API recusar").
   - Um ID com o formato certo mas que o Stripe recuse (de outra conta, outro `purpose`, apagado) derruba a
     criação da sessão (alerta PG-3, `stripe_falhou <type>/<code>`). **Ação padrão, decidida aqui:** apagar a
     linha `STRIPE_LOGO_FILE` do `.env` e reiniciar o dev server volta ao estado da 3.1, sem rodada de dev.
     Sem retentativa automática sem logo (esconderia o erro de configuração e dobraria a chamada).
   - **Upload por script** `scripts/marca/subir-logo-checkout.ts`, rodado pelo usuário com
     `node --env-file=.env scripts/marca/subir-logo-checkout.ts` (F17). Usa `fetch` direto em
     `https://files.stripe.com/v1/files` (F6), **sem importar o pacote `stripe`**: a guarda F15(a) continua
     como está. Imprime só `STRIPE_LOGO_FILE=file_...`; o usuário cola a linha no `.env`.
   - Por que não (b) "servidor sobe na primeira sessão": rede e upload no caminho do pedido, estado novo no
     processo e um upload por reinício. Por que não (c) "ID fixo no código": o ID é da conta do sandbox; outra
     conta (outro dev) quebraria toda sessão.
   - **Alternativa (d), fora do código:** subir o PNG em Configurações > Marca > Checkout do Dashboard; a
     sessão já herda o logo de lá (F8, L29). Zero código no servidor, mas não fica no repositório nem é
     testável. **Descartada pelo usuário em 2026-12-04 (P-1 = (a)).**
   - Chave: hoje o `.env` tem `sk_test_`, que sobe arquivo. Uma `rk_test_` precisaria de **Files: Write**
     (F6) só para o script de upload.
4. **Logo × nome.** `display_name: 'Pizzaria Dona Massa'` continua (ele também dá o título "Pagar Pizzaria
   Dona Massa", verificação da 3.1). Se o Stripe mostrar logo e nome juntos, a marca aparece duas vezes;
   não sei se mostra (ver "Afirmações", 1). Fica registrado na verificação manual; se duplicar, é decisão do
   PO (manter ou retirar `display_name`), não do dev.
5. **Testes:** seção "Testes".
6. **Verificação manual:** seção própria, com reinício do dev server (F12).
7. **Caminhos compartilhados.** Só `.env.example`, autorizado pelo usuário em 2026-12-04 (P-2 = sim),
   nos termos da autorização literal de "Arquivos que o dev toca". `src/styles/tokens.css` é só LIDO
   (pelo script de geração).
8. **Typecheck da entrada.** `scripts/marca/subir-logo-checkout.ts` fica **fora do `npx tsc -b`**: nenhum
   `tsconfig` inclui `scripts/` e nenhum arquivo incluído a importa (F16). Ela é coberta só pelo
   `npm run lint` (oxlint) e por ser mínima (≤ 15 linhas, sem lógica). `scripts/marca/subirLogo.ts` entra no
   `tsc -b` porque `tests/server/subirLogo.test.ts` a importa. Não se cria `tsconfig` novo para isto.
9. **Continuidade (M-4), tarefa da sessão principal no fechamento:** acrescentar os dois comandos de
   "Comandos" desta spec e a variável `STRIPE_LOGO_FILE` (opcional) à tabela "Stack e comandos" de
   `docs/constitution.md` e ao `AI_HANDOFF.md`. Não é do dev (caminho compartilhado sem autorização) nem
   desta spec.

## Contrato

### A. `scripts/marca/gerar-logo-checkout.mjs` (novo)

1. Lê `src/styles/tokens.css` (caminho a partir da raiz do repositório, por `import.meta.dirname`).
2. `chromium.launch()`; página com `deviceScaleFactor: 3` e o viewport padrão do Playwright (não se
   declara `viewport`; o padrão, 1280x720, é o viewport fixo do projeto e a caixa de ~456 px CSS cabe nele).
3. `page.setContent(..., { waitUntil: 'networkidle' })` com:
   - `<style>` com o conteúdo de `tokens.css` (o `@import` da fonte fica no topo, como no arquivo);
   - `<style>` depois dele com `html, body { margin: 0; background: transparent; }` — **obrigatório**: o
     `body` de `tokens.css` pinta `--surface-page` (F4) e o recorte do elemento sairia creme (e o Chromium
     gravaria PNG RGB, sem alfa; ver teste 4);
   - `#marca { display: inline-block; white-space: nowrap; font-family: var(--font-display);
     font-weight: var(--fw-regular); color: var(--text-title); font-size: var(--fs-display);
     line-height: var(--lh-title); padding: var(--sp-2) var(--sp-4); }` — **só tokens**;
   - `<span id="marca">Pizzaria Dona Massa</span>`.
4. Espera `document.fonts.load(\`400 ${getComputedStyle(marca).fontSize} "Young Serif"\`)` (o tamanho vem
   do elemento, não de literal) e então **confere** que existe em `document.fonts` uma face com `family`
   (sem aspas) `Young Serif` e `status === 'loaded'`. **Não usar `document.fonts.check()`**: ele devolve
   `true` quando nenhuma face casa e o navegador cai na fonte do sistema, que é exatamente o erro a pegar.
5. **Confere que o token de cor resolveu** (sem literal de cor, para que mudar a paleta e rodar de novo
   continue funcionando): `getComputedStyle(document.documentElement).getPropertyValue('--text-title').trim()`
   não é vazio **e** `getComputedStyle(marca).color` é diferente de `getComputedStyle(document.body).color`
   (o `body` usa `--text-body`, F4). Se `tokens.css` não carregou ou `--text-title` sumiu, o elemento herda a
   cor do `body` e o script falha.
6. `page.locator('#marca').screenshot({ path: 'design/marca/logo-checkout.png', omitBackground: true })`
   (cria `design/marca/` se faltar).
7. Imprime o caminho e as dimensões. Qualquer falha dos passos 4-6 → mensagem curta e saída 1, sem gravar.

**Único valor cru deste script:** `deviceScaleFactor: 3`. Motivo técnico (decisão do coordenador, não
do PO, porque não é aparência): é a resolução que leva a caixa de 64 px CSS a ~192 px, acima do mínimo de
128 px do Stripe (F7) com folga. Linha 4 do "Inventario de paridade". Todo o CSS vem de token.

### B. `scripts/marca/subirLogo.ts` (novo, testável) e `scripts/marca/subir-logo-checkout.ts` (novo, entrada)

`subirLogo.ts` exporta:

```ts
export interface OpcoesUpload {
  chave: string
  png: Uint8Array
  /** Injetado: os testes passam um falso; a entrada passa globalThis.fetch. */
  fetch: typeof globalThis.fetch
}
/** `linha` é a ÚNICA coisa que a entrada imprime. Nunca contém a chave. */
export async function subirLogo(opcoes: OpcoesUpload): Promise<{ codigoSaida: 0 | 1; linha: string }>
```

Comportamento, nesta ordem:

| Caso | `codigoSaida` | `linha` | `fetch` chamado? |
|---|---|---|---|
| `chave` não casa `^(sk\|rk)_test_[A-Za-z0-9]+$` (vazia, `_live_`, `pk_`, outra) | 1 | `subir-logo: chave_recusada` | não |
| `png` não começa com a assinatura PNG (`89 50 4E 47 0D 0A 1A 0A`) ou tem 512.000 bytes ou mais | 1 | `subir-logo: arquivo_invalido` | não |
| `fetch` lança | 1 | `subir-logo: rede_falhou` | sim |
| resposta não-2xx com corpo JSON | 1 | `subir-logo: stripe_falhou <status> <type>/<code>` (de `error.type`/`error.code` do JSON, filtrados por `^[A-Za-z0-9_]{1,60}$`, senão `-`; nunca `message`) | sim |
| resposta não-2xx com corpo **não-JSON** (HTML de proxy, vazio, texto) | 1 | `subir-logo: stripe_falhou <status> -/-` (o corpo nunca é ecoado) | sim |
| 2xx com corpo **não-JSON**, ou JSON sem `id`, ou com `id` que não casa `^file_[A-Za-z0-9]{1,200}$` | 1 | `subir-logo: resposta_inesperada` | sim |
| 2xx com `id` válido | 0 | `STRIPE_LOGO_FILE=<id>` | sim |

A requisição: `POST https://files.stripe.com/v1/files`, cabeçalho `Authorization: Bearer <chave>`, corpo
`FormData` com `purpose = business_logo` e `file` = `Blob([png], { type: 'image/png' })` com nome
`logo-checkout.png`. Sem `file_link_data` (não se cria link público).

`subir-logo-checkout.ts` (entrada, ≤ 15 linhas, sem lógica): lê `process.env.STRIPE_SECRET_KEY ?? ''` e
`design/marca/logo-checkout.png` (a partir da raiz, por `import.meta.dirname`), chama `subirLogo` com
`globalThis.fetch`, imprime `linha` (`console.log` se 0, `console.error` se 1) e define `process.exitCode`.
Importa `./subirLogo.ts` com a extensão (F17).

### C. Servidor

`server/gatewayStripe.ts`:

```ts
/** Formato do ID de arquivo do Stripe aceito em STRIPE_LOGO_FILE. Fora dele, a sessão sai sem logo. */
const FORMATO_ID_LOGO = /^file_[A-Za-z0-9]{1,200}$/

/** Marca da sessão: MARCA_DO_CHECKOUT + `logo` (tipo `file`) só quando `idLogo` tem o formato. Nunca `icon`. */
export function marcaDoCheckout(idLogo: string): Stripe.Checkout.SessionCreateParams.BrandingSettings
```

- `marcaDoCheckout('')` e `marcaDoCheckout(<fora do formato>)` devolvem um objeto igual a
  `MARCA_DO_CHECKOUT` (mesmas 5 chaves).
- `marcaDoCheckout('file_X...')` devolve `{ ...MARCA_DO_CHECKOUT, logo: { type: 'file', file: 'file_X...' } }`.
- `MARCA_DO_CHECKOUT` continua exportada e sem `logo`/`icon`; o comentário dela passa a dizer que o
  `logo` entra por `marcaDoCheckout` (spec 2026-12-02).
- `ConfigStripe` ganha `idLogo?: string` (padrão `''`). `criarGatewayStripe` calcula a marca **uma vez**;
  se `idLogo !== ''` e fora do formato, faz **um** `console.error('[pagamento] logo_ignorado')`. Em
  `criarSessao`, `branding_settings` passa a ser essa marca. O resto de `params` não muda.

`server/app.ts`:

- `ConfigGatewayStripe` ganha `idLogo: string`.
- `criarContexto` chama `opcoes.criarGatewayStripe({ chave, segredoWebhook, idLogo: opcoes.env.STRIPE_LOGO_FILE ?? '' })`.
  O ramo `e2e` não muda (F11): `env` é ignorado e a fábrica não é chamada.

Valores enviados ao Stripe, exatamente:

| Campo | Sem `STRIPE_LOGO_FILE` válido | Com `STRIPE_LOGO_FILE=file_X` válido |
|---|---|---|
| `branding_settings.display_name`, `button_color`, `background_color`, `border_style`, `font_family` | os da 3.1 | os da 3.1 |
| `branding_settings.logo` | **não enviado** | `{ type: 'file', file: 'file_X' }` |
| `branding_settings.icon` | não enviado | **não enviado** (C-2) |

Esta spec acrescenta `branding_settings.logo` (condicional) à lista "com EXATAMENTE" da spec F3, seção
"Adaptador", como a 3.1 fez com `branding_settings`.

## Comandos (sem `package.json`)

| Quem | Comando | O quê |
|---|---|---|
| dev | `node scripts/marca/gerar-logo-checkout.mjs` | gera `design/marca/logo-checkout.png` (precisa de internet) |
| usuário | `node --env-file=.env scripts/marca/subir-logo-checkout.ts` | sobe o PNG ao sandbox e imprime `STRIPE_LOGO_FILE=file_...` |

## Testes (TDD, com vermelho real)

1. **`tests/server/gatewayStripe.test.ts`** (existente):
   - O caso "criarSessao envia EXATAMENTE..." (F14) **fica como está**: monta o gateway sem `idLogo` e
     continua provando que `logo` e `icon` não vão.
   - Novo: com `idLogo: 'file_Ficticio123'`, `params.branding_settings` é `toEqual` ao literal
     `{ display_name: 'Pizzaria Dona Massa', button_color: '#A62B1F', background_color: '#F6EDDC', border_style: 'rounded', font_family: 'lato', logo: { type: 'file', file: 'file_Ficticio123' } }`
     e `Object.keys(...).sort()` é `['background_color', 'border_style', 'button_color', 'display_name', 'font_family', 'logo']`
     (prova que `icon` não vai). O resto de `params` igual ao caso existente (pode reaproveitar o literal).
   - Novo, `it.each` com `idLogo` inválido: `'file_'`, `'arquivo_abc'`, `'FILE_abc'`, `' file_abc'`,
     `'file_abc '`, `'file_abc\n'`, `'file_ab-c'`, `'file_abc/../x'`, `'https://exemplo.invalid/logo.png'`,
     `'file_' + 'a'.repeat(201)` → `branding_settings` sem `logo` (5 chaves) **e** `console.error` chamado
     exatamente uma vez com `'[pagamento] logo_ignorado'` (o valor não aparece em nenhum argumento de log).
   - Novo: `idLogo: ''` e `idLogo` ausente → sem `logo` e **nenhum** `console.error`.
   - Novo: duas chamadas de `criarSessao` com `idLogo` inválido → um único log (o log é na criação, não por
     sessão).
   - **Vermelho esperado:** o caso com ID válido falha (`branding_settings` sem `logo`); o `it.each` falha no
     assert do log. **Mutações a registrar depois do verde:** (i) trocar o `{1,200}` por `+` deixa o caso de
     201 caracteres vermelho; (ii) tirar o `^` deixa `' file_abc'` vermelho; (iii) mandar `icon` junto deixa o
     `Object.keys` vermelho; reverter.
2. **`tests/server/app.test.ts`** (existente):
   - O caso F13 (`toHaveBeenCalledWith`) passa a esperar `{ chave, segredoWebhook: ..., idLogo: '' }`.
   - Novo: `env` com `STRIPE_LOGO_FILE: 'file_Ficticio123'` → fábrica chamada com
     `idLogo: 'file_Ficticio123'`.
   - O caso e2e (F13) ganha `STRIPE_LOGO_FILE: 'file_Ficticio123'` no `env` e continua exigindo
     `fabrica` não chamada.
   - **Vermelho esperado:** os dois primeiros falham (`idLogo` ausente na chamada). Atenção: o
     `toHaveBeenCalledWith` trata propriedade `undefined` como ausente; por isso o valor padrão é `''`, não
     `undefined`, e o teste espera `''` literal.
3. **`tests/server/subirLogo.test.ts`** (novo, `// @vitest-environment node`), com `fetch` falso (`vi.fn`):
   - uma linha por caso da tabela do Contrato B, conferindo `codigoSaida`, `linha` literal e se o
     `fetch` foi chamado, com **um caso de teste para cada** corpo não-JSON: não-2xx com corpo `'<html>erro</html>'`
     (status 502) → `subir-logo: stripe_falhou 502 -/-`; 2xx com corpo `'ok'` → `subir-logo: resposta_inesperada`;
     2xx com JSON `{}` (sem `id`) → `subir-logo: resposta_inesperada`;
   - no caso válido: URL `https://files.stripe.com/v1/files`, método `POST`, `Authorization` =
     `Bearer rk_test_ficticia`, `FormData` com `purpose` = `business_logo` e `file` do tipo `image/png`;
   - em **todos** os casos, `linha` não contém a chave fictícia (`rk_test_ficticia`) nem o `message` do erro
     (o falso de erro devolve `{ error: { type: 'invalid_request_error', code: 'parameter_invalid', message: 'contem rk_test_ficticia' } }`);
   - chave fictícia com menos de 10 caracteres depois do prefixo (guarda F15(b));
   - chaves recusadas no `it.each`: `''`, `'rk_live_ficticia'`, `'sk_live_ficticia'`, `'pk_test_ficticia'`,
     `'xsk_test_ficticia'`.
   - **Vermelho esperado:** falha de import (o módulo não existe). Vermelho fraco → **mutação a registrar:**
     imprimir a chave na linha de erro (`stripe_falhou` + chave) deixa o assert "não contém a chave"
     vermelho; reverter.
4. **`tests/server/logoCheckout.test.ts`** (novo, `// @vitest-environment node`), lendo
   `design/marca/logo-checkout.png` (a partir da raiz, como `guardas.test.ts:10`), só com `node:fs` e
   `node:zlib`:
   - começa com a assinatura PNG; o primeiro chunk é `IHDR`;
   - largura e altura (`IHDR`, bytes 16-23, big-endian) **≥ 128** (sem teto: o teto antigo dependia de um
     viewport cru que saiu na correção 3);
   - profundidade 8 e **tipo de cor 6 (RGBA)** (bytes 24 e 25);
   - tamanho do arquivo **< 512.000 bytes**;
   - **pixel (0,0) transparente**, num `it` que **primeiro exige tipo de cor 6 e profundidade 8** (se não
     for, falha ali, sem ler pixel: com RGB o byte de índice 4 seria o R do 2º pixel e o assert mediria outra
     coisa). Depois junta os `IDAT`, `inflateSync`, e o alfa do primeiro pixel é o byte de índice 4 (1 byte de
     filtro + R, G, B). No primeiro pixel da primeira linha nenhum filtro PNG tem vizinho, então o byte
     filtrado é o próprio valor. Espera `0`.
   - **Vermelho esperado:** arquivo ausente (antes de rodar o script de geração).
   - **Mutações a registrar (regerar o PNG original depois de cada uma), dizendo qual assert pegou:**
     - (i) remover o `<style>` de `background: transparent`: o Chromium grava **RGB, tipo de cor 2**
       (achado do revisor-spec); quem pega é o **assert de tipo de cor** (e o `it` do alfa falha na
       pré-condição, não no alfa).
     - (ii) manter o fundo transparente e acrescentar ao `#marca`
       `border-left: var(--sp-4) solid var(--text-title)`: o PNG continua **RGBA** (tipo 6 passa) com o canto
       (0,0) opaco; quem pega é o **assert de alfa** (`!== 0`).
5. **Guardas (`tests/server/guardas.test.ts`)**: com P-2 = sim, a lista esperada do `.env.example` passa a
   `['STRIPE_SECRET_KEY=', 'STRIPE_WEBHOOK_SECRET=', 'STRIPE_LOGO_FILE=']` (vermelho esperado: a lista atual
   falha assim que a linha entra no `.env.example`). O resto da guarda não muda.
   Os scripts novos não importam `stripe` nem têm chave (F15).
6. Nada mais muda: `marcaCheckout.test.ts`, `gatewayStripe.padrao.test.ts`, rotas, E2E (modo `e2e` ignora
   `env`, F10/F11) e réguas de paridade seguem verdes. `npx tsc -b` limpo (os testes novos levam
   `scripts/marca/subirLogo.ts` ao `tsconfig.server.json` por import, F16). `npm run lint` sem erro novo.

## Confidencialidade

- **Onde dado pessoal (nome, telefone, CPF) pode aparecer nesta feature: em lugar nenhum.** A imagem só tem
  o nome da EMPRESA fictícia. O upload leva só o PNG e `purpose`. `branding_settings.logo` leva só o ID do
  arquivo. A guarda de `JSON.stringify(params)` sem `DADOS_PESSOAIS_FICTICIOS` (F14) continua no caso
  existente e vale também para o caso com logo (o dev a repete lá).
- **O ID do arquivo** não é segredo nem dado pessoal, mas é da conta do sandbox: mora só no `.env`, não é
  logado (`logo_ignorado` sem valor) nem versionado. Nos testes, só `file_Ficticio123`.
- **A chave** só é lida de `process.env` pelo script de upload; nunca impressa, nunca em mensagem de erro
  (teste 3). Chave de produção é recusada antes de qualquer rede.
- Nenhum log novo além de `[pagamento] logo_ignorado` (servidor) e das linhas fixas do script de upload.
- Prints da verificação manual só com dados fictícios (CPF `123.456.789-09`, cartão de teste da doc do
  Stripe) e fora do repositório.

## Verificação manual no sandbox (sessão principal, depois do gate)

Pré-requisito: `design/marca/logo-checkout.png` gerado e conferido a olho pela sessão principal (texto
"Pizzaria Dona Massa" em Young Serif, escuro, fundo transparente, sem corte).

1. **O usuário** roda `node --env-file=.env scripts/marca/subir-logo-checkout.ts` e cola a linha
   `STRIPE_LOGO_FILE=file_...` no `.env` (o agente não edita o `.env`).
2. **O usuário reinicia o `npm run dev`** (F12). O Vite já reinicia sozinho ao ver o `.env` mudar, mas o
   reinício manual é a prova determinística de que o gateway nasceu com o ID novo. O reinício zera os
   pedidos em memória.
3. Pedido com dados fictícios, "Confirmar pedido". Na página do Stripe, conferir:
   1. o logo aparece no topo da coluna do resumo, legível, sem corte;
   2. se o nome "Pizzaria Dona Massa" em texto aparece **também** (registrar sim/não; ver decisão 4);
   3. cores, fonte Lato e cantos da 3.1 inalterados;
   4. favicon (registrar o que aparece; esperado: o do Dashboard, F8);
   5. pagar com o cartão de teste e chegar em "Pedido confirmado".
4. Opcional: `stripe checkout sessions retrieve <id>` mostra `branding_settings.logo` com o ID.

**Critério de fechamento.** Esta spec só passa a `<!-- pipeline: fechado -->` com a sessão principal
registrando, numa seção `## Resultado da verificação manual` logo antes de "Assinaturas do pipeline", com
data e um resultado por item (`ok` / `diverge: <o que se viu>`):
- **passo 1** (upload: saída 0 e uma linha `STRIPE_LOGO_FILE=...` impressa, ou a linha de erro fixa);
- **passo 2** (reinício feito, por quem);
- **itens 3.1 a 3.5**;
- a resposta observada para as "Afirmações que NÃO verifiquei" **1, 2, 3, 4, 6 e 8** (a 6 se responde pelo
  passo 1; a 8 pode ficar "não verificada" se o `.env` seguir com `sk_test_`, dito assim).

**No registro versionado NUNCA entram** os IDs reais: nem `file_...` (o do logo), nem `cs_...` (o da
sessão), nem a chave. Escreve-se `STRIPE_LOGO_FILE=file_<omitido>` e "sessão `<omitida>`". Prints, se
houver, ficam fora do repositório.

Item 3.1 ou 3.2 com `diverge` volta para esta spec (decisão do PO), não para o dev.

**Se a API recusar o logo** (upload ou sessão): registrar `type/code` (sem `message`) no resultado; a ação
padrão é apagar `STRIPE_LOGO_FILE` do `.env` e reiniciar (decisão 3), o que volta ao estado da 3.1 sem
rodada de dev; o item T4 vira `adia` com o motivo.

## Arquivos que o dev toca

| Arquivo | Mudança |
|---|---|
| `server/gatewayStripe.ts` | `FORMATO_ID_LOGO`, `marcaDoCheckout`, `ConfigStripe.idLogo`, log `logo_ignorado`, `branding_settings` pela marca calculada; comentário de `MARCA_DO_CHECKOUT` |
| `server/app.ts` | `ConfigGatewayStripe.idLogo`; repassa `env.STRIPE_LOGO_FILE ?? ''` |
| `tests/server/gatewayStripe.test.ts` | casos do teste 1 |
| `tests/server/app.test.ts` | casos do teste 2 |
| `scripts/marca/gerar-logo-checkout.mjs` | novo (Contrato A) |
| `design/marca/logo-checkout.png` | novo, gerado pelo script acima (o dev roda) |
| `tests/server/logoCheckout.test.ts` | novo (teste 4) |
| `scripts/marca/subirLogo.ts` | novo (Contrato B) |
| `scripts/marca/subir-logo-checkout.ts` | novo (Contrato B, entrada; o dev NÃO roda: chama a API com a chave do usuário) |
| `tests/server/subirLogo.test.ts` | novo (teste 3) |
| `.env.example` (P-2 = sim) | acrescenta a linha `STRIPE_LOGO_FILE=` e um comentário de uma linha dizendo que é opcional e vem do script de upload |
| `tests/server/guardas.test.ts` (P-2 = sim) | lista esperada do `.env.example` com `'STRIPE_LOGO_FILE='` |

Nenhum outro. `vite.config.ts`, `package.json`, `tokens.css`, `src/**` e `.env` não são tocados.
`docs/constitution.md` e `AI_HANDOFF.md` ficam com a sessão principal no fechamento (decisão 9).

**Autorização literal de caminho compartilhado (para o brief do planejador e do dev; vigente, P-2 = sim
em 2026-12-04):** "O dev está autorizado a editar `.env.example` exclusivamente para acrescentar a linha
`STRIPE_LOGO_FILE=` e um comentário de uma linha; nenhuma outra mudança nesse arquivo."

## Decisões do usuário (M-7)

Perguntadas pelo coordenador ao usuário; respostas em 2026-12-04 (pergunta direta).

- **P-1 — Mecanismo do logo: (a)**, variável `STRIPE_LOGO_FILE` + scripts de geração e de upload (esta
  spec). A alternativa (d), subir o PNG pelo Dashboard sem código no servidor, foi descartada.
- **P-2 — `.env.example`: sim.** Acrescentar `STRIPE_LOGO_FILE=`, com a autorização literal acima e o
  ajuste da guarda F15(c) (teste 5).

## Inventario de paridade

Não há mockup (gate cruzado, eixo 3) e nenhuma tela do app muda. A página do Stripe já está fora da
paridade (inventário da spec F3, linha 3). A tabela abaixo é o contrato visual da IMAGEM, derivado da regra
F1 e do precedente F3, para o testador e o revisor-design conferirem o PNG.

| # | Tela/estado | Elemento | Mockup | App hoje | Token | Decisao |
|---|---|---|---|---|---|---|
| 1 | Imagem do logo | Texto do logo | sem mockup; regra F1: "Pizzaria Dona Massa" em Young Serif | inexistente | `--font-display`, `--fw-regular` | implementa |
| 2 | Imagem do logo | Cor do texto do logo | sem mockup; precedente F3 (rodapé) | inexistente | `--text-title` (`#2E211B`) | implementa |
| 3 | Imagem do logo | Fundo do logo | sem mockup | inexistente | nenhum (transparente, alfa 0) | implementa |
| 4 | Imagem do logo | Tamanho do texto do logo | sem mockup | inexistente | `--fs-display` (40 px CSS), `--lh-title`; resolução por `deviceScaleFactor: 3` (único valor cru, técnico, decisão do coordenador: leva os 64 px CSS a ~192 px, acima do mínimo de 128 px do Stripe, F7) | implementa |
| 5 | Imagem do logo | Respiro do logo | sem mockup | inexistente | `--sp-2` (vertical), `--sp-4` (horizontal) | implementa |
| 6 | Página do Stripe | Ícone/favicon | sem mockup | do Dashboard | - | corta (C-2) |

## Afirmações que NÃO verifiquei (atacáveis)

1. **Se, com `logo`, o Stripe ainda mostra o `display_name` no topo.** A doc diz só que "exibirá o
   logotipo" (F8). Decisão 4 e verificação 3.2.
2. **Que a API aceita `branding_settings.logo` com `type: 'file'` na versão da conta** e que um arquivo
   `business_logo` recém-subido serve para a sessão. Não chamei a API (fora do brief).
3. **Como o Stripe dimensiona um logo largo (~9:1):** se reduz pela altura, limita a largura (texto
   pequeno) ou recorta; e se em tela estreita o logo vai para fundo branco. Se ficar ilegível, o PO decide
   (por exemplo, duas linhas). Verificação 3.1.
4. **Favicon com só `logo`:** a doc diz que vem do Dashboard (F8); não vi.
5. **Que `setContent` com o `@import` do Google Fonts carrega a Young Serif no Chromium do Playwright**, e
   que `locator.screenshot({ omitBackground: true })` com fundo transparente gera RGBA. Não gerei a imagem
   (proibido no brief). O próprio script falha se a fonte não carregar (Contrato A, 4) e o teste 4 pega fundo
   opaco (tipo de cor) e canto opaco (alfa). O revisor-spec provou o caminho no scratchpad em 2026-12-02
   (PNG 1304x160 RGBA, alfa 0, Young Serif `loaded`, com a medida antiga de 120 px e escala 1); a medida
   nova (tokens + escala 3) não foi gerada por mim.
6. **Que `Authorization: Bearer` funciona em `files.stripe.com`** (a doc usa `-u <chave>:`, Basic). O
   teste 3 só prova o que o script envia; a prova é o passo 1 da verificação manual.
7. **"512 kb" da doc (F7)** pode ser 512 KiB ou 512.000 bytes; o limite desta spec é o menor (512.000).
8. **Chave restrita `rk_test_`** para criar sessão com `logo` por arquivo: se precisa também de leitura de
   Files. O `.env` usa `sk_test_`.

## Self-review (Spec Self-Review)

> A skill `superpowers:brainstorming` não está na lista de skills invocáveis desta sessão de subagente, e o
> `SKILL.md` instalado (7.0.2) não traz a seção "Spec Self-Review". Apliquei os 4 itens que o meu papel
> define: placeholder, contradição, escopo, ambiguidade.

1. **Placeholder:** nenhum TBD/TODO. Valores literais: formato do ID, mensagens de log/saída, medidas da
   imagem, URLs, nomes de arquivo. `file_Ficticio123` é dado de teste, declarado como fictício.
2. **Contradição:** decisão 3 (ausente/ inválido = sem logo) bate com Contrato C, testes 1-2 e tabela de
   valores. O único caminho compartilhado é o `.env.example` (P-2 = sim), dito nos três lugares (decisão 7,
   Arquivos, Decisões do usuário). C-4 (sem `package.json`) bate com a seção Comandos. A contradição da doc
   do Stripe (logo + icon) está em F8 e é contornada por C-2 (só `logo`). Re-checado em 2026-12-04, depois
   das correções: o CSS do Contrato A só tem tokens, e o único valor cru (`deviceScaleFactor: 3`) aparece
   igual na decisão 1, no Contrato A e na linha 4 do inventário; o passo 5 não tem mais literal de cor; o
   teste 4 não tem mais teto de altura ligado a viewport cru.
3. **Escopo:** uma fatia; 2 arquivos de servidor, 3 scripts, 1 imagem, 4 arquivos de teste novos ou
   alterados + `guardas.test.ts` e `.env.example` (P-2 = sim).
4. **Ambiguidade:** cor, fundo, medida, onde mora a imagem, como o ID chega, o que acontece com valor
   inválido/recusado e quem roda cada script estão fixados. O que depende de ver a página do Stripe está em
   "Afirmações" e vira item registrado na verificação manual, com o PO decidindo.

## Resultado da verificação manual

**2026-12-04, sessão principal.** Antes, `npm run gate` passou: 548 testes unitários e de servidor e
19 E2E, com exit 0. O PNG foi conferido a olho: "Pizzaria Dona Massa" em Young Serif, escuro, fundo
transparente e sem corte. O teste sem chave (Passo 7.3) devolveu `subir-logo: chave_recusada` com
exit 1. O pedido foi feito com dados fictícios por um navegador automatizado e visível na tela do
usuário (Playwright, roteiro fora do repositório). Os prints estão só no scratchpad.

| Item | Resultado |
|---|---|
| Passo 1 (upload) | ok: saída 0 e uma linha `STRIPE_LOGO_FILE=file_<omitido>`. **Desvio:** quem rodou o upload foi a sessão principal, não o usuário. Ela capturou a saída e acrescentou a linha ao `.env` sem mostrar o ID. O usuário tinha delegado a execução ("roda ai pra eu ver") e foi avisado. |
| Passo 2 (reinício) | ok: a sessão principal, dona do processo, reiniciou o `npm run dev` com a porta 3100 livre e conferida. |
| 3.1 Logo no topo | ok: aparece no topo da coluna do resumo, legível e sem corte, no lugar do ícone genérico. |
| 3.2 Nome em texto também | não: o topo mostra só o logo e o selo "Área restrita". O nome em texto continua só no título "Pagar Pizzaria Dona Massa". Não ficou duplicado. |
| 3.3 Cores, Lato e cantos da 3.1 | ok, sem mudança. |
| 3.4 Favicon | não verificado: o navegador automatizado não mostra a aba. |
| 3.5 Pagar e chegar em "Pedido confirmado" | ok: sessão `<omitida>` `complete`/`paid`, 5700 BRL, e "Pedido confirmado" no app. |

Afirmações que NÃO verifiquei:
- **1. Com logo, o Stripe ainda mostra o `display_name` no topo?** Não mostra. O logo substitui o nome no topo, e o nome fica só no título.
- **2. A API aceita `logo` com `type: 'file'`?** Aceita. A sessão voltou com `branding_settings.logo.type = file`, `icon` nulo e `display_name` mantido.
- **3. Como o Stripe dimensiona um logo largo?** Ele reduz o logo pela altura, até a altura da linha do topo, e a largura acompanha sem corte.
- **4. Favicon:** continua não verificado.
- **6. `Authorization: Bearer` funciona em `files.stripe.com`?** Funciona: o upload saiu com exit 0.
- **8. Chave restrita `rk_test_`:** continua não verificada, porque o `.env` segue com uma `sk_test_` do sandbox.

Ficam em aberto duas lacunas de teste que o testador encontrou. Nenhuma delas é defeito do código entregue.
- **A1:** nenhum teste fixa a âncora `$` nem o `+` de `CHAVE_ACEITA` em `scripts/marca/subirLogo.ts:17`. O código está correto.
- **A2:** a conferência do Contrato A.4 só prova que a fonte foi carregada, não que o texto foi desenhado com ela. O PNG entregue é Young Serif.

## Assinaturas do pipeline
<!-- pipeline: fechado -->

| papel | data | evidencia | veredito |
|---|---|---|---|
| especificador | 2026-12-02 | docs/superpowers/specs/2026-12-02-logo-checkout-stripe-design.md | - |
| revisor-spec | 2026-12-02 | 5 corrigir (1 mutacao do teste 4 cai no tipo de cor, nao no alfa: Chromium grava RGB com fundo; 2 rgb literal do passo 5 contradiz "mudou a paleta, roda de novo"; 3 120px/1800/400/1 sem decisao do PO; 4 fechamento sem passos 1-2 e sem omitir IDs file_/cs_; 5 corpo nao-JSON indefinido no Contrato B) + 3 notas (F12: Vite reinicia sozinho no .env; entrada fora do tsc; M-4 comandos/variavel); Contrato A e B provados no scratchpad (PNG 1304x160 RGBA, alfa 0, Young Serif loaded; tsc exit 0); guardas seguem verdadeiras; P-1=(d) exige re-revisao | aprova |
| especificador | 2026-12-04 | docs/superpowers/specs/2026-12-02-logo-checkout-stripe-design.md (decisoes do usuario P-1=(a), P-2=sim registradas; correcoes 1-5 do revisor-spec: teste 4 com assert de tipo de cor antes do alfa e mutacoes (i) RGB->tipo de cor, (ii) border-left->alfa; passo 5 sem literal de cor, checa --text-title resolvido e cor != body; CSS so com tokens (--fs-display) + deviceScaleFactor 3 como unico cru, linha 4 do inventario; fechamento registra passos 1-2 e afirmacoes 1-4, 6, 8, sem IDs file_/cs_; Contrato B com corpo nao-JSON e 3 casos de teste; notas: F12 com reinicio automatico do Vite no .env (node.js:26395-26403), entrada fora do tsc -b, M-4 de comandos como tarefa da sessao principal) | - |
| planejador | 2026-12-04 | docs/superpowers/plans/2026-12-02-logo-checkout-stripe.md | - |
| revisor (plano) | 2026-12-04 | 1 corrigir (6.1 espera "Found 0 errors"; oxlint 1.74 sai vazio com exit 0) + 5 notas (aviso de zerar pedidos deve vir antes do 7.4 pelo auto-restart do Vite; mutacao 5.5(iii) corta o @import no ';' da URL; 1.5(iii) falha so no toEqual; '400' cru em fonts.load prescrito pela spec; retrieve do 7.6 sem filtro); base conferida: 64 linhas de status, 16 hashes, tests/server 8/170 verdes; codigo do plano executado no scratchpad: vermelhos 12/3/import/5 ENOENT, verdes, tsc exit 0, todas as mutacoes do plano + 6 extras pegas, PNG 1368x192 RGBA alfa 0 com hash deterministico, entrada sem chave -> chave_recusada exit 1, guardas de segredo/import limpas | aprova |
| planejador | 2026-12-04 | docs/superpowers/plans/2026-12-02-logo-checkout-stripe.md (achados do revisor (plano) aplicados: 1 Passo 6.1 oxlint "sem saida e exit 0"; notas 2 aviso de pedidos zerados antes do 7.4 e reinicio manual do 7.5 pela sessao principal, 3 mutacao 5.5(iii) com /^@import .*$/m, 4 1.5(iii) falha no toEqual (Object.keys nem roda), 6 retrieve do 7.6 filtrado para branding_settings ou omitido; nota 5 mantida) | - |
| dev | 2026-12-04 | server/gatewayStripe.ts, server/app.ts, tests/server/gatewayStripe.test.ts, tests/server/app.test.ts, tests/server/guardas.test.ts, .env.example (autorizacao P-2), tests/server/subirLogo.test.ts, tests/server/logoCheckout.test.ts, scripts/marca/subirLogo.ts, scripts/marca/subir-logo-checkout.ts, scripts/marca/gerar-logo-checkout.mjs, design/marca/logo-checkout.png; vermelho: 1.2 12 falhas (1 toEqual sem logo + 10 invalidos + 1 duas sessoes, recebido []; vazio/ausente ja passavam), 2.2 3 falhas (fabrica sem idLogo), 3.2 1 falha (lista do .env.example), 4.2 modulo scripts/marca/subirLogo inexistente, 5.2 5 falhas ENOENT; verde: tests/server 10 arquivos/207 testes; mutacoes: gateway (i)(ii)(iii), subirLogo (chave na linha, 3 falhas), PNG (i) tipo de cor 2 (ii) alfa 255 (iii) fonte_nao_carregou (iv) cor_nao_resolveu, todas revertidas (hash); estado antes/depois: +6 untracked (64->70), 6 hashes mudados, 10 identicos; tsc exit 0; oxlint 0 erro; PNG 1368x192 25443 bytes | - |
| revisor (PR) | 2026-12-04 | sem achado bloqueia/corrigir; 3 notas (1 '400' cru em fonts.load prescrito pela spec; 2 entrada lanca ENOENT nao tratado sem PNG, sem vazar segredo; 3 superpowers:requesting-code-review nao invocavel, rubrica do papel aplicada); 6 hashes conferidos = dev; status 70 linhas (64+6), so os 12 + spec/plano modificados em 2026-12-04; .env.example linhas 1-3 com hash de antes a7462673 (so +2 linhas, P-2); tests/server 10/207 verdes, tsc -b exit 0, oxlint exit 0; PNG 1368x192 RGBA 25443 bytes; stripe importado so em gatewayStripe.ts; chave/ID/message nunca impressos; mutacoes do dev nao re-executadas | aprova |
| testador | 2026-12-04 | premissas atacadas: tests/server 10/207, npm test 40/548, tsc exit 0, lint 0 erro; PNG regerado 2x com hash identico (1368x192 RGBA, 25443 bytes, opacos 100% #2E211B, cantos alfa 0, margem 44-56px, Young Serif a olho vs render Georgia); 20 mutacoes proprias revertidas por sha256: gateway (ID no log, logo com ID invalido, regex sem $, log por sessao, icon junto), app (sem ?? '', fabrica no e2e), subirLogo (chave em recusada/sucesso, message, corpo nao-JSON, limite, purpose), guardas (import stripe, valor no .env.example), gerador (sem @import -> exit 1 sem gravar, omitBackground false), tsc em subirLogo; .env.example = hash anterior a7462673 + 2 linhas autorizadas; varredura sem chave/ID/dado pessoal; sobrevivem: CHAVE_ACEITA sem $ ou com * (codigo correto, falta teste) e fonte do elemento trocada para Georgia (checagem do Contrato A.4 so prova face carregada); CPF no console E2E nao verificavel (brief proibe E2E; src/** intocado) + paridade visual: nao se aplica (sem mockup; nenhuma tela do app muda; PNG conferido contra inventario linhas 1-5) | confirma |
