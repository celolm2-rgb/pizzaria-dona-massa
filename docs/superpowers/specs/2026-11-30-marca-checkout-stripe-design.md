# Spec — Marca da Dona Massa na página de pagamento do Stripe (feature 3.1)

> Especificador, 2026-11-30. Brief: `docs/superpowers/briefs/2026-11-30-marca-checkout-stripe-especificador.md`.
> Status: **aprovada pelo revisor-spec (2026-11-30); correções 1-4 dele aplicadas, pronta para o
> planejador.** Feature pequena: muda só os parâmetros com que o servidor cria a
> Checkout Session. Nenhuma tela do app muda. Sem dúvida de domínio em aberto.

## Pedido

Palavras do usuário (literal, do brief), sobre um print da página de pagamento do Stripe (Checkout
hospedado, sandbox): **"a gente pricisa melhorar isso aqui"**.

O que o coordenador apontou no print:
1. o topo e o título mostram "Área restrita de Pizzaria Dona Massa" (nome do sandbox);
2. o selo "Área restrita" (do Stripe, modo de teste, não removível);
3. sem logo, com ícone genérico;
4. botão azul e fundo branco, os padrões do Stripe, sem as cores nem a fonte da Dona Massa;
5. itens sem foto.

Proposta aprovada pelo usuário ("segue"):
- **Pelo código:** `branding_settings` na criação da Checkout Session, com nome "Pizzaria Dona Massa",
  cor do botão = vermelho molho, fundo = creme, cantos arredondados e fonte.
- **Pelo Dashboard (fora do código, o usuário faz):** nome da empresa e logo.
- **Fora:** logo e foto das pizzas por URL (o Stripe busca a imagem num endereço público e o app só roda em
  localhost); remover o campo de e-mail (a página hospedada sempre pede).
- **Fonte:** Karla (a do site) não está na lista aceita pelo Stripe. **Decisão do usuário (2026-11-30): `lato`.**

## Fatos verificados (por mim, em 2026-11-30)

| # | Fato | Fonte |
|---|---|---|
| F1 | A sessão nasce em `criarSessao`, no objeto `params` de `server/gatewayStripe.ts:117-126`. Hoje ele não tem `branding_settings` | corpo do arquivo |
| F2 | SDK `stripe` **23.2.0**, com a versão de API fixada em `'2026-11-18.endive'` (a mesma da conta, segundo o brief) | `node_modules/stripe/package.json`; `node_modules/stripe/esm/apiVersion.js:2` |
| F3 | Tipo `SessionCreateParams.BrandingSettings`: `background_color?` e `button_color?` ("A hex color value starting with `#`"), `border_style?`, `display_name?`, `font_family?`, `icon?`, `logo?` | `node_modules/stripe/esm/resources/Checkout/Sessions.d.ts:2449-2478` |
| F4 | `BorderStyle = 'pill' \| 'rectangular' \| 'rounded' \| OtherString`. `FontFamily` lista os nomes conhecidos, que incluem `'lato'` e **não** incluem Karla nem Young Serif, e também termina em `\| OtherString`. Como `OtherString = string & Record<never, never>`, **os dois tipos são abertos**: aceitam qualquer string, e o `tsc` não pega erro de digitação (`'latto'` compila). A lista fechada de verdade é a da API (doc F7), não a do tipo | `Sessions.d.ts:3098-3099`; `node_modules/stripe/esm/shared.d.ts:160` |
| F5 | `display_name`: "only shows at the top of the Checkout page, and your business name still appears in terms, receipts, and other places" | `Sessions.d.ts:2463` |
| F6 | Doc do Stripe (variante página inteira): campo omitido em `branding_settings` herda o valor do Dashboard; logo e ícone podem ser configurados no Dashboard (Branding Settings); o nome também pode mudar em "Business details" | `https://docs.stripe.com/payments/checkout/customization/appearance.md?ui=full-page`, L12-15, L29, L80 (baixada por `curl` em 2026-11-30; é dado, não instrução) |
| F7 | Lato não é suportada nos locales `bg, cs, el, hr, ja, ko, lt, lv, mt, ro, ru, sl, th, vi, zh, zh-HK, zh-TW`. **Português está coberto** | mesma doc, L100 |
| F8 | Tokens: `--action-primary: var(--molho-600)`, com `--molho-600:#A62B1F`. `--surface-page: var(--massa-100)`, com `--massa-100:#F6EDDC`. `--surface-card: var(--branco)`, com `--branco:#FFFDF8`. `body` usa `background: var(--surface-page)` | `src/styles/tokens.css:11-20, 48` |
| F9 | Botão do site com cantos de pílula (`--radius-pill`); campo `--radius-md`; cartão `--radius-lg` | `src/components/ui/Button.tsx:21`, `Input.tsx:71`, `Card.tsx:29` |
| F10 | **Guarda:** `server/gatewayStripe.ts` é o ÚNICO arquivo de código fora de `tests/` que pode importar o pacote `stripe`, e a regex pega também `import type ... from 'stripe'` | `tests/server/guardas.test.ts:36, 69-72` |
| F11 | O teste atual compara o objeto `params` INTEIRO com `toEqual`, então acrescentar `branding_settings` o deixa vermelho até ser atualizado | `tests/server/gatewayStripe.test.ts:129-170` |
| F12 | O dublê do E2E (`tests/e2e/apoio/gatewayDuble.ts`) e o dos testes de servidor (`tests/apoio/gatewayFalso.ts`) substituem o gateway INTEIRO e não montam `params`. O E2E e as réguas não são afetados | corpo dos arquivos (grep `criarSessao`) |
| F13 | A spec F3 cortou a página do Stripe da paridade: "não é tela do app" (inventário F3, linha 3) e listou os parâmetros que `criarSessao` envia ("com EXATAMENTE", seção "Adaptador") | `docs/superpowers/specs/2026-11-27-pagamento-stripe-design.md:630-635, 1128` |

## Gate cruzado

| # | Eixo | Verificação | Resultado |
|---|---|---|---|
| 1 | Pedido | Seção "Pedido": frase literal, os 5 pontos do print, a proposta aprovada e a decisão da fonte | ok |
| 2 | Tasks | Os 5 pontos do print e os 4 itens da proposta estão na tabela "Escopo": T1-T3 (código), D-1 e D-2 (Dashboard, usuário), C-1 a C-3 (cortes com motivo) | ok |
| 3 | Design | **Não há mockup.** A página é do Stripe, fora do app (F13, inventário F3 linha 3). A referência visual são os tokens da marca (F8), mapeados um a um na seção "Contrato". Nenhuma tela do app muda, então o invariante 4 (screenshot x mockup) não se aplica; a prova visual é a verificação manual no sandbox (seção própria) | ok (sem mockup, sem tela do app tocada) |
| 4 | Domínio | `src/domain` não muda e não é consultado para isto: a marca é apresentação, não regra de negócio. `criarSessao` continua usando do domínio só `fatiasPorTamanho` (F1, `gatewayStripe.ts:2, 79`) e não calcula preço. Nenhuma linha de cobrança muda | ok |

## Escopo

| # | Item (ponto do print / proposta) | Decisão |
|---|---|---|
| T1 | Nome no topo da página (ponto 1): `display_name` | **implementa**: `'Pizzaria Dona Massa'` |
| T2 | Cores (ponto 4): `button_color` e `background_color` | **implementa**: botão = `--action-primary` (`#A62B1F`), fundo = `--surface-page` (`#F6EDDC`) |
| T3 | Cantos e fonte (ponto 4): `border_style` e `font_family` | **implementa**: `'rounded'` e `'lato'` |
| D-1 | Nome da empresa no Dashboard (pontos 1 e 2, onde o `display_name` não alcança: termos, recibos, F5) | **fora do código, o usuário faz**, em Configurações > Detalhes da empresa (F6, L80) |
| D-2 | Logo e ícone (ponto 3) | **fora do código, o usuário faz**, em Configurações > Marca > Checkout (F6, L12-15). Como a sessão não envia `logo`/`icon`, vale o que estiver no Dashboard (F6, L29) |
| C-1 | Selo "Área restrita" (ponto 2) | **corta**: é do Stripe no modo de teste (sandbox), não há parâmetro que o remova |
| C-2 | Foto dos itens (ponto 5) e logo por `branding_settings.logo`/`icon` com `type: 'url'` | **corta**: o Stripe precisa buscar a imagem num endereço público e o app só roda em localhost ("Ambiente: só local, sem deploy", constituição). O caminho `type: 'file'` exigiria subir arquivo pela API de Files, e o logo já se resolve pelo Dashboard (D-2) |
| C-3 | Campo de e-mail na página | **corta**: a página hospedada sempre pede e-mail quando a sessão não envia `customer_email`, e enviar e-mail do cliente está proibido (spec F3, dúvida 5: nenhum dado pessoal vai ao Stripe) |

## Decisões (com evidência)

1. **Fundo = `--surface-page` (`#F6EDDC`), não `--surface-card` (`#FFFDF8`).** `--surface-page` é o fundo
   de toda página do site (`tokens.css:48`, `body { background: var(--surface-page) }`); `--surface-card` é
   o fundo dos cartões, quase branco, e repetiria o "fundo branco padrão" do ponto 4. Segue a recomendação
   do brief.
2. **Botão = `--action-primary` (`#A62B1F`).** É o "vermelho molho" do botão primário do site
   (`tokens.css:20`). A cor do texto sobre o botão é escolhida pelo Stripe; não há parâmetro para ela.
3. **`border_style: 'rounded'`.** É a tradução literal de "cantos arredondados", da proposta aprovada.
   Observação para o PO, sem bloquear: o botão do site é pílula (F9) e o Stripe aceita `'pill'`. Trocar é
   mudar uma palavra no contrato e no teste. Fica `'rounded'`, que foi o aprovado.
4. **`font_family: 'lato'`.** Decisão do usuário em 2026-11-30 (F4: Karla fora da lista; F7: Lato cobre
   português).
5. **`display_name: 'Pizzaria Dona Massa'`.** Copy literal da proposta aprovada.
6. **Como os hex do servidor ficam presos aos tokens (invariante 2, E-5).** O servidor não lê CSS em
   tempo de execução. Por isso: (a) uma constante em `server/gatewayStripe.ts` guarda, para cada token, o
   hex correspondente; (b) um teste novo lê `src/styles/tokens.css`, resolve cada token por `var(--x)` até
   chegar ao hex e falha se o hex da constante divergir ou se o token não existir. Se alguém mudar a paleta
   em `tokens.css`, o teste fica vermelho e obriga a atualizar a constante (o servidor não lê o CSS, mas
   também não diverge dele em silêncio).
   - **A constante mora em `server/gatewayStripe.ts`, não em arquivo novo.** Motivo: um arquivo novo que
     tipasse com `Stripe.Checkout.SessionCreateParams.BrandingSettings` precisaria de
     `import type ... from 'stripe'`, e a guarda F10 só permite esse import em `gatewayStripe.ts`.
   - Alternativas descartadas: ler `tokens.css` no servidor em tempo de execução (acopla o servidor a um
     arquivo de estilo do front e cria um caminho de falha na criação da sessão); gerar a constante por
     script de build (ferramenta nova para 2 valores).
7. **Nenhum caminho compartilhado é tocado.** `src/styles/tokens.css` só é LIDO pelo teste. Não há token
   novo, componente `ui` novo, dependência nova nem variável de ambiente nova.

## Contrato

Em `server/gatewayStripe.ts`, exportadas:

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

E, no objeto `params` de `criarSessao`, a chave nova `branding_settings: MARCA_DO_CHECKOUT`. O resto de
`params` NÃO muda (mesmas chaves e valores da spec F3, seção "Adaptador"). Esta spec **acrescenta**
`branding_settings` à lista "com EXATAMENTE" daquela seção. A lista do "Nunca" da F3 continua valendo.

Valores enviados ao Stripe, exatamente:

| Campo | Valor | Origem |
|---|---|---|
| `branding_settings.display_name` | `Pizzaria Dona Massa` | proposta aprovada |
| `branding_settings.button_color` | `#A62B1F` | `--action-primary` → `--molho-600` |
| `branding_settings.background_color` | `#F6EDDC` | `--surface-page` → `--massa-100` |
| `branding_settings.border_style` | `rounded` | proposta aprovada ("cantos arredondados") |
| `branding_settings.font_family` | `lato` | decisão do usuário, 2026-11-30 |
| `branding_settings.logo`, `branding_settings.icon` | **não enviados** | C-2 / D-2 |

## Testes (TDD, com vermelho real)

1. **`tests/server/gatewayStripe.test.ts`, caso "criarSessao envia EXATAMENTE os parâmetros da spec..."**
   (existente, F11): o `toEqual` do objeto inteiro ganha
   `branding_settings: { display_name: 'Pizzaria Dona Massa', button_color: '#A62B1F', background_color: '#F6EDDC', border_style: 'rounded', font_family: 'lato' }`,
   com os valores **literais** (não importados da constante; senão o teste aceitaria qualquer valor que
   a constante tivesse). Acrescentar também: `Object.keys(params.branding_settings ?? {}).sort()` igual a
   `['background_color', 'border_style', 'button_color', 'display_name', 'font_family']` (prova que `logo` e
   `icon` não vão). A guarda de dado pessoal já existente (`JSON.stringify(params)` sem nenhum
   `DADOS_PESSOAIS_FICTICIOS`) continua no mesmo caso.
   **Vermelho esperado antes do código:** o `toEqual` falha porque `params` não tem `branding_settings`.
2. **`tests/server/marcaCheckout.test.ts` (novo, `// @vitest-environment node`):**
   - lê `src/styles/tokens.css` (caminho a partir da raiz, como `guardas.test.ts:10`) e resolve um token
     seguindo `--x:var(--y)` até um valor `#RRGGBB`. **Formato real do arquivo, que o resolvedor tem de
     aceitar:** várias declarações na MESMA linha, separadas por `;`, sem espaço depois do `:` (ex. L18
     `--surface-page:var(--massa-100);--surface-card:var(--branco);...` e L11
     `--molho-900:#5C1710;--molho-700:#8C2318;--molho-600:#A62B1F;...`), e `var(--x)` também aparece
     DENTRO de valor composto (L25 `--focus-ring:0 0 0 3px var(--molho-100),0 0 0 5px var(--molho-500);`).
     Por isso o resolvedor lê declaração por declaração (não linha por linha), aceita espaço opcional
     depois do `:`, segue só valor que é EXATAMENTE `var(--y)` ou `#RRGGBB`, e falha (não devolve parcial)
     com qualquer outra forma, como o `--focus-ring`;
   - `Object.keys(CORES_DA_MARCA).sort()` é exatamente `['--action-primary', '--surface-page']` (o
     mapeamento da decisão 1 e 2 não pode ser trocado em silêncio);
   - para cada `[token, hex]` de `CORES_DA_MARCA`: o hex resolvido de `tokens.css`, em maiúsculas, é igual
     ao `hex` em maiúsculas;
   - `MARCA_DO_CHECKOUT.button_color === CORES_DA_MARCA['--action-primary']` e
     `MARCA_DO_CHECKOUT.background_color === CORES_DA_MARCA['--surface-page']`;
   - o resolvedor **falha** com token inexistente (`'--token-que-nao-existe'`): o teste não pode passar por
     não achar nada.
   **Vermelho esperado antes do código:** falha de import (`CORES_DA_MARCA` não existe). Como esse vermelho
   é fraco, o dev registra também a **prova por mutação** depois do verde: trocar `'#A62B1F'` por
   `'#A62B20'` na constante deixa este teste vermelho (e o caso 1 também); reverter.
3. Nada mais muda: `gatewayStripe.padrao.test.ts`, `guardas.test.ts`, os testes de rota, o E2E e as réguas
   de paridade continuam como estão (F12) e têm de seguir verdes.
4. `npx tsc -b` limpo é obrigatório, mas **não prova os valores**: os tipos de `border_style` e
   `font_family` são abertos (F4), então um erro de digitação compila. Quem garante `'rounded'` e `'lato'`
   (e os demais valores) é o `toEqual` com valores literais do caso 1. A aceitação pela API só a
   verificação manual prova.

## Confidencialidade

- `branding_settings` só leva o nome da EMPRESA, cores, cantos e fonte. **Nenhum dado pessoal** (nome,
  telefone ou CPF do cliente) entra em `branding_settings` nem em qualquer outro parâmetro da sessão; a regra
  da spec F3 (dúvida 5) segue inalterada e o caso 1 dos testes continua provando isso.
- O nome "Pizzaria Dona Massa" é da empresa fictícia, não do cliente.
- **Referência cruzada:** a tabela campo a campo de dados pessoais enviados ao Stripe, da spec F3
  (`docs/superpowers/specs/2026-11-27-pagamento-stripe-design.md`, dúvida 5, ~L130-145), ganha
  implicitamente a linha `branding_settings.*` → nome da empresa, cores, cantos e fonte → **não é dado
  pessoal**. Esta spec não edita a F3; vale esta linha como o acréscimo.
- Nenhum log novo. O log de falha continua só com `type/code` (`gatewayStripe.ts:86-95`).
- Nenhum segredo novo. A verificação manual usa o `.env` do sandbox já existente; prints dessa verificação
  só com dados fictícios (CPF `123.456.789-09`, se o campo for usado; cartão de teste da doc do Stripe).

## Verificação manual no sandbox (sessão principal, depois do gate)

Com o app e o `stripe listen` já rodando (o usuário cuida disso), fazer um pedido com dados fictícios e
clicar em "Confirmar pedido". Na página do Stripe, conferir:

1. o topo mostra **"Pizzaria Dona Massa"** (o que acontece com o prefixo "Área restrita de" está em
   "Afirmações que NÃO verifiquei");
2. o botão de pagar em vermelho molho (`#A62B1F`) e o fundo creme (`#F6EDDC`);
3. a fonte Lato e os cantos arredondados;
4. o selo "Área restrita" continua lá (esperado, C-1);
5. pagar com o cartão de teste e chegar em "Pedido confirmado" (a marca não pode quebrar o fluxo).

**Critério de fechamento.** Esta spec só passa a `<!-- pipeline: fechado -->` depois que os itens 1 a 5
acima forem conferidos e registrados. **Quem registra:** a sessão principal (é ela quem conduz a
verificação com o usuário). **Onde:** numa seção `## Resultado da verificação manual`, acrescentada nesta
spec logo antes de "Assinaturas do pipeline", com data, um resultado por item (`ok` / `diverge: <o que se
viu>`) e a resposta observada para as afirmações não verificadas 1, 3, 4 e 5. Item 1 a 3 com `diverge`
volta para esta spec (decisão do PO), não para o dev.

**Se a API recusar algum campo.** A criação da sessão falha INTEIRA: o formulário mostra o alerta de
PG-3 e o terminal mostra `[pagamento] stripe_falhou <type>/<code>`. Nenhum pedido consegue pagar enquanto
isso durar. Então:
1. a sessão principal registra a recusa (`type/code`, sem `message`) em "Resultado da verificação manual";
2. abre-se uma **nova rodada de dev** que retira o campo recusado de `MARCA_DO_CHECKOUT` (e do `toEqual`
   do caso 1); se não der para isolar qual campo foi recusado, retira `branding_settings` inteiro de
   `params`;
3. o item retirado vira `corta` na tabela "Escopo", com o motivo "recusado pela API em <data>",
   e o ajuste correspondente pode ir para o Dashboard (D-1/D-2).
Não se deixa a criação de sessão quebrada esperando decisão: retirar é a ação padrão, decidida aqui.

## Arquivos que o dev toca

| Arquivo | Mudança |
|---|---|
| `server/gatewayStripe.ts` | exporta `CORES_DA_MARCA` e `MARCA_DO_CHECKOUT`; `params` ganha `branding_settings: MARCA_DO_CHECKOUT` |
| `tests/server/gatewayStripe.test.ts` | caso 1 de "Testes" (atualiza o `toEqual` e acrescenta o assert das chaves) |
| `tests/server/marcaCheckout.test.ts` | novo, caso 2 de "Testes" |

Nenhum outro. Nenhum caminho compartilhado (constituição, "Caminhos compartilhados").

## Inventario de paridade

Não se aplica: não há mockup e nenhuma tela do app muda (gate cruzado, eixo 3). A página do Stripe já foi
cortada da paridade na spec F3 (inventário F3, linha 3: "não é tela do app"). A conversão de cor para
token, que a régua faria, está no "Contrato" e é provada pelo teste do caso 2.

## Afirmações que NÃO verifiquei (atacáveis)

1. **Que a API do sandbox aceita `branding_settings` sem erro na versão da conta (`2026-11-18.endive`).**
   Indício a favor: o SDK 23.2.0 fixa essa mesma versão de API (F2) e os tipos dele trazem o campo (F3).
   Não chamei a API (fora do escopo do brief). A prova é a verificação manual.
2. **Que a chave restrita (`rk_test_`) com permissão de escrita em Checkout Sessions basta para enviar
   `branding_settings`.** Não achei na doc menção a permissão extra.
3. **Que `display_name` tira o "Área restrita de" do topo.** A doc diz que o campo substitui o nome no
   topo (F5), mas não diz como o sandbox compõe esse prefixo. Pode ser que o prefixo continue, ou que o
   título da aba do navegador continue mostrando o nome do sandbox. Se continuar, o caminho é D-1
   (Dashboard), não código.
4. **Onde exatamente o Stripe aplica `background_color` na página inteira** (a página toda ou só a coluna
   do resumo) e se ajusta a cor do texto do botão para contraste. A doc não detalha. Só a verificação
   manual mostra.
5. **O efeito de `'rounded'` em cada elemento** (botão, campos). A doc não descreve.

## Self-review (superpowers:brainstorming, "Spec Self-Review")

> Nota de gate: a skill `superpowers:brainstorming` **não foi invocável** pela ferramenta `Skill` nesta
> sessão de subagente ("Unknown skill"). Li o checklist direto do arquivo da skill (plugin `superpowers`
> 6.3.0, `skills/brainstorming/SKILL.md:211-219`) e o apliquei.

1. **Placeholder:** nenhum TBD/TODO; todos os valores são literais.
2. **Consistência:** os valores do Contrato, da tabela de valores e do caso 1 dos testes batem
   (`#A62B1F`, `#F6EDDC`, `rounded`, `lato`, `Pizzaria Dona Massa`). A decisão 6 (constante em
   `gatewayStripe.ts`) bate com "Arquivos que o dev toca" e com a guarda F10.
3. **Escopo:** uma fatia, 3 arquivos, um plano curto.
4. **Ambiguidade:** fundo (decisão 1), cantos (decisão 3) e o lugar da constante (decisão 6) estão fixados.
   A comparação de hex é em maiúsculas dos dois lados (caso 2), para não depender da caixa em `tokens.css`.

## Resultado da verificação manual

**2026-12-02, sessão principal.** O dev server foi reiniciado (Passo 3.2a) em 2026-11-30 e o gate
estava verde (511 unit/servidor + 19 E2E). O pedido foi feito no sandbox com dados fictícios por um
navegador automatizado (Playwright, viewport 1280x720, script fora do repositório), cartão de teste
`4242 4242 4242 4242`. Os prints ficaram só no scratchpad da sessão, fora do repositório. O usuário
ainda não conferiu com os próprios olhos.

| Item | Resultado |
|---|---|
| 1. Topo mostra "Pizzaria Dona Massa" | ok: topo "Pizzaria Dona Massa" e título "Pagar Pizzaria Dona Massa", sem o prefixo |
| 2. Botão vermelho molho e fundo creme | ok: botão "Pagar" vermelho; coluna do resumo (esquerda) creme |
| 3. Lato e cantos arredondados | ok: fonte Lato em toda a página; cantos levemente arredondados no botão e nos campos |
| 4. Selo "Área restrita" continua | ok (esperado, C-1) |
| 5. Pagar e chegar em "Pedido confirmado" | ok: sessão `complete`/`paid`, 5700 BRL; `stripe listen` entregou `checkout.session.completed` com `[200]`; o app mostrou "Pedido confirmado", com URL limpa |

Afirmações que NÃO verifiquei:
- **1. A API aceita `branding_settings`:** confirmada. `stripe checkout sessions retrieve` devolveu os 5 campos gravados, com `icon` e `logo` nulos.
- **2. Chave restrita `rk_test_`:** continua não verificada, porque o `.env` usa uma `sk_test_` do sandbox.
- **3. Prefixo "Área restrita de":** sai do topo e do título da página, mas o título da aba do navegador continua "Área restrita de Pizzaria Dona Massa", porque vem do nome da conta.
- **4. Onde fica o fundo:** `background_color` pinta só a coluna do resumo. A coluna do pagamento continua branca.
- **5. Cantos:** `'rounded'` dá cantos levemente arredondados ao botão e aos campos, e o botão não fica em pílula.

## Assinaturas do pipeline
<!-- pipeline: fechado -->

| papel | data | evidencia | veredito |
|---|---|---|---|
| especificador | 2026-11-30 | docs/superpowers/specs/2026-11-30-marca-checkout-stripe-design.md | - |
| revisor-spec | 2026-11-30 | gate cruzado ok (Design n/a justificado: inventario F3 L1128); corrigir: (1) F4/Testes item 4 afirmam lista fechada, mas BorderStyle/FontFamily terminam em OtherString (Sessions.d.ts:3098-3099), tsc nao pega typo; (2) verificacao manual no sandbox sem criterio de fechamento nem registro, e campo recusado derruba toda sessao; notas: (3) tokens.css sem espaco e varias declaracoes por linha, (4) tabela de dados pessoais da F3 sem branding_settings, (5) arvore ja com arquivos modificados, dev registra o estado de antes; base: vitest gatewayStripe+guardas 35/35 verde | aprova |
| especificador | 2026-11-30 | docs/superpowers/specs/2026-11-30-marca-checkout-stripe-design.md (correcoes 1-4 do revisor-spec: F4/Testes 4 tipos abertos por OtherString, shared.d.ts:160; criterio de fechamento + registro da verificacao manual + retirada de campo recusado; formato real de tokens.css no caso 2; referencia cruzada a tabela de dados pessoais da F3) | - |
| planejador | 2026-11-30 | docs/superpowers/plans/2026-11-30-marca-checkout-stripe.md | - |
| revisor (plano) | 2026-11-30 | bloqueia: (1) Task 3.2 verifica no dev server 3100 ja rodando, mas o contexto/gateway e criado uma vez e cacheado (server/pluginPagamento.ts:15-16,44; server/app.ts:64) -> sem reinicio do npm run dev pelo usuario a pagina sai sem branding e o diverge vai errado ao PO; M-6: item no checklist do brief exigindo reinicio do dev server apos mudanca em server/**; corrigir: (2) server/ e tests/server/ sao untracked (git status mostra so ?? server/, ?? tests/server/): Passos 0.1/2.6 sem dentes e 2.4.5 git diff vazio -> usar --untracked-files=all + hash dos arquivos de server/ e tests/server/ + grep no lugar de git diff; contagem 46->47 (o proprio plano); (3) Restricoes globais proibem docs/** mas o Passo 2.7 manda o dev gravar na spec -> excecao explicita para a propria linha; nota: (4) mutacao so em --action-primary; conferido: resolvedor do Passo 1.2 rodado por node contra tokens.css real (72 decl., hex ok, 3 erros ok, mutacao ok), formas de tipo do plano com tsc exit 0 no scratchpad, base vitest 3 arquivos 36/36 verde, guardas F10 intacta, sem dado pessoal, sem caminho compartilhado | bloqueia |
| planejador | 2026-11-30 | docs/superpowers/plans/2026-11-30-marca-checkout-stripe.md (correcoes do revisor (plano): (1) Passo 3.2a reinicio do npm run dev pela sessao principal antes da verificacao manual, com motivo e aviso de que zera pedidos em memoria; proposta de item M-6 para pipeline-de-papeis.md registrada em "Para a sessao principal", nao aplicada (caminho compartilhado); (2) Passos 0.1/2.6 com git status --untracked-files=all + git hash-object de server/ e tests/server/, 2.4.6 com grep no lugar de git diff, contagens medidas de novo: 60->61 linhas, tests/server 160->170 em 7->8 arquivos; (3) excecao da propria linha de assinatura do dev nas restricoes globais; (4) mutacao tambem em --surface-page #F6EDDD) | - |
| revisor (plano) | 2026-11-30 | re-revisao pos-fix: (1) Passo 3.2a reinicio do npm run dev antes da verificacao, causa citada (pluginPagamento.ts:15-16,44; app.ts:64), proposta M-6 nao aplicada por ser caminho compartilhado - ok; (2) git status --untracked-files=all = 60 linhas, hash-object+paste roda e da 13 arquivos com hashes de referencia batendo (gatewayStripe.ts 0388e5bd, gatewayStripe.test.ts 643b7bbf), vitest tests/server 7 arquivos 160/160 verde, meta 61 linhas e 8/170 coerente, grep do 2.4.6 valido - ok; (3) excecao da propria linha de assinatura nas restricoes - ok; (4) mutacao #F6EDDD derruba it.each e toEqual - ok; nota: (5) 3.2a/M-6 dizem que a sessao principal reinicia, mas o processo e do usuario: pedir ao usuario; nada novo quebrado | aprova |
| dev | 2026-11-30 | server/gatewayStripe.ts, tests/server/gatewayStripe.test.ts, tests/server/marcaCheckout.test.ts (novo); vermelho: gatewayStripe.test.ts 1 falha (criarSessao envia EXATAMENTE..., branding_settings ausente no toEqual) e marcaCheckout.test.ts falha de coleta (TypeError: Cannot convert undefined or null to object em Object.entries(CORES_DA_MARCA)); verde: 4 arquivos 46/46 (2.3) e tests/server 8 arquivos 170/170 (2.5); mutacao #A62B20: 2 falhas (it.each --action-primary e criarSessao toEqual button_color); mutacao #F6EDDD: 2 falhas (it.each --surface-page e criarSessao toEqual background_color); revertidas (grep: 1 linha #A62B1F, 1 linha #F6EDDC); hashes antes/depois: so gatewayStripe.ts e gatewayStripe.test.ts mudam + marcaCheckout.test.ts novo, 11 identicos; status 60->61 linhas; tsc exit 0 | - |
| revisor (PR) | 2026-11-30 | sem achado bloqueante; conferido: hashes git hash-object batem (gatewayStripe.ts b942f843, gatewayStripe.test.ts 2a1a9a73, marcaCheckout.test.ts 958373f8), outros 11 de server/ tests/server/ tests/apoio/ com mtime 2026-11-27, status 61 linhas; valores = Contrato sem logo/icon (gatewayStripe.ts:25-37,144); toEqual literal + chaves exatas (gatewayStripe.test.ts:164-178), guarda de dado pessoal intacta (:179-183); marcaCheckout.test.ts = Passo 1.2; sem console novo, sem dado pessoal, sem caminho compartilhado, guarda F10 verde; vitest tests/server 8/170 verde, tsc exit 0; notas: (1) "11 identicos" conferido por mtime, nao por hash de antes; (2) .env com mtime 2026-11-30, fora da entrega, refazer GATE item 6 antes da Task 3; (3) bloco resolvedor passa sem a feature, os dentes estao em :77-88 + mutacao | aprova |
| testador | 2026-11-30 | premissas atacadas: vitest tests/server 8/170 verde, npm test 38/511 verde, tsc -b exit 0, lint exit 0 (1 warning em vite.config.ts, fora do escopo); valores literais = spec (gatewayStripe.ts:25-37,144; toEqual literal + Object.keys); 6 mutacoes proprias em gatewayStripe.ts todas pegas (latto, display_name, pill, logo extra, --surface-page #FFFDF8 = 2 falhas, dado do pedido em branding_settings), revertidas byte a byte (hash b942f843 + cmp identico); tsc aceita 'latto' (F4 confirmado); sem dado pessoal em params (DADOS_PESSOAIS_FICTICIOS inclui CPF); guardas.test.ts verde; resolvedor le src/styles/tokens.css real (L11,12,18,20,25,33); so os 3 arquivos mudaram em 2026-11-30 (status 61 linhas); CPF em console no E2E nao verificavel (E2E fora do brief); paridade visual: nao se aplica (sem mockup, nenhuma tela do app tocada; regua checkout.paridade.mjs nao roda com a 3100 ocupada: Port 3100 is already in use, exit 2) | confirma |
