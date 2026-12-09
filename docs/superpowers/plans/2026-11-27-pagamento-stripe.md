# Pagamento do pedido com Stripe Checkout hospedado — Plano de implementação

> **Para o agente executor:** sub-skill obrigatória: `superpowers:executing-plans` (um único subagente `dev`,
> tasks em sequência), com `superpowers:test-driven-development` em cada task e
> `superpowers:verification-before-completion` na Task 15. Os passos usam checkbox (`- [ ]`). Planejador, 2026-11-27
> (3ª versão: 2ª depois do bloqueio do revisor do plano e das decisões PL-1, L-1 e L-2; retoque dos achados 8 a 11
> da re-revisão, que aprovou).
> A skill `superpowers:writing-plans` NÃO estava invocável na sessão do planejador: este plano segue à mão o
> formato de `docs/superpowers/plans/2026-10-02-checkout-cpf.md`.

**Objetivo:** ao clicar em "Confirmar pedido", o cliente paga numa página hospedada pelo Stripe (sandbox) e só
depois vê "Pedido confirmado". O valor cobrado é recalculado no servidor pelo catálogo, e o pedido só é dado como
pago quando o Stripe confirma ao servidor (webhook assinado ou consulta na volta).

**Arquitetura:** as regras novas ficam em `src/domain` (`cobranca.ts`, mais uma função em `cardapio.ts` e uma em
`moeda.ts`). Uma API local mínima nasce em `server/` e roda DENTRO do dev server do Vite, por um plugin
(`server/pluginPagamento.ts`) que entrega `/api/**` a `server/entradaNode.ts` → `server/app.ts` (rotas sobre
`Request`/`Response`) → `server/pedidos.ts` (casos de uso e estado em memória) → porta `GatewayPagamento`
(`server/gateway.ts`). O adaptador real (`server/gatewayStripe.ts`) é o ÚNICO arquivo que importa o pacote
`stripe`. O navegador fala com a API por `src/servicos/pagamento.ts`; o `App` recebe esses serviços por prop, para
os testes injetarem dublês. O E2E roda num dev server próprio, em modo `e2e`, na porta 3102, com o gateway dublado.

**Stack:** React 19.2, Vite 8.1.5, TypeScript 6.0, Vitest 4.1 + Testing Library (jsdom 29), Playwright 1.61,
oxlint, Node 24.12, SDK `stripe` `^23.2.0` (instalado na Task 2). Windows. Sem branch/commit por papel (D1 como
regra de fluxo).

**Spec (ler junto, por inteiro):** `docs/superpowers/specs/2026-11-27-pagamento-stripe-design.md`. Ler com atenção:
"Decisões do usuário" (PG-1 a PG-6, C1-C15, H1-H9: **não se reabrem**), "Confidencialidade", "Domínio",
"Servidor", "Front", "Segurança", "Tasks", "Ordem e critério de régua", "Testes" e "Afirmações que NÃO verifiquei".

**Raiz do projeto:** `C:\AI-Projects\Conquest One\pizzaria-dona-massa`. Todos os caminhos abaixo são relativos a ela.

**Mockups:** não há mockup novo (a página de pagamento é do Stripe; os estados novos têm decisão do PO em PG-3,
PG-5 e PG-6). Nenhum papel deste plano lê design.

---

## Como este plano foi conferido (e o que NÃO foi)

O planejador montou uma réplica do projeto no scratchpad (cópia de `src/`, `tests/` e das configs, com o
`node_modules` do projeto por junção) e escreveu nela todo o código e todos os testes deste plano, na ordem das
tasks. Os blocos de código abaixo são esses arquivos, copiados por script. Os textos literais da spec (T10 e caso
E2E 10) também entram por script, direto do arquivo da spec. Medido na réplica em 2026-11-27, depois das correções
pedidas pelo revisor do plano:

- `npx vitest run`: **488 testes em 37 arquivos**, todos verdes (base: 247 em 26). `npx tsc -b`: exit 0, com os
  três projetos TS, **compilando `server/gatewayStripe.ts` contra os tipos reais do `stripe@23.2.0`** (pacote
  extraído no scratchpad compartilhado, usado só para os tipos). `npx oxlint`: só o *warning* preexistente
  `vite.config.ts:1:1 triple-slash-reference`.
- Vermelho observado antes do código: domínio (7 falhas + módulo inexistente), `pedidos.test.ts` (módulo
  inexistente), `ui/Button` (1), `PaginaCartao` e `AvisoPagamento` (módulo inexistente), `CheckoutPage` (6) e
  `App` (26).
- Mutações observadas: as duas da spec em `pedidos.test.ts`; `console.error(corpo)` e a retirada da conferência de
  `Origin` em `app.test.ts`; a troca de `constructEvent` por `JSON.parse`; a retirada do "falha fechado" em
  `gatewayStripe.ts`; a volta do `contextoPendente = null` no `catch` do plugin; a troca do separador em
  `chaveDoItem`; `console.info(dados)`, `console.info(dados.telefone)` e `console.info(new Error(dados.telefone))` no
  `CheckoutPage`; `console.error(new Error(<corpo>))` no caminho 400 de `server/app.ts`; a fábrica padrão do
  cliente sem as opções da L-2; a invalidação retirada de `irParaHome`; sete mutações no `App`
  (cinco do retorno e duas da L-1); as três obrigatórias de `guardas.test.ts`.
- `PedidoConfirmado` refatorado: o HTML renderizado (jsdom, `container.innerHTML`, 3466 bytes) é idêntico byte a
  byte ao de antes.
- Plugin + `ssrLoadModule` exercitados SEM abrir porta (`createServer` em `middlewareMode`, requisições falsas
  entregues a `server.middlewares.handle`), nos modos `e2e` e `development`. Com `server.cors: false` no
  `vite.config.ts`, o preflight de outra porta de `localhost` cai no 404 do plugin e nenhuma resposta leva
  cabeçalho `Access-Control-*`; a opção sobrevive a um `createServer({ server: { port } })` (é o que as réguas e o
  `scripts/screenshot.mjs` fazem).

**Limites, para ninguém confiar além do que foi provado:**

1. **O SDK `stripe` não foi EXECUTADO.** Os TIPOS são os reais (`tsc` verde contra o `stripe@23.2.0`: `ui_mode:
   'hosted_page'`, `integration_identifier`, `product_data.description`, `timeout`, `maxNetworkRetries`,
   `constructEvent` e `Stripe.Event` existem com esses nomes). Em tempo de execução, `gatewayStripe.test.ts` e os
   demais testes rodaram contra um **esboço do pacote escrito pelo planejador**. A execução real é do dev: passos
   2.3 e 4.4.
2. **Nenhum E2E foi executado** (o planejador não sobe dev server). `tests/e2e/checkout.spec.ts` e
   `tests/e2e/apoio/pagamento.ts` foram só compilados (`npx tsc -b`) e listados (`npx playwright test --list`:
   19 testes em 3 arquivos, 11 em `checkout.spec.ts`). O comportamento do Playwright nos pontos sensíveis foi lido
   no fonte instalado, não observado (tabela "Verificações antecipadas").
3. **Nada aqui usou chave real, `.env` nem rede.**

**Pendência explícita do dev — vermelho que o planejador NÃO observou.** Em quatro suítes o código da réplica
foi escrito junto do teste, então o planejador não viu o teste falhar antes do código: `gatewayStripe.test.ts`,
`app.test.ts`, `entradaNode.test.ts` e `servicos/pagamento.test.ts` (e, depois das correções, também
`pluginPagamento.test.ts`). O dev tem de VER esse vermelho, pelo motivo escrito, nos passos **4.3, 5.2, 6.2, 7.2
e 8.2**, e colar a linha da falha no relatório. Sem essa linha, a task correspondente não está pronta.

---

## Pendências e decisões do planejador

### PL-1 — DECIDIDA: CORS do dev server do Vite desligado

Achado do planejador na 1ª versão deste plano; a spec o registrou na seção "PL-1: CORS do dev server do Vite", com
a decisão `[PL-1 → desligar, coordenador, 2026-11-27]`: **`server.cors: false` em `vite.config.ts`, em todos os
modos**. Não é mais pendência nem passo condicional.

O fato, para quem ler o código: o Vite 8.1.5 registra o próprio middleware de CORS ANTES dos `configureServer` dos
plugins (`node_modules/vite/dist/node/chunks/node.js:26011-26012`, ganchos de plugin em `:26020`) e, no padrão,
aceita qualquer porta de `localhost`/`127.0.0.1`. Sem `cors: false`, o preflight de `http://localhost:5173`
recebe 204 do Vite com `Access-Control-Allow-Origin` e nem chega ao plugin, e as respostas `GET` de `/api/**` saem
com esse cabeçalho.

Onde isso está no plano: o `vite.config.ts` do passo 7.3 já nasce com `cors: false`; o caso E2E 10 da spec é
escrito no passo 7.2 (vermelho: 204), fica verde no 7.4 e tem a mutação obrigatória no passo 7.5. Os testes de
`app.test.ts` sobre `OPTIONS` continuam valendo para `tratar`, mas a prova do servidor real é o caso 10.

### Decisões do planejador (atacáveis; nenhuma reabre decisão do usuário)

| # | Decisão | Motivo |
|---|---|---|
| PL-2 | `ErroAssinatura`, `ehErroAssinatura` e `EVENTOS_DE_PAGAMENTO` moram em `server/gateway.ts` | A rota precisa reconhecer o erro sem importar o adaptador. Reconhecimento pelo `name`, não por `instanceof`: o Vite recarrega os módulos do servidor e a classe muda de identidade |
| PL-3 | `server/app.ts` NÃO importa `server/gatewayStripe.ts`: `criarContexto` recebe a fábrica (`criarGatewayStripe`) sempre por injeção, e quem a injeta é o plugin, por `ssrLoadModule` | É a forma do teste da spec (`criarContexto({ ..., criarGatewayStripe: espião })`) e deixa `app.test.ts` sem o SDK |
| PL-4 | Webhook responde 503 também quando a chave foi recusada (gateway nulo), não só sem `STRIPE_WEBHOOK_SECRET` | Lacuna da spec. Sem gateway nenhum pedido pode existir; "não configurado" é a resposta honesta |
| PL-5 | `[pagamento] chave_recusada` é logado a cada 503 de `POST /api/pedidos`, inclusive com a chave ausente | A spec não diz quando logar; "vazio" está na lista de valores recusados |
| PL-6 | `entradaNode` repassa a `tratar` SÓ `content-type`, `origin` e `stripe-signature`; `atender` tem um 5º parâmetro opcional `tratarFn` (padrão `tratar`) | São os três cabeçalhos que a spec manda repassar; `Host` e cookies ficam de fora. O 5º parâmetro é o único jeito de testar "`tratar` que lança" (o `tratar` real nunca lança) |
| PL-7 | Os formatos de `session_id` e de `ref` (regex) existem em `server/app.ts` E em `src/servicos/pagamento.ts` | `src/**` não pode importar `server/**` (guarda da T9) e os dois textos estão literais na spec. Não é regra de negócio |
| PL-8 | O segredo fictício de webhook mora em `tests/apoio/assinarWebhook.ts` (`SEGREDO_WEBHOOK_FICTICIO`); nasce um arquivo de apoio a mais, `tests/apoio/gatewayFalso.ts` | O dublê do modo `e2e` e o helper do Playwright leem o mesmo segredo sem um importar o outro. `gatewayFalso.ts` evita repetir o dublê em 3 suítes; a pasta já está no `include` do `tsconfig.server.json` da spec |
| PL-9 | O efeito de retorno do `App` tem `servicos` nas dependências, além de `retornoInicial` e `retornoAtivo` | Sem ele o oxlint acusa `react-hooks/exhaustive-deps` (*warning* novo). `servicos` é estável: o comportamento é o da spec |
| PL-10 | Gateway que REJEITA dá 502; gateway que LANÇA de forma síncrona dá 500 | É o que os dois testes da spec pedem. Por isso `criarPedido` e `consultarConfirmacao` só envolvem em `try` o `await` da promessa |
| PL-11 | `test.include` do Vitest, `tsconfig.server.json` e a referência em `tsconfig.json` entram na Task 3, não junto do plugin | Sem o `include` o Vitest não acha `tests/server/**` ("No test files found", observado). A spec põe tudo na T5 |
| PL-12 | `server/app.ts` exporta `respostaDeErro(status, codigo)`, usada também por `entradaNode.ts` | O 413 e o 500 escritos por `atender` saem com o mesmo corpo e o mesmo `content-type`, sem repetir o literal |
| PL-13 | Ordem das recusas em `POST /api/pedidos`: 403 → 415 → 413 → 503 → 400 | A spec lista os status sem ordem. Origem e tipo são recusados antes de ler o corpo |
| PL-14 | O log `[pagamento] stripe_falhou <type>/<code>` mora no adaptador; `type`/`code` que não sejam identificador simples viram `-` | Só o adaptador conhece o erro do SDK; a rota recebe uma rejeição de mensagem fixa |
| PL-15 | Helper do E2E: `pagar(page, request, { rotuloDoBotao, totalCentavos })` | A spec escreve `{ totalCentavos }`; o rótulo evita casar o botão por regex |
| PL-16 | O plugin tem teste unitário (`tests/server/pluginPagamento.test.ts`), com servidor falso e import dinâmico por caminho em variável | Pedido do revisor do plano (o plugin zerava o estado em qualquer falha). O import dinâmico mantém o plugin em UM projeto TS (o `tsc` não o segue; conferido). A spec já registra o teste (Servidor > "Fronteira de tipos" e Testes > `pluginPagamento.test.ts`); os cinco comportamentos que ela lista estão cobertos |
| PL-17 | `ClienteStripe` e `SessaoLida` são formas mínimas do SDK, com `payment_status: string`; `statusDe` converte qualquer status fora de `paid`/`no_payment_required` em `unpaid` | No SDK 23.2.0 `PaymentStatus` é união aberta (`esm/resources/Checkout/Sessions.d.ts:618`). Falha fechado: status que o servidor não conhece nunca confirma pedido |
| PL-18 | Os testes de REJEIÇÃO da L-1 são **(guarda)** | Medido: sem a checagem da tentativa eles já passam, porque o `CheckoutPage` desmontado engole a rejeição. Fixam o texto normativo; os dentes estão nos casos "RESOLVER" e "confirmar de novo" |
| PL-19 | A L-1 invalida a tentativa em `voltarAoCardapio` (o `onVoltar` do `CheckoutPage`) e em `irParaHome`; `handleConfirmar` abre uma tentativa nova a cada chamada | É o desenho da spec (`useRef` com contador no `App`). Abrir tentativa nova a cada confirmação é o que faz "voltar e confirmar de novo" redirecionar uma vez só |
| PL-20 | Nasce `tests/server/gatewayStripe.padrao.test.ts`, que troca o pacote `stripe` por um construtor que só anota os argumentos (`vi.mock`) | A L-2 só provava a fábrica INJETADA: trocar o padrão para `new Stripe(chave)` passava. O `vi.mock` vale para o arquivo inteiro, e `gatewayStripe.test.ts` precisa da biblioteca de verdade para a assinatura: por isso o arquivo separado. Sem rede e sem chave real |
| PL-21 | As guardas de console juntam `String(a)` e `JSON.stringify(a)` de cada argumento | `JSON.stringify(new Error(x))` dá `{}` e `String({})` dá `[object Object]`: cada forma sozinha é cega a um dos dois (achado 8 do revisor do plano) |

### Outras lacunas da spec (relatadas; não travam)

- **Régua do Cardápio no critério do dev:** ela sobe o próprio Vite na 3100 (`strictPort`), e hoje há um dev server
  nessa porta. Ver o passo 15.3.
- **`tratar` com 2 ou 3 argumentos:** a seção Testes escreve uma vez `tratar(new Request(...), ctx)`; o resto da
  spec usa três. O plano usa `tratar(request, ctx, porta)`.

---

## Verificações antecipadas

### Já feitas pelo planejador (2026-11-27)

| # | Dúvida da spec ("Afirmações que NÃO verifiquei") | Como foi conferido | Resultado |
|---|---|---|---|
| V-1 | `tests/unit/setup.ts` (jest-dom) roda em arquivo com `// @vitest-environment node`? | Sonda em `tests/server/` na réplica | Roda. `window` é `undefined`; `Request`/`Response` globais existem. Não precisa de `test.projects` |
| V-2 | O Vitest carrega `vite.config.ts` em forma de função, com `loadEnv` e o plugin? | Suíte inteira na réplica | Sim: 488 verdes. O `configureServer` do plugin só registra um middleware |
| V-3 | `tsconfig.server.json` (`bundler`) + plugin em `tsconfig.node.json` (`nodenext`) compilam? | `npx tsc -b` na réplica | Exit 0. O import em `vite.config.ts` tem de ter a extensão: `'./server/pluginPagamento.ts'` |
| V-4 | `ssrLoadModule` carrega `server/app.ts` + `src/domain` (imports sem extensão) sem config extra? `server.httpServer.address()` no middleware? | `createServer` em `middlewareMode`, sem porta | Carrega nos modos `e2e` e `development`; o `Contexto` sobrevive entre requisições. Em `middlewareMode` a porta sai 0, o que é esperado: **a porta resolvida de verdade só é provada no E2E** (passo 12.6, teste "cancelado") |
| V-5 | `new Request` do Node preserva `Origin` e `Host` dados pelo teste? Corpo em bytes sem `Content-Type` automático? | Sonda na réplica | Sim nos dois |
| V-6 | `vite --mode e2e --port 3102 --strictPort` aceita as três flags? | `node_modules/vite/dist/node/cli.js:703-704` | Aceita (`-m, --mode`, `--port`, `--strictPort`). Não executado |
| V-7 | `request.post` do Playwright manda o corpo byte a byte? | `node_modules/playwright-core/lib/coreBundle.js:57803-57810` | Com `data: Buffer`, sim (`postDataBuffer = options.data`). Com `data: string` e `content-type` JSON, a string é tratada como JSON. Por isso o helper manda `Buffer` |
| V-8 | Middlewares do Vite que rodam antes do plugin | `chunks/node.js:26010-26020` | CORS e validação de `Host`. Ver PL-1. O `stripe listen` encaminha para `localhost:3100`, que passa na validação de `Host` |
| V-9 | StrictMode: o retorno funciona com o efeito executado duas vezes? | `App.test.tsx` sob `<StrictMode>` na réplica | 3 testes verdes |
| V-10 | `PageTransitionEvent` no jsdom | Não foi preciso | O teste despacha `Object.assign(new Event('pageshow'), { persisted })` |
| V-11 | `git ls-files` no ambiente de teste; o repositório atual casa algum padrão das guardas? | Padrões rodados sobre os 113 arquivos listados pelo git | Nenhum arquivo casa o padrão de segredo, nenhum `src/**` casa as guardas de fronteira; `git check-ignore .env` responde (`.gitignore:39`) |
| V-12 | Tipos do SDK: `ui_mode: 'hosted_page'`, `integration_identifier`, `product_data.description`, `timeout`, `maxNetworkRetries`, `constructEvent`, `Stripe.Event`, `new Stripe(chave, opcoes)` | `npx tsc -b` na réplica com os tipos do `stripe@23.2.0` (pacote extraído no scratchpad compartilhado; só os tipos) | Exit 0. O único erro da 1ª versão do plano (`PaymentStatus` é união aberta) está corrigido no código (PL-17) |
| V-13 | `server.cors: false` sobrevive ao `createServer({ server: { port } })` das réguas e do screenshot? | Sonda sem porta, com `server.port` sobrescrito | `server.config.server.cors === false`; preflight de outra porta cai no 404 do plugin, sem cabeçalho CORS |

### Ficam para o dev, cedo, com o que fazer se falhar

| # | Onde | O que prova | Se falhar |
|---|---|---|---|
| V-SDK-1 | Passo 2.3 | `new Stripe('sk_test_local')` não lança; `constructEvent` verifica assinatura feita à mão, sem rede, e recusa a errada | **PARE e reporte** com a saída. O desenho do verificador (spec, "Adaptador") depende disso |
| V-SDK-2 | Passos 2.4 e 4.4 (`npx tsc -b`) | Os tipos do SDK INSTALADO aceitam os parâmetros da spec. O planejador já compilou o adaptador contra os tipos do `stripe@23.2.0` (exit 0) | Só falha se o `npm install` trouxer tipos diferentes: **PARE e reporte** com a versão e a mensagem. Não troque valor, não remova chave, não acrescente `as` |
| V-VITE-1 | Passo 7.4 | O dev server em modo `e2e` sobe na 3102, o plugin carrega os módulos (inclusive o pacote `stripe`, pelo dublê) e `/api/nada` responde JSON 404 | Leia a mensagem do terminal do Playwright. Se o erro for de carga do pacote `stripe` pelo `ssrLoadModule`, **PARE e reporte** (mexer em `ssr.external`/`ssr.noExternal` é decisão de configuração) |
| V-PW-1 | Passo 12.6 | `page.route` intercepta a navegação de topo para `https://checkout.stripe.com/**`; `page.url()` preserva o fragmento `#cancel=` | **PARE e reporte.** A alternativa da spec (rota `GET /api/__e2e/ultima-sessao` só em modo `e2e`) muda `server/app.ts` e volta ao planejador |
| V-PW-2 | Passo 12.6 | O navegador manda `Origin` no `fetch` POST de mesma origem (a `cancel_url` sai com `http://localhost:3102`) | Sem `Origin` a spec já cai em `http://localhost:<porta>`: o teste "cancelado" continua valendo. Se a URL vier com outra porta, **PARE e reporte** |

---

## Donos e ordem

| Ordem | Dono | Tasks | Critério para passar adiante |
|---|---|---|---|
| 1 | **dev** | 0 a 15 | `npm test`, `npx tsc -b`, `npm run lint` e `npx playwright test` verdes; régua do **Cardápio** em exit 0 (passo 15.3); relatório com as mutações |
| 2 | **testador** | T (T11 da spec) | `tests/paridade/checkout.paridade.mjs` em `mode: 'e2e'`, K-C pelo fluxo simulado, exit 0 nas linhas 1-71 da F2 |
| 3 | **sessão principal** | S (T12 da spec, gate, registro de portas) | `npm run gate` verde com evidência fresca; tabela de assinaturas completa |
| 4 | **sessão principal + usuário** | M (verificação manual no sandbox) | Não é critério de pronto do dev: depende de `.env` real e de `stripe listen` |

**Entre a entrega do dev e a Task T, NINGUÉM roda `tests/paridade/checkout.paridade.mjs`** (spec, "Ordem e critério de
régua"): nesse intervalo ela sobe o Vite em modo padrão e clica em "Confirmar pedido"; com `.env` real, falaria
com o Stripe de verdade.

---

## Restrições globais (valem para TODA task)

- **Sem commit por papel (D1 como regra de fluxo; D10 registra que o repositório tem remoto).** O checkpoint de
  cada task é a suíte afetada verde mais `npx tsc -b` com exit 0. No fim de cada task, anote os arquivos criados
  ou alterados para o relatório final. Não rode `git add`, `git commit` nem `git push`.
- **O dev NÃO roda `npm run gate`.** Roda os comandos de cada passo. Gate completo e régua do checkout ficam com a
  sessão principal e o testador.
- **O dev NÃO edita nem roda `tests/paridade/checkout.paridade.mjs`** (E-6c). A régua do Cardápio é só rodada
  (passo 15.3), nunca editada.
- **Tudo o que o dev prova usa dublê, sem rede.** Nenhum passo do dev precisa de `.env`, de chave do Stripe nem de
  `stripe listen`. O dev não cria `.env`, não roda `npm run stripe:listen` e não roda `npm run dev` (há um dev
  server do usuário na 3100). Se existir um `.env` na raiz, não o leia nem o imprima.
- **Caminhos compartilhados (M-8).** Só os que a spec autoriza LITERALMENTE, cada um repetido no passo que o toca:
  `package.json` (T2), `src/components/ui/Button.tsx` + `tests/unit/ui/Button.test.tsx` (PG-5 → A),
  `.gitignore` e `.env.example` (T9), `docs/fatos.md` e `design/design-system.md` (T10).
  **`docs/constitution.md` e `AI_HANDOFF.md` são da sessão principal (T12): o dev não os edita.** Nada mais em
  `src/components/ui/**`, nada em `src/styles/tokens.css`, `CLAUDE.md`, `docs/framework/**`, `docs/patterns/**`,
  `.claude/**`. Nenhuma dependência além de `stripe`.
- **Fora do escopo (não implementar):** assinatura, Connect, fatura, Customer/Product/Price, checkout embutido,
  Stripe.js, chave publicável, deploy, HTTPS, reembolso, `async_payment_failed`, `session.expired`, expirar sessão
  ao cancelar, persistência (disco, banco, `localStorage`, `sessionStorage`, cookie), endereço/CEP,
  `shipping_options`, imposto, mobile, login, `npm run screenshot`, mockup dos estados novos.
- **Copy literal** (UTF-8, acentos, travessão "—" e ponto médio "·" exatos): está nos blocos de código de cada
  task. Copie do plano, não redigite.
- **Segredo só por NOME** (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`). As chaves fictícias dos testes têm menos
  de 10 caracteres depois do prefixo, de propósito: não as "melhore".

## Instruções ao dev — checklist recorrente dos revisores (obrigatório)

1. **Vermelho real.** Todo teste marcado "(vermelho)" tem de FALHAR antes do código, pelo motivo escrito no passo.
   Proibido assert vazio, regex sobre o código-fonte ou fixture que já satisfaça o teste. Se um teste "(vermelho)"
   passar antes do código, PARE: o teste está errado. Os marcados "(guarda)" podem passar logo que o módulo existe;
   o passo diz quando. **Única exceção declarada pela spec: `tests/server/guardas.test.ts`** (Task 13) nasce verde,
   lê arquivos do repositório por desenho e só vale com as três mutações obrigatórias.
2. **Dado pessoal (CPF, nome, telefone) nunca em log, console, URL, `Error.message`, metadata, corpo de erro ou
   snapshot**, nem em requisição ao gateway. `toMatchSnapshot`/`toMatchInlineSnapshot` são proibidos. Só dados
   fictícios da casa: "Ana Exemplo", "(11) 90000-0000", `123.456.789-09` e as variações inválidas do preset de
   erros. **Proibido gerar outro CPF válido.** As guardas de console cobrem os TRÊS dados, serializam objeto
   (`JSON.stringify`, não `String`) e provam dentes por mutação: `console.error(corpo)` no servidor (passo 5.4);
   `console.error(new Error(<corpo>))` no servidor (passo 5.4); `console.info(dados)`, `console.info(dados.telefone)` e
   `console.info(new Error(dados.telefone))` no front (passo 12.7). Cada guarda junta `String(a)` e
   `JSON.stringify(a)`: uma forma sozinha é cega a `Error` ou a objeto.
3. **Regra de negócio só em `src/domain`.** `server/` e os componentes chamam o domínio: nada de `preco * qty`,
   comparação com limiar de frete ou validação de CPF fora de `src/domain`. A única soma fora do domínio é a do
   dublê do E2E (`tests/e2e/apoio/gatewayDuble.ts`), que é apoio de teste.
4. **Estilo só por tokens e componentes `ui` (E-1/E-5).** `fontWeight` usa `'var(--fw-regular)'` ou
   `'var(--fw-bold)'`.
5. **Valor cru só da lista fechada (P-4 da F2, reafirmada na spec):** nesta feature entram só `1200px` e `520px`
   (`PaginaCartao`, movidos literalmente do `PedidoConfirmado`). Continuam os que já existem (`320px`, `2px`).
   `margin: 0` e `'var(--sp-2) 0 0'` não são medida de design. Os números `30` (consultas) e `2000` ms (intervalo)
   são parâmetros de comportamento definidos na spec, não estilo. Antes de entregar, o dev roda o grep do passo 15.4.
6. **Asserts:** RTL `getByRole` com `name` string já é exato. No Playwright, use `{ exact: true }` ou regex ancorada
   quando o mesmo texto aparece em mais de um elemento ("R$ 105,00" está no Subtotal e no Total do aside).
7. **`toHaveStyle` com `var(--x)`** funciona em propriedade longa; para shorthand (`margin`, `padding`, `gap`,
   `border`) use `getAttribute('style')` + `toContain(...)`, como já fazem os testes da casa.
8. **Todo arquivo novo compila no `npx tsc -b`.** `tests/unit/**` entra em `tsconfig.app.json`; `server/**`,
   `tests/server/**`, `tests/apoio/**` e `tests/e2e/apoio/**` entram em `tsconfig.server.json`;
   `tests/e2e/*.spec.ts` não entra em nenhum (como hoje).
9. **Todo teste de `tests/server/` começa com `// @vitest-environment node`** e importa `describe`, `it`, `expect`
   e `vi` de `'vitest'` (o `tsconfig.server.json` não tem os tipos globais do Vitest).
10. **Antes de reportar pronto:** `npx tsc -b` exit 0 e `npm test` total verde, com a saída colada no relatório.

## Foco de revisão (entradas que a spec implica e que mais podem morder)

1. **Preço adulterado no navegador** (`preco: 1`, `total: 1`, `nome` trocado no corpo do POST): o gateway recebe
   `unit_amount 4500`. Testes: `reconstruirCarrinho` (1.1), `app.test.ts` "valor adulterado" (5.1), E2E (11.2).
2. **Duas criações de pedido ao mesmo tempo** recebem números diferentes antes de qualquer resposta do gateway.
   Teste "concorrência" (3.3), com a mutação registrada.
3. **Webhook com o corpo reserializado** (mesmo JSON, bytes diferentes) é recusado; o corpo chega cru à
   verificação. Testes 4.2 e 6.1.
4. **Sair de "aguardando" pelo wordmark** encerra a consulta, limpa a URL, e um `pago` tardio não tira o cliente
   da Home. Testes do `describe` "achado 17" (12.2).
5. **Consulta que falha (502/rede) não vira "pedido não encontrado"**, e 30 falhas viram "tempo esgotado" sem
   limpar a URL. Testes 12.2.
6. **`Origin` de outra porta de `localhost`** dá 403 no POST; **`Host` forjado** nunca aparece em URL de retorno.
   Testes 5.1. No dev server real quem prova é o caso E2E 10 (passo 7.2), com `server.cors: false`.
7. **Sair do Checkout com a criação do pedido em voo** (L-1): a resposta que chega depois não redireciona nem
   mostra alerta; confirmar de novo redireciona uma vez. Testes "L-1" (12.2).
8. **Status de pagamento que o servidor não conhece** nunca confirma pedido (falha fechado). Testes 4.2.
9. **Falha ao atender uma requisição não zera os pedidos em memória.** Teste do plugin (7.2).

## Mapa de arquivos

| Arquivo | Task | Responsabilidade |
|---|---|---|
| `src/domain/cardapio.ts` | 1 | + `chaveDoItem` |
| `src/domain/moeda.ts` | 1 | + `paraCentavos` |
| `src/domain/cobranca.ts` (novo) | 1 | `reconstruirCarrinho`, `linhasDeCobranca`, `totalEmCentavos` |
| `src/components/cardapio/PizzaGrid.tsx`, `tests/unit/components/cardapio/PizzaGrid.test.tsx` | 1 | usa `chaveDoItem`; teste de caracterização da chave |
| `tests/unit/domain/{cardapio,moeda}.test.ts`, `cobranca.test.ts` (novo) | 1 | tabela "Casos de teste" do domínio |
| `package.json` (**COMPARTILHADO**), `package-lock.json` | 2 | dependência `stripe` + scripts `dev:e2e` e `stripe:listen` |
| `vite.config.ts` | 3, 7 | `test.include` (3); função com `mode`, `loadEnv`, plugin (7) |
| `tsconfig.server.json` (novo), `tsconfig.json` | 3 | projeto TS do servidor |
| `server/gateway.ts` (novo) | 3, 4 | porta `GatewayPagamento`, tipos, `ErroAssinatura` |
| `server/pedidos.ts` (novo) | 3 | casos de uso + estado em memória |
| `tests/apoio/gatewayFalso.ts` (novo) | 3 | dublê do gateway, relógio e dados fictícios |
| `tests/server/pedidos.test.ts` (novo) | 3 | criação, retenção, reserva, concorrência, confirmação, descarte |
| `tests/apoio/assinarWebhook.ts` (novo) | 4 | assinatura pelo algoritmo documentado + segredo fictício |
| `server/gatewayStripe.ts` (novo) | 4 | adaptador real; único que importa `stripe` |
| `tests/server/gatewayStripe.test.ts` (novo), `tests/server/gatewayStripe.padrao.test.ts` (novo) | 4 | assinatura, parâmetros da sessão, 4 campos, falha fechado; opções do cliente padrão (L-2) |
| `server/app.ts` (novo) | 5 | rotas, forma da entrada, limites, códigos de erro, catch-all |
| `tests/server/app.test.ts` (novo) | 5 | rotas + guarda de log |
| `server/entradaNode.ts` (novo) | 6 | ponte `IncomingMessage` → `Request` (bytes crus) |
| `tests/server/entradaNode.test.ts` (novo) | 6 | bytes crus, limite, 500 |
| `server/pluginPagamento.ts` (novo), `tests/server/pluginPagamento.test.ts` (novo) | 7 | plugin do Vite, sem lógica de negócio; teste com servidor falso |
| `tsconfig.node.json` | 7 | `include` ganha o plugin |
| `playwright.config.ts` | 7 | porta 3102 + `npm run dev:e2e` |
| `tests/e2e/apoio/gatewayDuble.ts` (novo) | 7 | gateway do modo `e2e` |
| `src/servicos/pagamento.ts` (novo), `tests/unit/servicos/pagamento.test.ts` (novo) | 8 | transporte e leitura da URL |
| `src/components/ui/Button.tsx` (**COMPARTILHADO**), `tests/unit/ui/Button.test.tsx` (**COMPARTILHADO**) | 9 | atributo `disabled` |
| `src/components/checkout/PaginaCartao.tsx` (novo), `AvisoPagamento.tsx` (novo), `PedidoConfirmado.tsx` | 10 | casca extraída + avisos |
| `tests/unit/components/checkout/{PaginaCartao,AvisoPagamento}.test.tsx` (novos) | 10 | idem |
| `tests/e2e/apoio/pagamento.ts` (novo), `tests/e2e/checkout.spec.ts` | 7, 11 | helper + fluxo pago, atrasado, forjado, adulterado, cancelado |
| `src/components/checkout/FormularioCliente.tsx`, `CheckoutPage.tsx`, `src/App.tsx` | 12 | enviando/erro; redirecionar; retorno |
| `tests/unit/components/checkout/CheckoutPage.test.tsx`, `tests/unit/App.test.tsx` | 12 | idem |
| `.env.example` (novo, **COMPARTILHADO**), `.gitignore` (**COMPARTILHADO**), `tests/server/guardas.test.ts` (novo) | 13 | segredo e fronteira |
| `docs/fatos.md`, `design/design-system.md` | 14 | T10 literal (M-4) |
| `tests/paridade/checkout.paridade.mjs` | T | **testador** |
| `docs/constitution.md`, `AI_HANDOFF.md` | S | **sessão principal** |

**Correspondência com a spec:** Task 1 = T1; Task 2 = T2; Task 3 = T3 + a parte de configuração de teste da T5
(PL-11); Task 4 = T4; Tasks 5, 6 e 7 = T5 (a 7 leva também o `playwright.config.ts` e o dublê da T8, para o plugin
e o `cors: false` terem teste vermelho no servidor real); Task 8 = T6; Tasks 9, 10 e 12 = T7; Task 11 = T8; Task 13 = T9; Task 14 = T10; Task 15 =
verificação do dev. Task T = T11 (testador). Task S = T12 (sessão principal).

**Por que esta ordem:** domínio → servidor de dentro para fora (casos de uso → adaptador → rotas → ponte → plugin)
→ front de fora para dentro (serviço → componentes base → telas). A Task 2 vem antes da 4 porque o adaptador
precisa do pacote. O `CheckoutPage` e o `App` mudam na MESMA task (12): a troca do tipo de `onConfirmar` quebra o
`App` no `tsc` se ele não mudar junto. O E2E do fluxo (Task 11) é escrito antes da ligação, para nascer vermelho.

**Contagem esperada de `npm test`** (medida na réplica; se der outro número, explique no relatório):

| Depois da Task | Testes | Arquivos |
|---|---|---|
| base | 247 | 26 |
| 1 | 276 | 27 |
| 3 | 296 | 28 |
| 4 | 321 | 30 |
| 5 | 393 | 31 |
| 6 | 401 | 32 |
| 7 | 417 | 33 |
| 8 | 445 | 34 |
| 9 | 447 | 34 |
| 10 | 452 | 36 |
| 12 | 482 | 36 |
| 13 | 488 | 37 |

---

### Task 0: Pré-condições (dev)

- [ ] **Passo 0.1: Papel anterior.** Abra a tabela "Assinaturas do pipeline" no fim da spec. Tem de existir a linha
  `planejador` e, depois dela, uma linha `revisor (plano)` com `aprova`. Ausente ou `bloqueia`: PARE e reporte.
- [ ] **Passo 0.2: Spec vigente.** Na mesma tabela, ache a ÚLTIMA linha `revisor (plano)` com `aprova` e veja se há
  alguma linha de **`especificador`** depois dela. Só linha de `especificador` conta: linhas de `planejador`, de
  revisores e do testador depois do `aprova` NÃO param o dev. Se houver linha de `especificador` posterior, a spec
  mudou depois de o plano ser aprovado: PARE e reporte (os textos literais do plano podem ter ficado atrás).
- [ ] **Passo 0.3: Base verde.** Rode `npm test` (esperado: 247 testes em 26 arquivos, todos verdes) e `npx tsc -b`
  (esperado: exit 0). Vermelho aqui: PARE e reporte, sem consertar.
- [ ] **Passo 0.4: Porta do E2E livre.** Rode `curl -s -o /dev/null -w "%{http_code}" http://localhost:3102/`.
  Esperado: `000` (nada escutando). Qualquer outro código: há outro processo na 3102 e o Playwright o reutilizaria
  (classe do D5). PARE e reporte; não mate processo alheio.

---

### Task 1: Domínio — chave do item, centavos, reconstrução do carrinho, linhas de cobrança (T1)

**Files:**
- Create: `src/domain/cobranca.ts`
- Modify: `src/domain/cardapio.ts`, `src/domain/moeda.ts`, `src/components/cardapio/PizzaGrid.tsx`
- Test: `tests/unit/domain/cobranca.test.ts` (novo), `tests/unit/domain/cardapio.test.ts`, `tests/unit/domain/moeda.test.ts`,
  `tests/unit/components/cardapio/PizzaGrid.test.tsx` (1 teste de caracterização)

**Interfaces:**
- Consumes: `PIZZAS`, `TAMANHOS`, `precoPorTamanho`, `Tamanho` (`cardapio.ts`); `ItemCarrinho`, `NovoItemCarrinho`
  (`carrinho.ts`); `Pedido` (`pedido.ts`). `pedido.ts`, `carrinho.ts` e `cliente.ts` NÃO mudam.
- Produces (usado nas Tasks 3, 4, 5, 8 e 12):
  ```ts
  // cardapio.ts
  export function chaveDoItem(pizzaId: string, tamanho: Tamanho): string
  // moeda.ts
  export function paraCentavos(valorEmReais: number): number
  // cobranca.ts
  export interface ItemSolicitado { key: string; qty: number }
  export type LinhaCobranca =
    | { tipo: 'item'; nome: string; tam: Tamanho; valorUnitarioCentavos: number; quantidade: number }
    | { tipo: 'entrega'; valorUnitarioCentavos: number; quantidade: 1 }
  export function reconstruirCarrinho(solicitados: readonly ItemSolicitado[]): ItemCarrinho[] | null
  export function linhasDeCobranca(pedido: Pedido): LinhaCobranca[]
  export function totalEmCentavos(pedido: Pedido): number
  ```

- [ ] **Passo 1.1: Escrever os testes (vermelho).**
  1. Crie `tests/unit/domain/cobranca.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import type { ItemCarrinho } from '../../../src/domain/carrinho'
import type { DadosCliente } from '../../../src/domain/cliente'
import {
  linhasDeCobranca,
  reconstruirCarrinho,
  totalEmCentavos,
  type ItemSolicitado,
  type LinhaCobranca,
} from '../../../src/domain/cobranca'
import { montarPedido } from '../../../src/domain/pedido'

const margheritaM: ItemCarrinho = { key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }
const calabresaG: ItemCarrinho = { key: 'calabresa-G', nome: 'Calabresa da Dona', tam: 'G', preco: 60, qty: 1 }
const preenchido: DadosCliente = {
  nome: 'Ana Exemplo',
  telefone: '(11) 90000-0000',
  querCPF: true,
  cpf: '123.456.789-09',
}

// entrada como chega do navegador: pode vir com tipo errado ou campo a mais
const doNavegador = (itens: unknown[]) => itens as ItemSolicitado[]

describe('reconstruirCarrinho (só o catálogo decide nome, tamanho e preço)', () => {
  it('Margherita M x1', () => {
    expect(reconstruirCarrinho([{ key: 'margherita-M', qty: 1 }])).toEqual([margheritaM])
  })

  it('Calabresa G x2 = R$ 60 (55 + 5); Quatro queijos P = R$ 45 (35 + 10)', () => {
    expect(reconstruirCarrinho([{ key: 'calabresa-G', qty: 2 }])).toEqual([{ ...calabresaG, qty: 2 }])
    expect(reconstruirCarrinho([{ key: 'quatroqueijos-P', qty: 1 }])).toEqual([
      { key: 'quatroqueijos-P', nome: 'Quatro queijos', tam: 'P', preco: 45, qty: 1 },
    ])
  })

  it('2 itens saem na ordem de entrada', () => {
    const carrinho = reconstruirCarrinho([
      { key: 'calabresa-G', qty: 1 },
      { key: 'margherita-M', qty: 1 },
    ])
    expect(carrinho).toEqual([calabresaG, margheritaM])
  })

  it('navegador adulterado: preco, nome e tam da entrada são ignorados', () => {
    const carrinho = reconstruirCarrinho(doNavegador([{ key: 'margherita-M', qty: 1, preco: 1, nome: 'x', tam: 'G' }]))
    expect(carrinho).toEqual([margheritaM])
    expect(Object.keys(carrinho![0]).sort()).toEqual(['key', 'nome', 'preco', 'qty', 'tam'])
  })

  it('lista vazia -> null', () => {
    expect(reconstruirCarrinho([])).toBeNull()
  })

  it.each(['portuguesa-M', 'margherita-X', ''])('chave fora do catálogo (%j) -> null', (key) => {
    expect(reconstruirCarrinho([{ key, qty: 1 }])).toBeNull()
  })

  it('chave repetida -> null', () => {
    expect(
      reconstruirCarrinho([
        { key: 'margherita-M', qty: 1 },
        { key: 'margherita-M', qty: 2 },
      ]),
    ).toBeNull()
  })

  it.each([[0], [-1], [1.5], [Number.NaN], ['2'], [undefined]])('qty %j -> null', (qty) => {
    expect(reconstruirCarrinho(doNavegador([{ key: 'margherita-M', qty }]))).toBeNull()
  })
})

describe('linhasDeCobranca e totalEmCentavos', () => {
  const umItem = montarPedido([margheritaM], preenchido, 1234) // subtotal 45, frete 12, total 57
  const doisItens = montarPedido([margheritaM, calabresaG], preenchido, 1234) // subtotal 105, frete 0
  const duasUnidades = montarPedido([{ ...margheritaM, qty: 2 }], preenchido, 1234) // subtotal 90, frete 12, total 102

  const soma = (linhas: LinhaCobranca[]) => linhas.reduce((t, l) => t + l.valorUnitarioCentavos * l.quantidade, 0)

  it('Margherita M x1: linha do item + linha de entrega', () => {
    expect(linhasDeCobranca(umItem)).toEqual([
      { tipo: 'item', nome: 'Margherita da casa', tam: 'M', valorUnitarioCentavos: 4500, quantidade: 1 },
      { tipo: 'entrega', valorUnitarioCentavos: 1200, quantidade: 1 },
    ])
  })

  it('frete grátis: 2 linhas de item e NENHUMA de entrega', () => {
    const linhas = linhasDeCobranca(doisItens)
    expect(linhas).toEqual([
      { tipo: 'item', nome: 'Margherita da casa', tam: 'M', valorUnitarioCentavos: 4500, quantidade: 1 },
      { tipo: 'item', nome: 'Calabresa da Dona', tam: 'G', valorUnitarioCentavos: 6000, quantidade: 1 },
    ])
    expect(linhas.some((l) => l.tipo === 'entrega')).toBe(false)
  })

  it('Margherita M x2: quantidade 2 na linha, entrega com quantidade 1', () => {
    expect(linhasDeCobranca(duasUnidades)).toEqual([
      { tipo: 'item', nome: 'Margherita da casa', tam: 'M', valorUnitarioCentavos: 4500, quantidade: 2 },
      { tipo: 'entrega', valorUnitarioCentavos: 1200, quantidade: 1 },
    ])
  })

  it('a soma das linhas é o total do pedido em centavos', () => {
    expect(soma(linhasDeCobranca(umItem))).toBe(5700)
    expect(soma(linhasDeCobranca(doisItens))).toBe(10500)
    expect(soma(linhasDeCobranca(duasUnidades))).toBe(10200)
    for (const pedido of [umItem, doisItens, duasUnidades]) {
      expect(soma(linhasDeCobranca(pedido))).toBe(totalEmCentavos(pedido))
    }
  })

  it('totalEmCentavos: 57 -> 5700; 105 -> 10500', () => {
    expect(totalEmCentavos(umItem)).toBe(5700)
    expect(totalEmCentavos(doisItens)).toBe(10500)
  })

  it('nenhuma linha carrega dado do cliente', () => {
    const texto = JSON.stringify(linhasDeCobranca(umItem))
    for (const dado of ['Ana', 'Exemplo', '11900000000', '12345678909']) expect(texto).not.toContain(dado)
  })
})
```

  2. Em `tests/unit/domain/cardapio.test.ts`, troque a linha 2 por
     `import { chaveDoItem, fatiasPorTamanho, listarTamanhosComPreco, PIZZAS, precoPorTamanho } from '../../../src/domain/cardapio'`
     e acrescente no fim do arquivo:

```ts
describe('chaveDoItem', () => {
  it("('margherita', 'M') → 'margherita-M'", () => {
    expect(chaveDoItem('margherita', 'M')).toBe('margherita-M')
  })

  it("('quatroqueijos', 'G') → 'quatroqueijos-G'", () => {
    expect(chaveDoItem('quatroqueijos', 'G')).toBe('quatroqueijos-G')
  })
})
```

  3. Em `tests/unit/domain/moeda.test.ts`, troque a linha 2 por
     `import { formatarPreco, paraCentavos } from '../../../src/domain/moeda'` e acrescente no fim do arquivo:

```ts
describe('paraCentavos', () => {
  it.each([
    [45, 4500],
    [12, 1200],
    [0, 0],
    [105, 10500],
  ])('%d reais -> %d centavos', (reais, centavos) => {
    expect(paraCentavos(reais)).toBe(centavos)
  })

  it('arredonda o ruído de ponto flutuante: 0.1 + 0.2 -> 30', () => {
    expect(paraCentavos(0.1 + 0.2)).toBe(30)
  })
})
```

- [ ] **Passo 1.2: Confirmar o vermelho.** Rode `npx vitest run tests/unit/domain`.
  Esperado: FALHA em 3 arquivos. `cobranca.test.ts` não carrega (`Failed to resolve import "../../../src/domain/cobranca"`);
  2 testes de `cardapio.test.ts` falham com `chaveDoItem is not a function`; 5 de `moeda.test.ts` com
  `paraCentavos is not a function`. Os 111 testes antigos do domínio continuam verdes.
- [ ] **Passo 1.3: Implementação mínima.**
  1. Em `src/domain/cardapio.ts`, logo depois da função `fatiasPorTamanho` (termina na L30), acrescente:

```ts
export function chaveDoItem(pizzaId: string, tamanho: Tamanho): string {
  return `${pizzaId}-${tamanho}`
}
```

  2. No fim de `src/domain/moeda.ts`, acrescente:

```ts
export function paraCentavos(valorEmReais: number): number {
  return Math.round(valorEmReais * 100)
}
```

  3. Crie `src/domain/cobranca.ts`:

```ts
import { chaveDoItem, PIZZAS, precoPorTamanho, TAMANHOS, type Tamanho } from './cardapio'
import type { ItemCarrinho, NovoItemCarrinho } from './carrinho'
import { paraCentavos } from './moeda'
import type { Pedido } from './pedido'

/** O que o navegador pode pedir: só a chave do catálogo e a quantidade. Nunca preço nem nome. */
export interface ItemSolicitado {
  key: string
  qty: number
}

export type LinhaCobranca =
  | { tipo: 'item'; nome: string; tam: Tamanho; valorUnitarioCentavos: number; quantidade: number }
  | { tipo: 'entrega'; valorUnitarioCentavos: number; quantidade: 1 }

function itemDoCatalogo(key: string): NovoItemCarrinho | null {
  for (const pizza of PIZZAS) {
    for (const tamanho of TAMANHOS) {
      if (chaveDoItem(pizza.id, tamanho.k) === key) {
        return { key, nome: pizza.nome, tam: tamanho.k, preco: precoPorTamanho(tamanho.k, pizza.extra) }
      }
    }
  }
  return null
}

export function reconstruirCarrinho(solicitados: readonly ItemSolicitado[]): ItemCarrinho[] | null {
  if (solicitados.length === 0) return null
  const vistas = new Set<string>()
  const carrinho: ItemCarrinho[] = []
  for (const { key, qty } of solicitados) {
    const item = itemDoCatalogo(key)
    if (item === null || vistas.has(key) || !Number.isInteger(qty) || qty < 1) return null
    vistas.add(key)
    carrinho.push({ ...item, qty })
  }
  return carrinho
}

export function linhasDeCobranca(pedido: Pedido): LinhaCobranca[] {
  const linhas: LinhaCobranca[] = pedido.itens.map((item) => ({
    tipo: 'item',
    nome: item.nome,
    tam: item.tam,
    valorUnitarioCentavos: paraCentavos(item.preco),
    quantidade: item.qty,
  }))
  if (pedido.frete > 0) {
    linhas.push({ tipo: 'entrega', valorUnitarioCentavos: paraCentavos(pedido.frete), quantidade: 1 })
  }
  return linhas
}

export function totalEmCentavos(pedido: Pedido): number {
  return paraCentavos(pedido.total)
}
```

- [ ] **Passo 1.4: Verde.** Rode `npx vitest run tests/unit/domain`. Esperado: PASS, 139 testes em 6 arquivos.
- [ ] **Passo 1.5: `PizzaGrid` usa a chave do domínio (refatoração, V-8 da spec).** Hoje nenhum teste fixa a
  chave que o `PizzaGrid` emite; por isso a refatoração começa por um teste de caracterização.
  1. **(guarda, escrita ANTES de mexer no componente)** Em `tests/unit/components/cardapio/PizzaGrid.test.tsx`,
     troque a linha 3 por `import { describe, expect, it, vi } from 'vitest'` e acrescente, dentro do
     `describe('PizzaGrid', …)`, depois do último `it`:

```tsx
  it('adicionar emite a chave do catálogo "<id>-<tamanho>", com nome, tamanho e preço do domínio', async () => {
    const user = userEvent.setup()
    const onAdicionar = vi.fn()
    render(<PizzaGrid onAdicionarAoCarrinho={onAdicionar} />)
    await user.click(screen.getAllByRole('button', { name: 'Adicionar' })[0]) // Margherita, tamanho M
    await user.click(screen.getAllByRole('button', { name: /^G\s/ })[1]) // G na Calabresa
    await user.click(screen.getAllByRole('button', { name: 'Adicionar' })[1])
    expect(onAdicionar.mock.calls).toEqual([
      [{ key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45 }],
      [{ key: 'calabresa-G', nome: 'Calabresa da Dona', tam: 'G', preco: 60 }],
    ])
  })
```

     Rode `npx vitest run tests/unit/components/cardapio/PizzaGrid.test.tsx`. Esperado: PASS (5 testes). Ele passa
     com o template literal atual, de propósito: fixa o comportamento que a refatoração tem de preservar.
  2. Em `src/components/cardapio/PizzaGrid.tsx`:
     - L2: o import de `'../../domain/cardapio'` fica
       `import { chaveDoItem, fatiasPorTamanho, listarTamanhosComPreco, PIZZAS, type Tamanho } from '../../domain/cardapio'`;
     - L55: troque ``key: `${pizza.id}-${tamanho}`,`` por `key: chaveDoItem(pizza.id, tamanho),`.
  3. Rode o mesmo teste: PASS. **Dentes (mutação, registrar e reverter):** em `chaveDoItem`, troque o `-` por `_`;
     o teste novo fica vermelho (e os 2 de `chaveDoItem` também). Reverta.
- [ ] **Passo 1.6: Checkpoint.** Rode `npx vitest run tests/unit/domain tests/unit/components/cardapio` (esperado:
  PASS), `npm test` (esperado: **276 testes em 27 arquivos**) e `npx tsc -b` (esperado: exit 0). Registre:
  `src/domain/cardapio.ts`, `src/domain/moeda.ts`, `src/domain/cobranca.ts`,
  `src/components/cardapio/PizzaGrid.tsx`, `tests/unit/domain/cardapio.test.ts`, `tests/unit/domain/moeda.test.ts`,
  `tests/unit/domain/cobranca.test.ts`, `tests/unit/components/cardapio/PizzaGrid.test.tsx`.

---

### Task 2: Dependência `stripe` e scripts (T2) — **CAMINHO COMPARTILHADO: `package.json`**

**Autorização literal da spec (T2):** "em `dependencies`, acrescentar `"stripe": "^23.2.0"`; em `scripts`,
acrescentar `"dev:e2e": "vite --mode e2e --port 3102 --strictPort"` e
`"stripe:listen": "stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded --forward-to localhost:3100/api/stripe/webhook"`.
Nada mais muda no arquivo (`gate`, `dev`, `test:e2e` ficam como estão). `package-lock.json` muda por consequência
do `npm install`."

**Files:**
- Modify: `package.json` (**compartilhado**, só as três linhas acima), `package-lock.json` (consequência)

- [ ] **Passo 2.1: Editar `package.json`** (**caminho compartilhado, autorizado literalmente pela spec na T2**).
  - Em `"scripts"`, depois da linha `"test:e2e": "playwright test",`, acrescente as duas linhas:
    ```json
        "dev:e2e": "vite --mode e2e --port 3102 --strictPort",
        "stripe:listen": "stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded --forward-to localhost:3100/api/stripe/webhook",
    ```
  - Em `"dependencies"`, depois de `"react-dom": "^19.2.7"` (acrescente a vírgula nessa linha), a linha:
    ```json
        "stripe": "^23.2.0"
    ```
  Nenhuma outra linha muda.
- [ ] **Passo 2.2: Instalar.** Rode `npm install`. Esperado: termina sem erro e `node_modules/stripe/package.json`
  existe. Rode `node -p "require('./node_modules/stripe/package.json').version"` e anote a versão no relatório
  (esperado: `23.x`). É o único passo do plano que usa a rede. **Não rode o executável `stripe` (a CLI) em momento
  algum.**
- [ ] **Passo 2.3: V-SDK-1, sem rede e sem chave real.** Rode, na raiz (o script não é gravado no projeto):
  ```bash
  node --input-type=module -e "
  import Stripe from 'stripe'
  import { createHmac } from 'node:crypto'
  const segredo = 'segredo-ficticio-de-teste'
  const stripe = new Stripe('sk_test_local')
  console.log('1 instancia sem lancar:', typeof stripe.webhooks.constructEvent, typeof stripe.checkout.sessions.create, typeof stripe.checkout.sessions.retrieve)
  let vazio = 'nao lancou'
  try { new Stripe('') } catch { vazio = 'lancou' }
  console.log('2 new Stripe(vazio):', vazio)
  const corpo = Buffer.from(JSON.stringify({ id: 'evt_test_1', object: 'event', type: 'checkout.session.completed', data: { object: { id: 'cs_test_abc', payment_status: 'paid', amount_total: 5700, currency: 'brl' } } }))
  const t = Math.floor(Date.now() / 1000)
  const assinar = (s) => 't=' + t + ',v1=' + createHmac('sha256', s).update(t + '.').update(corpo).digest('hex')
  const evento = stripe.webhooks.constructEvent(corpo, assinar(segredo), segredo)
  console.log('3 assinatura certa:', evento.type, evento.data.object.id)
  try { stripe.webhooks.constructEvent(corpo, assinar('outro-segredo-ficticio'), segredo); console.log('4 assinatura errada: ACEITOU (defeito)') }
  catch (e) { console.log('4 assinatura errada: recusou; campos do erro:', Object.keys(e).join(',')) }
  "
  ```
  Esperado: linha 1 `function function function`; linha 3 `checkout.session.completed cs_test_abc`; linha 4
  `recusou` (a lista de campos do erro costuma trazer `header` e `payload`: é por isso que nenhum erro do SDK é
  logado). A linha 2 é só registro: `lancou` ou `nao lancou`, anote. **Linha 1, 3 ou 4 diferente: PARE e reporte
  com a saída.**
- [ ] **Passo 2.4: V-SDK-2, leitura dos tipos.** Rode
  `grep -rlE "hosted_page" node_modules/stripe --include=*.d.ts | head -3`,
  `grep -rlE "integration_identifier" node_modules/stripe --include=*.d.ts | head -3` e
  `grep -rnE "interface ProductData" -A 12 node_modules/stripe --include=*.d.ts | grep -m1 "description"`.
  Esperado: os três acham alguma coisa. Algum vazio: anote e siga; a prova que decide é o `npx tsc -b` do passo 4.4
  (o objeto de parâmetros é tipado). Se LÁ o `tsc` recusar uma dessas três chaves, PARE e reporte (V-SDK-2).
- [ ] **Passo 2.5: Checkpoint.** Rode `npm test` (esperado: os mesmos 276 em 27) e `npx tsc -b` (exit 0). Registre
  `package.json` (**compartilhado**) e `package-lock.json`.

---

### Task 3: Servidor — porta do gateway, casos de uso e estado em memória (T3 + configuração de teste, PL-11)

**Files:**
- Create: `tsconfig.server.json`, `server/gateway.ts`, `server/pedidos.ts`, `tests/apoio/gatewayFalso.ts`
- Modify: `vite.config.ts` (só `test.include`), `tsconfig.json`
- Test: `tests/server/pedidos.test.ts` (novo)

**Interfaces:**
- Consumes: Task 1 (`reconstruirCarrinho`, `linhasDeCobranca`, `totalEmCentavos`, `ItemSolicitado`,
  `LinhaCobranca`); `montarPedido`, `proximoNumeroPedido`, `resumirConfirmacao`, `ResumoConfirmacao`, `Pedido`
  (`pedido.ts`); `DadosCliente` (`cliente.ts`).
- Produces (usado nas Tasks 4, 5, 6 e 7):
  ```ts
  // server/gateway.ts
  export interface SessaoCriada { id: string; url: string }
  export interface SituacaoSessao { id: string; statusPagamento: 'paid' | 'unpaid' | 'no_payment_required'; totalCentavos: number | null; moeda: string | null }
  export const EVENTOS_DE_PAGAMENTO: readonly string[]
  export interface EventoPagamento { tipo: string; sessao: SituacaoSessao | null }
  export interface PedidoParaCobrar { ref: string; numero: number; linhas: LinhaCobranca[]; urlSucesso: string; urlCancelado: string }
  export interface GatewayPagamento {
    criarSessao(pedido: PedidoParaCobrar): Promise<SessaoCriada>
    consultarSessao(idSessao: string): Promise<SituacaoSessao>
    verificarEvento(corpoCru: Buffer, assinatura: string | null): EventoPagamento // lança ErroAssinatura
  }
  export class ErroAssinatura extends Error
  export function ehErroAssinatura(erro: unknown): boolean
  // server/pedidos.ts
  export const VALIDADE_DO_REGISTRO_MS: number // 24 h
  export interface RegistroPedido { ref: string; idSessao: string; confirmacao: ResumoConfirmacao; totalCentavos: number; estado: 'aguardando_pagamento' | 'pago'; criadoEm: number }
  export interface Estado { pedidos: Map<string, RegistroPedido>; ultimoNumero: number | null }
  export interface Dependencias { gateway: GatewayPagamento; agora: () => number; gerarRef: () => string }
  export interface EntradaPedido { itens: ItemSolicitado[]; cliente: DadosCliente; origem: string }
  export type ResultadoCriacao = { tipo: 'criado'; url: string } | { tipo: 'invalido' } | { tipo: 'indisponivel' }
  export type ResultadoConsulta = { tipo: 'pago'; confirmacao: ResumoConfirmacao } | { tipo: 'aguardando_pagamento' } | { tipo: 'nao_encontrado' } | { tipo: 'indisponivel' }
  export function criarEstado(): Estado
  export function descartarVencidos(estado: Estado, agora: number): void
  export function buscarPorSessao(estado: Estado, idSessao: string): RegistroPedido | undefined
  export function criarPedido(estado: Estado, deps: Dependencias, entrada: EntradaPedido): Promise<ResultadoCriacao>
  export function confirmarPagamento(registro: RegistroPedido, situacao: SituacaoSessao): void
  export function consultarConfirmacao(estado: Estado, gateway: GatewayPagamento, idSessao: string): Promise<ResultadoConsulta>
  export function recuperarCarrinho(estado: Estado, ref: string): ItemCarrinho[] | null
  ```

- [ ] **Passo 3.1: Configuração de teste do servidor.**
  1. Em `vite.config.ts`, troque SÓ a linha 14 (`include: [...]`) por:
     ```ts
         include: ['tests/unit/**/*.{test,spec}.?(c|m)[jt]s?(x)', 'tests/server/**/*.test.ts'],
     ```
     O resto do arquivo fica como está até a Task 7.
  2. Crie `tsconfig.server.json`:

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.server.tsbuildinfo",
    "target": "es2023",
    "lib": ["ES2023"],
    "module": "esnext",
    "types": ["node"],
    "skipLibCheck": true,

    /* Bundler mode */
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,

    /* Linting */
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["server", "tests/server", "tests/apoio", "tests/e2e/apoio"],
  "exclude": ["server/pluginPagamento.ts"]
}
```

  3. Em `tsconfig.json`, acrescente a terceira referência. O arquivo fica:
     ```json
     {
       "files": [],
       "references": [
         { "path": "./tsconfig.app.json" },
         { "path": "./tsconfig.node.json" },
         { "path": "./tsconfig.server.json" }
       ]
     }
     ```
  Ainda não rode `npx tsc -b`: sem nenhum arquivo em `server/` o projeto novo falha com "No inputs were found".
- [ ] **Passo 3.2: Porta do gateway e apoio de teste.** São tipos e dublês, sem comportamento de produto para
  testar isoladamente: o comportamento deles é exercido por `pedidos.test.ts` (3.3) e `gatewayStripe.test.ts` (4.2).
  1. Crie `server/gateway.ts`:

```ts
import type { LinhaCobranca } from '../src/domain/cobranca'

export interface SessaoCriada {
  id: string
  url: string
}

export interface SituacaoSessao {
  id: string
  statusPagamento: 'paid' | 'unpaid' | 'no_payment_required'
  totalCentavos: number | null
  moeda: string | null
}

/** Os 2 tipos de evento do Stripe que podem marcar um pedido como pago. */
export const EVENTOS_DE_PAGAMENTO: readonly string[] = ['checkout.session.completed', 'checkout.session.async_payment_succeeded']

/** `sessao` só vem preenchida nos tipos de `EVENTOS_DE_PAGAMENTO`. */
export interface EventoPagamento {
  tipo: string
  sessao: SituacaoSessao | null
}

export interface PedidoParaCobrar {
  ref: string
  numero: number
  linhas: LinhaCobranca[]
  urlSucesso: string
  urlCancelado: string
}

export interface GatewayPagamento {
  criarSessao(pedido: PedidoParaCobrar): Promise<SessaoCriada>
  consultarSessao(idSessao: string): Promise<SituacaoSessao>
  /** Lança `ErroAssinatura` quando a verificação falha. */
  verificarEvento(corpoCru: Buffer, assinatura: string | null): EventoPagamento
}

/** Mensagem fixa e sem `cause`: o erro do SDK carrega o cabeçalho e o corpo do webhook. */
export class ErroAssinatura extends Error {
  constructor() {
    super('Assinatura inválida')
    this.name = 'ErroAssinatura'
  }
}

/** Pelo nome, e não por `instanceof`: o Vite recarrega os módulos do servidor e a classe muda de identidade. */
export function ehErroAssinatura(erro: unknown): boolean {
  return erro instanceof Error && erro.name === 'ErroAssinatura'
}
```

  2. Crie `tests/apoio/gatewayFalso.ts`:

```ts
import { vi } from 'vitest'
import { ErroAssinatura, type EventoPagamento, type GatewayPagamento, type PedidoParaCobrar, type SituacaoSessao } from '../../server/gateway'

/** Dados fictícios da casa (os mesmos da feature 2). Nenhum outro dado pessoal entra em teste. */
export const CLIENTE_FICTICIO = { nome: 'Ana Exemplo', telefone: '(11) 90000-0000', querCPF: true, cpf: '123.456.789-09' }
export const CLIENTE_COM_ERROS = { nome: '', telefone: '(11) 9000', querCPF: true, cpf: '123.456.789-00' }
export const DADOS_PESSOAIS_FICTICIOS = ['Ana Exemplo', 'Exemplo', '11900000000', '90000-0000', '12345678909', '123.456.789-09']

export interface GatewayFalso extends GatewayPagamento {
  criarSessao: ReturnType<typeof vi.fn<GatewayPagamento['criarSessao']>>
  consultarSessao: ReturnType<typeof vi.fn<GatewayPagamento['consultarSessao']>>
  verificarEvento: ReturnType<typeof vi.fn<GatewayPagamento['verificarEvento']>>
  /** O que `consultarSessao` responde para um id de sessão. */
  situacoes: Map<string, SituacaoSessao>
}

/**
 * Dublê do gateway, sem rede. `criarSessao` devolve `cs_test_falso_<n>`; `consultarSessao` responde o que
 * estiver em `situacoes` (padrão: `unpaid`); `verificarEvento` aceita só a assinatura literal `assinatura-valida`
 * e lê o corpo como JSON `{ tipo, sessao }`.
 */
export function criarGatewayFalso(): GatewayFalso {
  let n = 0
  const situacoes = new Map<string, SituacaoSessao>()
  return {
    situacoes,
    criarSessao: vi.fn(async (_pedido: PedidoParaCobrar) => {
      n += 1
      return { id: `cs_test_falso_${n}`, url: `https://checkout.stripe.com/c/pay/cs_test_falso_${n}` }
    }),
    consultarSessao: vi.fn(
      async (idSessao: string): Promise<SituacaoSessao> =>
        situacoes.get(idSessao) ?? { id: idSessao, statusPagamento: 'unpaid', totalCentavos: null, moeda: 'brl' },
    ),
    verificarEvento: vi.fn((corpoCru: Buffer, assinatura: string | null): EventoPagamento => {
      if (assinatura !== 'assinatura-valida') throw new ErroAssinatura()
      return JSON.parse(corpoCru.toString('utf8')) as EventoPagamento
    }),
  }
}

/** Relógio e gerador de `ref` controlados pelo teste. */
export function criarRelogio(inicio = 1_800_000_000_000) {
  let agora = inicio
  let n = 0
  return {
    agora: () => agora,
    avancar: (ms: number) => {
      agora += ms
    },
    gerarRef: () => {
      n += 1
      return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
    },
  }
}
```

- [ ] **Passo 3.3: Escrever o teste (vermelho)** em `tests/server/pedidos.test.ts`:

```ts
// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { linhasDeCobranca } from '../../src/domain/cobranca'
import { montarPedido, resumirConfirmacao } from '../../src/domain/pedido'
import type { SessaoCriada, SituacaoSessao } from '../../server/gateway'
import {
  VALIDADE_DO_REGISTRO_MS,
  buscarPorSessao,
  confirmarPagamento,
  consultarConfirmacao,
  criarEstado,
  criarPedido,
  descartarVencidos,
  recuperarCarrinho,
  type RegistroPedido,
} from '../../server/pedidos'
import {
  CLIENTE_COM_ERROS,
  CLIENTE_FICTICIO,
  DADOS_PESSOAIS_FICTICIOS,
  criarGatewayFalso,
  criarRelogio,
} from '../apoio/gatewayFalso'

const ORIGEM = 'http://localhost:3102'
const MARGHERITA_M = [{ key: 'margherita-M', qty: 1 }]
const REF_1 = '00000000-0000-4000-8000-000000000001'

function montar() {
  const estado = criarEstado()
  const gateway = criarGatewayFalso()
  const relogio = criarRelogio()
  const deps = { gateway, agora: relogio.agora, gerarRef: relogio.gerarRef }
  const criar = (itens = MARGHERITA_M, cliente = CLIENTE_FICTICIO) =>
    criarPedido(estado, deps, { itens, cliente, origem: ORIGEM })
  return { estado, gateway, relogio, deps, criar }
}

const paga = (id: string, extra: Partial<SituacaoSessao> = {}): SituacaoSessao => ({
  id,
  statusPagamento: 'paid',
  totalCentavos: 5700,
  moeda: 'brl',
  ...extra,
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criarPedido', () => {
  it('guarda só o resumo do domínio e devolve a url da sessão', async () => {
    const { estado, criar } = montar()
    expect(await criar()).toEqual({ tipo: 'criado', url: 'https://checkout.stripe.com/c/pay/cs_test_falso_1' })
    const esperado = resumirConfirmacao(
      montarPedido([{ key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }], CLIENTE_FICTICIO, 1234),
    )
    expect(estado.pedidos.get(REF_1)).toEqual({
      ref: REF_1,
      idSessao: 'cs_test_falso_1',
      confirmacao: esperado,
      totalCentavos: 5700,
      estado: 'aguardando_pagamento',
      criadoEm: 1_800_000_000_000,
    })
  })

  it('o gateway recebe as linhas do domínio e as duas URLs exatas', async () => {
    const { gateway, criar } = montar()
    await criar()
    const pedido = montarPedido(
      [{ key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }],
      CLIENTE_FICTICIO,
      1234,
    )
    expect(gateway.criarSessao).toHaveBeenCalledTimes(1)
    expect(gateway.criarSessao).toHaveBeenCalledWith({
      ref: REF_1,
      numero: 1234,
      linhas: linhasDeCobranca(pedido),
      urlSucesso: 'http://localhost:3102/?pagamento=sucesso&session_id={CHECKOUT_SESSION_ID}',
      urlCancelado: `http://localhost:3102/?pagamento=cancelado&ref=${REF_1}`,
    })
  })

  it('1º pedido é o 1234 e o 2º é o 1235 (PG-2 -> A)', async () => {
    const { estado, criar } = montar()
    await criar()
    await criar()
    expect([...estado.pedidos.values()].map((r) => r.confirmacao.numero)).toEqual([1234, 1235])
    expect(estado.ultimoNumero).toBe(1235)
  })

  it('retenção: o estado serializado tem o resumo e NENHUM dado pessoal completo', async () => {
    const { estado, gateway, criar } = montar()
    await criar()
    const texto = JSON.stringify({ pedidos: [...estado.pedidos.entries()], ultimoNumero: estado.ultimoNumero })
    // primeiro: a serialização não é vazia (Map sozinho viraria "{}")
    expect(estado.pedidos.size).toBe(1)
    expect(texto).toContain('***.456.789-**')
    expect(texto).toContain('Margherita da casa')
    for (const dado of DADOS_PESSOAIS_FICTICIOS) expect(texto).not.toContain(dado)
    // e nada pessoal foi para o gateway
    const enviado = JSON.stringify(gateway.criarSessao.mock.calls)
    for (const dado of DADOS_PESSOAIS_FICTICIOS) expect(enviado).not.toContain(dado)
  })

  it('gateway falha: nada é guardado e o número reservado fica consumido', async () => {
    const { estado, gateway, criar } = montar()
    gateway.criarSessao.mockRejectedValueOnce(new Error('rede'))
    expect(await criar()).toEqual({ tipo: 'indisponivel' })
    expect(estado.pedidos.size).toBe(0)
    await criar()
    expect([...estado.pedidos.values()][0].confirmacao.numero).toBe(1235)
  })

  it('cliente inválido ou carrinho inválido: nada guardado, gateway não chamado, número NÃO consumido', async () => {
    const { estado, gateway, criar } = montar()
    expect(await criar(MARGHERITA_M, CLIENTE_COM_ERROS)).toEqual({ tipo: 'invalido' })
    expect(await criar([{ key: 'portuguesa-M', qty: 1 }])).toEqual({ tipo: 'invalido' })
    expect(await criar([])).toEqual({ tipo: 'invalido' })
    expect(estado.pedidos.size).toBe(0)
    expect(estado.ultimoNumero).toBeNull()
    expect(gateway.criarSessao).not.toHaveBeenCalled()
    await criar()
    expect([...estado.pedidos.values()][0].confirmacao.numero).toBe(1234)
  })

  it('concorrência: duas criações sem await entre elas recebem números distintos antes de qualquer resolução', async () => {
    const { estado, gateway, criar } = montar()
    const resolver: Array<(sessao: SessaoCriada) => void> = []
    gateway.criarSessao.mockImplementation(() => new Promise<SessaoCriada>((resolve) => resolver.push(resolve)))
    const primeira = criar()
    const segunda = criar()
    expect(gateway.criarSessao.mock.calls.map(([pedido]) => pedido.numero)).toEqual([1234, 1235])
    expect(estado.pedidos.size).toBe(0)
    resolver[0]({ id: 'cs_test_falso_a', url: 'https://checkout.stripe.com/c/pay/cs_test_falso_a' })
    resolver[1]({ id: 'cs_test_falso_b', url: 'https://checkout.stripe.com/c/pay/cs_test_falso_b' })
    await Promise.all([primeira, segunda])
    expect([...estado.pedidos.values()].map((r) => r.confirmacao.numero).sort()).toEqual([1234, 1235])
  })
})

describe('confirmarPagamento', () => {
  async function registroCriado() {
    const m = montar()
    await m.criar()
    return { ...m, registro: m.estado.pedidos.get(REF_1) as RegistroPedido }
  }

  it('paid com total e moeda certos -> pago', async () => {
    const { registro } = await registroCriado()
    confirmarPagamento(registro, paga(registro.idSessao))
    expect(registro.estado).toBe('pago')
  })

  it('no_payment_required com total certo -> pago', async () => {
    const { registro } = await registroCriado()
    confirmarPagamento(registro, paga(registro.idSessao, { statusPagamento: 'no_payment_required' }))
    expect(registro.estado).toBe('pago')
  })

  it('unpaid -> continua aguardando, sem log', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { registro } = await registroCriado()
    confirmarPagamento(registro, paga(registro.idSessao, { statusPagamento: 'unpaid' }))
    expect(registro.estado).toBe('aguardando_pagamento')
    expect(erro).not.toHaveBeenCalled()
  })

  it.each([
    ['total diferente', { totalCentavos: 100 }],
    ['total nulo', { totalCentavos: null }],
    ['moeda usd', { moeda: 'usd' }],
  ])('paid com %s -> continua aguardando e loga só o código fixo', async (_nome, extra) => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { registro } = await registroCriado()
    confirmarPagamento(registro, paga(registro.idSessao, extra))
    expect(registro.estado).toBe('aguardando_pagamento')
    expect(erro.mock.calls).toEqual([['[pagamento] valor_divergente']])
  })

  it('idempotente: repetir não muda o registro, e pago nunca volta atrás', async () => {
    const { registro } = await registroCriado()
    confirmarPagamento(registro, paga(registro.idSessao))
    const depoisDaPrimeira = structuredClone(registro)
    confirmarPagamento(registro, paga(registro.idSessao))
    confirmarPagamento(registro, paga(registro.idSessao, { statusPagamento: 'unpaid' }))
    confirmarPagamento(registro, paga(registro.idSessao, { totalCentavos: 1 }))
    expect(registro).toEqual(depoisDaPrimeira)
  })
})

describe('consultarConfirmacao e recuperarCarrinho', () => {
  it('sessão desconhecida -> nao_encontrado, sem chamar o gateway', async () => {
    const { estado, gateway } = montar()
    expect(await consultarConfirmacao(estado, gateway, 'cs_test_inexistente')).toEqual({ tipo: 'nao_encontrado' })
    expect(gateway.consultarSessao).not.toHaveBeenCalled()
  })

  it('unpaid -> aguardando; paid -> pago com o resumo; pago não consulta de novo', async () => {
    const { estado, gateway, criar } = montar()
    await criar()
    expect(await consultarConfirmacao(estado, gateway, 'cs_test_falso_1')).toEqual({ tipo: 'aguardando_pagamento' })
    gateway.situacoes.set('cs_test_falso_1', paga('cs_test_falso_1'))
    const resultado = await consultarConfirmacao(estado, gateway, 'cs_test_falso_1')
    expect(resultado).toEqual({ tipo: 'pago', confirmacao: estado.pedidos.get(REF_1)!.confirmacao })
    expect(gateway.consultarSessao).toHaveBeenCalledTimes(2)
    await consultarConfirmacao(estado, gateway, 'cs_test_falso_1')
    expect(gateway.consultarSessao).toHaveBeenCalledTimes(2)
  })

  it('gateway rejeita -> indisponivel', async () => {
    const { estado, gateway, criar } = montar()
    await criar()
    gateway.consultarSessao.mockRejectedValueOnce(new Error('rede'))
    expect(await consultarConfirmacao(estado, gateway, 'cs_test_falso_1')).toEqual({ tipo: 'indisponivel' })
  })

  it('recuperarCarrinho: itens enquanto aguarda; null se desconhecido ou já pago; não altera o registro', async () => {
    const { estado, criar } = montar()
    await criar()
    const antes = structuredClone(estado.pedidos.get(REF_1))
    expect(recuperarCarrinho(estado, REF_1)).toEqual([
      { key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 },
    ])
    expect(estado.pedidos.get(REF_1)).toEqual(antes)
    expect(recuperarCarrinho(estado, '00000000-0000-4000-8000-999999999999')).toBeNull()
    const registro = buscarPorSessao(estado, 'cs_test_falso_1') as RegistroPedido
    confirmarPagamento(registro, paga('cs_test_falso_1'))
    expect(recuperarCarrinho(estado, REF_1)).toBeNull()
  })
})

describe('descartarVencidos (24 h)', () => {
  it('23 h 59 min fica; 24 h + 1 ms some', async () => {
    const { estado, relogio, criar } = montar()
    await criar()
    relogio.avancar(VALIDADE_DO_REGISTRO_MS - 60_000)
    descartarVencidos(estado, relogio.agora())
    expect(estado.pedidos.size).toBe(1)
    relogio.avancar(60_000 + 1)
    descartarVencidos(estado, relogio.agora())
    expect(estado.pedidos.size).toBe(0)
  })

  it('VALIDADE_DO_REGISTRO_MS = 24 h', () => {
    expect(VALIDADE_DO_REGISTRO_MS).toBe(24 * 60 * 60 * 1000)
  })
})
```

- [ ] **Passo 3.4: Confirmar o vermelho.** Rode `npx vitest run tests/server`.
  Esperado: FALHA. O arquivo não carrega: `Cannot find module '../../server/pedidos'`. Se a saída for
  "No test files found", o passo 3.1.1 não foi aplicado.
- [ ] **Passo 3.5: Implementação mínima** em `server/pedidos.ts`:

```ts
import type { ItemCarrinho } from '../src/domain/carrinho'
import type { DadosCliente } from '../src/domain/cliente'
import { linhasDeCobranca, reconstruirCarrinho, totalEmCentavos, type ItemSolicitado } from '../src/domain/cobranca'
import { montarPedido, proximoNumeroPedido, resumirConfirmacao, type Pedido, type ResumoConfirmacao } from '../src/domain/pedido'
import type { GatewayPagamento, SessaoCriada, SituacaoSessao } from './gateway'

/** Validade padrão da sessão do Stripe (spec, dúvida 3). */
export const VALIDADE_DO_REGISTRO_MS = 24 * 60 * 60 * 1000

/** O que o servidor guarda de um pedido. SEM nome, telefone ou CPF completo. */
export interface RegistroPedido {
  ref: string
  idSessao: string
  confirmacao: ResumoConfirmacao
  totalCentavos: number
  estado: 'aguardando_pagamento' | 'pago'
  criadoEm: number
}

export interface Estado {
  pedidos: Map<string, RegistroPedido>
  ultimoNumero: number | null
}

export interface Dependencias {
  gateway: GatewayPagamento
  agora: () => number
  gerarRef: () => string
}

export interface EntradaPedido {
  itens: ItemSolicitado[]
  cliente: DadosCliente
  /** Origem já validada por quem chama (lista fechada de `origensPermitidas`). */
  origem: string
}

export type ResultadoCriacao = { tipo: 'criado'; url: string } | { tipo: 'invalido' } | { tipo: 'indisponivel' }

export type ResultadoConsulta =
  | { tipo: 'pago'; confirmacao: ResumoConfirmacao }
  | { tipo: 'aguardando_pagamento' }
  | { tipo: 'nao_encontrado' }
  | { tipo: 'indisponivel' }

export function criarEstado(): Estado {
  return { pedidos: new Map(), ultimoNumero: null }
}

export function descartarVencidos(estado: Estado, agora: number): void {
  for (const [ref, registro] of estado.pedidos) {
    if (agora - registro.criadoEm > VALIDADE_DO_REGISTRO_MS) estado.pedidos.delete(ref)
  }
}

export function buscarPorSessao(estado: Estado, idSessao: string): RegistroPedido | undefined {
  for (const registro of estado.pedidos.values()) {
    if (registro.idSessao === idSessao) return registro
  }
  return undefined
}

export async function criarPedido(estado: Estado, deps: Dependencias, entrada: EntradaPedido): Promise<ResultadoCriacao> {
  // Trecho SÍNCRONO (nenhum await até a reserva do número): duas requisições nunca recebem o mesmo número.
  const carrinho = reconstruirCarrinho(entrada.itens)
  if (carrinho === null) return { tipo: 'invalido' }
  const numero = proximoNumeroPedido(estado.ultimoNumero)
  let pedido: Pedido
  try {
    pedido = montarPedido(carrinho, entrada.cliente, numero)
  } catch {
    return { tipo: 'invalido' } // o número NÃO avança
  }
  estado.ultimoNumero = numero // reserva; fica consumido mesmo que o gateway falhe (PG-2 -> A)

  const ref = deps.gerarRef()
  const confirmacao = resumirConfirmacao(pedido)
  const totalCentavos = totalEmCentavos(pedido)
  // Fora do try: se o gateway LANÇAR (em vez de rejeitar), é erro inesperado e sobe para o catch-all (500).
  const sessaoPendente = deps.gateway.criarSessao({
    ref,
    numero,
    linhas: linhasDeCobranca(pedido),
    urlSucesso: `${entrada.origem}/?pagamento=sucesso&session_id={CHECKOUT_SESSION_ID}`,
    urlCancelado: `${entrada.origem}/?pagamento=cancelado&ref=${ref}`,
  })
  let sessao: SessaoCriada
  try {
    sessao = await sessaoPendente
  } catch {
    return { tipo: 'indisponivel' } // nada é guardado
  }
  estado.pedidos.set(ref, {
    ref,
    idSessao: sessao.id,
    confirmacao,
    totalCentavos,
    estado: 'aguardando_pagamento',
    criadoEm: deps.agora(),
  })
  return { tipo: 'criado', url: sessao.url }
}

/** Única função que muda `estado`. Idempotente; `pago` nunca volta atrás. */
export function confirmarPagamento(registro: RegistroPedido, situacao: SituacaoSessao): void {
  if (registro.estado === 'pago' || situacao.statusPagamento === 'unpaid') return
  if (situacao.totalCentavos !== registro.totalCentavos || situacao.moeda !== 'brl') {
    console.error('[pagamento] valor_divergente')
    return
  }
  registro.estado = 'pago'
}

export async function consultarConfirmacao(
  estado: Estado,
  gateway: GatewayPagamento,
  idSessao: string,
): Promise<ResultadoConsulta> {
  const registro = buscarPorSessao(estado, idSessao)
  if (registro === undefined) return { tipo: 'nao_encontrado' } // nunca consulta o Stripe por id que não criou
  if (registro.estado !== 'pago') {
    const situacaoPendente = gateway.consultarSessao(idSessao)
    let situacao: SituacaoSessao
    try {
      situacao = await situacaoPendente
    } catch {
      return { tipo: 'indisponivel' }
    }
    confirmarPagamento(registro, situacao)
  }
  return registro.estado === 'pago'
    ? { tipo: 'pago', confirmacao: registro.confirmacao }
    : { tipo: 'aguardando_pagamento' }
}

export function recuperarCarrinho(estado: Estado, ref: string): ItemCarrinho[] | null {
  const registro = estado.pedidos.get(ref)
  if (registro === undefined || registro.estado === 'pago') return null
  return registro.confirmacao.itens
}
```

- [ ] **Passo 3.6: Verde.** Rode `npx vitest run tests/server` (esperado: PASS, 20 testes) e `npx tsc -b`
  (esperado: exit 0, agora com o projeto `tsconfig.server.json`).
- [ ] **Passo 3.7: Mutações registradas (spec, achados 3 e 11).** Para cada uma: aplique, rode
  `npx vitest run tests/server/pedidos.test.ts`, copie a linha do teste que falhou para o relatório e REVERTA.
  1. **Retenção:** em `RegistroPedido` acrescente `cliente?: unknown` e, no `estado.pedidos.set(...)`, acrescente
     `cliente: pedido.cliente,`. Esperado: vermelho em "retenção: o estado serializado tem o resumo e NENHUM dado
     pessoal completo" e em "guarda só o resumo do domínio...".
  2. **Reserva do número:** apague a linha `estado.ultimoNumero = numero // reserva...` e escreva
     `estado.ultimoNumero = numero` imediatamente antes de `estado.pedidos.set(ref, {`. Esperado: vermelho em
     "concorrência: duas criações sem await entre elas..." (os dois recebem 1234).
  Depois de reverter, rode de novo: 20 verdes.
- [ ] **Passo 3.8: Checkpoint.** `npm test` (esperado: **296 testes em 28 arquivos**). Registre `vite.config.ts`,
  `tsconfig.server.json`, `tsconfig.json`, `server/gateway.ts`, `server/pedidos.ts`,
  `tests/apoio/gatewayFalso.ts`, `tests/server/pedidos.test.ts`.

---

### Task 4: Servidor — adaptador do Stripe: sessão, consulta, assinatura e tempo de espera (T4; L-2)

**O que já está provado e o que não está:** o arquivo abaixo compila contra os TIPOS reais do `stripe@23.2.0`
(conferido pelo planejador). O que ninguém executou ainda é o SDK de verdade: na réplica os testes rodaram contra
um esboço do pacote. Por isso um vermelho inesperado no passo 4.4 pode ser divergência de comportamento do SDK, e
aí vale a regra V-SDK-1 da tabela "Verificações antecipadas".

**Files:**
- Create: `tests/apoio/assinarWebhook.ts`, `server/gatewayStripe.ts`
- Test: `tests/server/gatewayStripe.test.ts` (novo), `tests/server/gatewayStripe.padrao.test.ts` (novo; PL-20)

**Interfaces:**
- Consumes: Task 3 (`server/gateway.ts`, `server/pedidos.ts`); `fatiasPorTamanho` (`cardapio.ts`);
  `LinhaCobranca` (Task 1); pacote `stripe` (Task 2).
- Produces (usado nas Tasks 6, 7 e 11):
  ```ts
  // tests/apoio/assinarWebhook.ts
  export const SEGREDO_WEBHOOK_FICTICIO: string
  export function assinarWebhook(corpo: string | Buffer, segredo: string, opcoes?: { carimbo?: number; esquema?: string }): string
  // server/gatewayStripe.ts
  export interface ClienteStripe { checkout: { sessions: { create(params): Promise<{ id: string; url: string | null }>; retrieve(id: string): Promise<{ id; payment_status: string; amount_total; currency }> } } }
  export type OpcoesDoCliente = { timeout: number; maxNetworkRetries: number }
  export interface ConfigStripe { chave: string; segredoWebhook: string; criarCliente?: (chave: string, opcoes: OpcoesDoCliente) => ClienteStripe }
  export function criarVerificadorDeEvento(segredoWebhook: string): GatewayPagamento['verificarEvento']
  export function criarGatewayStripe(config: ConfigStripe): GatewayPagamento
  ```

Três pontos que a spec vigente fixa e que o código abaixo já traz:
- **L-2, texto normativo** (copiado por script da spec vigente, Servidor > Adaptador; o padrão do SDK é 80 s de
  espera e 2 retentativas):

  > O cliente Stripe é criado com `timeout: 10000` e `maxNetworkRetries: 1`. Esgotado isso, vale o contrato
  > de falha do gateway já existente (502 → alerta do formulário).

- **Mudança de assinatura:** `criarGatewayStripe` recebe a FÁBRICA do cliente por injeção (`criarCliente?`), no
  lugar do parâmetro `cliente?` da 1ª versão da spec. O padrão é `(chave, opcoes) => new Stripe(chave, opcoes)`.
- **Falha fechado (PL-17):** no SDK o tipo de `payment_status` é uma união aberta. Qualquer valor fora de `paid` e
  `no_payment_required` vira `'unpaid'`: status desconhecido nunca confirma pedido.

- [ ] **Passo 4.1: Apoio de teste** em `tests/apoio/assinarWebhook.ts` (gera a assinatura pelo algoritmo
  documentado; é o "lado Stripe" dos testes, sem a biblioteca):

```ts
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
```

- [ ] **Passo 4.2: Escrever o teste (vermelho)** em `tests/server/gatewayStripe.test.ts`. Nenhum teste dá chave real
  nem chama método de rede do SDK: `criarSessao`/`consultarSessao` usam o cliente falso devolvido pela fábrica
  injetada, e a verificação de assinatura é HMAC local.

```ts
// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ehErroAssinatura, type PedidoParaCobrar } from '../../server/gateway'
import { criarGatewayStripe, criarVerificadorDeEvento, type ClienteStripe, type ConfigStripe } from '../../server/gatewayStripe'
import { confirmarPagamento, type RegistroPedido } from '../../server/pedidos'
import { SEGREDO_WEBHOOK_FICTICIO, assinarWebhook } from '../apoio/assinarWebhook'
import { DADOS_PESSOAIS_FICTICIOS } from '../apoio/gatewayFalso'

const SESSAO = { id: 'cs_test_abc', payment_status: 'paid', amount_total: 5700, currency: 'brl' }
// Corpo com espaçamento fora do padrão e acento: a assinatura vale para ESTES bytes, não para o JSON reserializado.
const CORPO = `{"id": "evt_test_1",  "type": "checkout.session.completed", "data": {"object": ${JSON.stringify({
  ...SESSAO,
  customer_details: { email: 'ana@exemplo.invalid', name: 'Ana Exemplo' },
})}}, "obs": "confirmação"}`
const corpoCru = Buffer.from(CORPO, 'utf8')

function capturarErro(f: () => unknown): unknown {
  try {
    f()
  } catch (erro) {
    return erro
  }
  throw new Error('a função não lançou')
}

function clienteFalso() {
  const create = vi.fn<ClienteStripe['checkout']['sessions']['create']>(async () => ({
    id: 'cs_test_abc',
    url: 'https://checkout.stripe.com/c/pay/cs_test_abc#fragmento',
  }))
  const retrieve = vi.fn<ClienteStripe['checkout']['sessions']['retrieve']>()
  const cliente: ClienteStripe = { checkout: { sessions: { create, retrieve } } }
  return { cliente, create, retrieve }
}

const PEDIDO: PedidoParaCobrar = {
  ref: '00000000-0000-4000-8000-000000000001',
  numero: 1234,
  linhas: [
    { tipo: 'item', nome: 'Margherita da casa', tam: 'M', valorUnitarioCentavos: 4500, quantidade: 2 },
    { tipo: 'item', nome: 'Calabresa da Dona', tam: 'G', valorUnitarioCentavos: 6000, quantidade: 1 },
    { tipo: 'entrega', valorUnitarioCentavos: 1200, quantidade: 1 },
  ],
  urlSucesso: 'http://localhost:3102/?pagamento=sucesso&session_id={CHECKOUT_SESSION_ID}',
  urlCancelado: 'http://localhost:3102/?pagamento=cancelado&ref=00000000-0000-4000-8000-000000000001',
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criarVerificadorDeEvento (biblioteca oficial, sem rede e sem STRIPE_SECRET_KEY)', () => {
  const verificar = criarVerificadorDeEvento(SEGREDO_WEBHOOK_FICTICIO)

  it('assinatura certa -> devolve o tipo e só os 4 campos da sessão', () => {
    const evento = verificar(corpoCru, assinarWebhook(corpoCru, SEGREDO_WEBHOOK_FICTICIO))
    expect(evento).toEqual({
      tipo: 'checkout.session.completed',
      sessao: { id: 'cs_test_abc', statusPagamento: 'paid', totalCentavos: 5700, moeda: 'brl' },
    })
    expect(JSON.stringify(evento)).not.toContain('exemplo.invalid')
  })

  it('status de pagamento desconhecido no evento -> unpaid (falha fechado)', () => {
    const novo = Buffer.from(
      JSON.stringify({ id: 'evt_test_3', type: 'checkout.session.completed', data: { object: { ...SESSAO, payment_status: 'status_que_nao_existe' } } }),
    )
    expect(verificar(novo, assinarWebhook(novo, SEGREDO_WEBHOOK_FICTICIO)).sessao?.statusPagamento).toBe('unpaid')
  })

  it('evento de outro tipo -> sessao null', () => {
    const outro = Buffer.from(JSON.stringify({ id: 'evt_test_2', type: 'payment_intent.succeeded', data: { object: SESSAO } }))
    expect(verificar(outro, assinarWebhook(outro, SEGREDO_WEBHOOK_FICTICIO))).toEqual({
      tipo: 'payment_intent.succeeded',
      sessao: null,
    })
  })

  const agora = () => Math.floor(Date.now() / 1000)
  const trocado = Buffer.from(CORPO.replace('evt_test_1', 'evt_test_2'), 'utf8') // 1 byte diferente, JSON ainda válido

  it.each<[string, Buffer, () => string | null]>([
    ['segredo errado', corpoCru, () => assinarWebhook(corpoCru, 'outro-segredo-ficticio')],
    ['1 byte do corpo trocado', trocado, () => assinarWebhook(corpoCru, SEGREDO_WEBHOOK_FICTICIO)],
    ['corpo reserializado', Buffer.from(JSON.stringify(JSON.parse(CORPO))), () => assinarWebhook(corpoCru, SEGREDO_WEBHOOK_FICTICIO)],
    ['cabeçalho ausente', corpoCru, () => null],
    ['cabeçalho vazio', corpoCru, () => ''],
    ['carimbo de 6 minutos atrás', corpoCru, () => assinarWebhook(corpoCru, SEGREDO_WEBHOOK_FICTICIO, { carimbo: agora() - 360 })],
    ['só v0=', corpoCru, () => assinarWebhook(corpoCru, SEGREDO_WEBHOOK_FICTICIO, { esquema: 'v0' })],
  ])('recusa: %s -> ErroAssinatura', (_nome, corpo, assinatura) => {
    const erro = capturarErro(() => verificar(corpo, assinatura()))
    expect(ehErroAssinatura(erro)).toBe(true)
  })

  it('o ErroAssinatura não tem cause nem carrega o corpo ou o cabeçalho', () => {
    const cabecalho = assinarWebhook(corpoCru, 'outro-segredo-ficticio')
    const erro = capturarErro(() => verificar(corpoCru, cabecalho)) as Error
    expect(erro.message).toBe('Assinatura inválida')
    expect(erro.cause).toBeUndefined()
    const texto = `${String(erro)} ${JSON.stringify(erro)} ${JSON.stringify(Object.getOwnPropertyNames(erro).filter((n) => n !== 'stack').map((n) => (erro as unknown as Record<string, unknown>)[n]))}`
    for (const proibido of [cabecalho, 'evt_test_1', 'exemplo.invalid', 'Ana Exemplo', SEGREDO_WEBHOOK_FICTICIO]) {
      expect(texto).not.toContain(proibido)
    }
  })
})

describe('criarGatewayStripe', () => {
  const montar = () => {
    const falso = clienteFalso()
    const criarCliente = vi.fn<NonNullable<ConfigStripe['criarCliente']>>(() => falso.cliente)
    const gateway = criarGatewayStripe({ chave: 'rk_test_ficticia', segredoWebhook: SEGREDO_WEBHOOK_FICTICIO, criarCliente })
    return { ...falso, criarCliente, gateway }
  }

  it('L-2: a fábrica do cliente é chamada uma vez, com a chave e EXATAMENTE { timeout: 10000, maxNetworkRetries: 1 }', () => {
    const { criarCliente } = montar()
    expect(criarCliente).toHaveBeenCalledTimes(1)
    const [chave, opcoes] = criarCliente.mock.calls[0]
    expect(chave).toBe('rk_test_ficticia')
    expect(opcoes).toEqual({ timeout: 10000, maxNetworkRetries: 1 })
    expect(Object.keys(opcoes).sort()).toEqual(['maxNetworkRetries', 'timeout'])
  })

  it('L-2: sem fábrica injetada, o cliente real nasce sem rede e sem lançar', () => {
    const gateway = criarGatewayStripe({ chave: 'rk_test_ficticia', segredoWebhook: SEGREDO_WEBHOOK_FICTICIO })
    expect(typeof gateway.criarSessao).toBe('function')
  })

  it('criarSessao envia EXATAMENTE os parâmetros da spec e devolve id + url', async () => {
    const { gateway, create } = montar()
    expect(await gateway.criarSessao(PEDIDO)).toEqual({
      id: 'cs_test_abc',
      url: 'https://checkout.stripe.com/c/pay/cs_test_abc#fragmento',
    })
    expect(create).toHaveBeenCalledTimes(1)
    const params = create.mock.calls[0][0]
    expect(params).toEqual({
      mode: 'payment',
      ui_mode: 'hosted_page',
      line_items: [
        {
          price_data: {
            currency: 'brl',
            product_data: { name: 'Margherita da casa', description: 'Tamanho M · 6 fatias' },
            unit_amount: 4500,
          },
          quantity: 2,
        },
        {
          price_data: {
            currency: 'brl',
            product_data: { name: 'Calabresa da Dona', description: 'Tamanho G · 8 fatias' },
            unit_amount: 6000,
          },
          quantity: 1,
        },
        { price_data: { currency: 'brl', product_data: { name: 'Entrega' }, unit_amount: 1200 }, quantity: 1 },
      ],
      success_url: 'http://localhost:3102/?pagamento=sucesso&session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'http://localhost:3102/?pagamento=cancelado&ref=00000000-0000-4000-8000-000000000001',
      client_reference_id: '00000000-0000-4000-8000-000000000001',
      metadata: { pedido: '1234' },
      integration_identifier: 'donamassa_checkout_hospedado_qkzvbrtm',
    })
    for (const chave of ['payment_method_types', 'customer_email', 'customer', 'shipping_options', 'expires_at', 'locale']) {
      expect(params).not.toHaveProperty(chave)
    }
    const texto = JSON.stringify(params)
    for (const dado of DADOS_PESSOAIS_FICTICIOS) expect(texto).not.toContain(dado)
  })

  it('consultarSessao devolve só os 4 campos, mesmo com customer_details na sessão', async () => {
    const { gateway, retrieve } = montar()
    retrieve.mockResolvedValueOnce({
      ...SESSAO,
      payment_status: 'unpaid',
      customer_details: { email: 'ana@exemplo.invalid' },
    } as Awaited<ReturnType<ClienteStripe['checkout']['sessions']['retrieve']>>)
    const situacao = await gateway.consultarSessao('cs_test_abc')
    expect(retrieve).toHaveBeenCalledWith('cs_test_abc')
    expect(situacao).toEqual({ id: 'cs_test_abc', statusPagamento: 'unpaid', totalCentavos: 5700, moeda: 'brl' })
    expect(Object.keys(situacao).sort()).toEqual(['id', 'moeda', 'statusPagamento', 'totalCentavos'])
  })

  it.each(['status_que_nao_existe', '', 'PAID', 'processing'])(
    'falha fechado: payment_status %j vira unpaid e NÃO confirma o pedido',
    async (status) => {
      const { gateway, retrieve } = montar()
      retrieve.mockResolvedValueOnce({ ...SESSAO, payment_status: status })
      const situacao = await gateway.consultarSessao('cs_test_abc')
      expect(situacao.statusPagamento).toBe('unpaid')
      const registro: RegistroPedido = {
        ref: PEDIDO.ref,
        idSessao: 'cs_test_abc',
        confirmacao: { numero: 1234, itens: [], total: 57, cpfMascarado: null },
        totalCentavos: 5700,
        estado: 'aguardando_pagamento',
        criadoEm: 0,
      }
      confirmarPagamento(registro, situacao)
      expect(registro.estado).toBe('aguardando_pagamento')
    },
  )

  it.each(['paid', 'no_payment_required'])('payment_status %s é repassado como está', async (status) => {
    const { gateway, retrieve } = montar()
    retrieve.mockResolvedValueOnce({ ...SESSAO, payment_status: status })
    expect((await gateway.consultarSessao('cs_test_abc')).statusPagamento).toBe(status)
  })

  it('falha do Stripe: rejeita com mensagem fixa e loga só type/code', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { gateway, create, retrieve } = montar()
    const erroDoSdk = Object.assign(new Error('No such session para Ana Exemplo rk_test_ficticia'), {
      type: 'StripeInvalidRequestError',
      code: 'resource_missing',
      raw: { message: 'Ana Exemplo' },
    })
    create.mockRejectedValueOnce(erroDoSdk)
    retrieve.mockRejectedValueOnce(Object.assign(new Error('x'), { type: 'tipo com espaço', code: 42 }))
    const erro = await gateway.criarSessao(PEDIDO).catch((e: unknown) => e as Error)
    expect(erro).toBeInstanceOf(Error)
    expect((erro as Error).message).toBe('Falha no gateway de pagamento')
    expect((erro as Error).cause).toBeUndefined()
    await expect(gateway.consultarSessao('cs_test_abc')).rejects.toThrow('Falha no gateway de pagamento')
    expect(log.mock.calls).toEqual([
      ['[pagamento] stripe_falhou StripeInvalidRequestError/resource_missing'],
      ['[pagamento] stripe_falhou -/-'],
    ])
  })

  it('sessão criada sem url -> rejeita (vira 502 na rota)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { gateway, create } = montar()
    create.mockResolvedValueOnce({ id: 'cs_test_abc', url: null })
    await expect(gateway.criarSessao(PEDIDO)).rejects.toThrow('Falha no gateway de pagamento')
  })

  it('verificarEvento do gateway é o mesmo verificador', () => {
    const { gateway } = montar()
    expect(gateway.verificarEvento(corpoCru, assinarWebhook(corpoCru, SEGREDO_WEBHOOK_FICTICIO)).tipo).toBe('checkout.session.completed')
    expect(ehErroAssinatura(capturarErro(() => gateway.verificarEvento(corpoCru, null)))).toBe(true)
  })
})
```

  E, em `tests/server/gatewayStripe.padrao.test.ts`, a prova da fábrica PADRÃO (L-2): sem ela, trocar o padrão para
  `new Stripe(chave)`, sem as opções, passaria em todos os testes acima.

```ts
// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

// L-2, fábrica PADRÃO do cliente: prova os argumentos com que `criarGatewayStripe` constrói o cliente do SDK quando
// ninguém injeta `criarCliente`. O pacote `stripe` é substituído por um construtor que só anota os argumentos:
// nenhuma rede, nenhuma chave real. Fica num arquivo próprio porque o `vi.mock` vale para o arquivo inteiro, e
// `gatewayStripe.test.ts` precisa da biblioteca de verdade para a assinatura.
const construcoes = vi.hoisted(() => [] as unknown[][])

vi.mock('stripe', () => ({
  default: class StripeAnotado {
    checkout = { sessions: { create: vi.fn(), retrieve: vi.fn() } }
    webhooks = { constructEvent: vi.fn() }
    constructor(...argumentos: unknown[]) {
      construcoes.push(argumentos)
    }
  },
}))

describe('criarGatewayStripe sem fábrica injetada (L-2)', () => {
  it('constrói o cliente com a chave e EXATAMENTE { timeout: 10000, maxNetworkRetries: 1 }', async () => {
    const { criarGatewayStripe } = await import('../../server/gatewayStripe')
    construcoes.length = 0
    criarGatewayStripe({ chave: 'rk_test_ficticia', segredoWebhook: 'segredo-ficticio-de-teste' })
    const doCliente = construcoes.filter(([chave]) => chave === 'rk_test_ficticia')
    expect(doCliente).toEqual([['rk_test_ficticia', { timeout: 10000, maxNetworkRetries: 1 }]])
    // a outra instância é a do verificador de assinatura: chave fictícia fixa, sem a chave de API
    expect(construcoes.filter(([chave]) => chave !== 'rk_test_ficticia')).toEqual([['sk_test_local']])
  })
})
```

- [ ] **Passo 4.3: Confirmar o vermelho.** Rode
  `npx vitest run tests/server/gatewayStripe.test.ts tests/server/gatewayStripe.padrao.test.ts`.
  Esperado: FALHA nos dois arquivos. O primeiro não carrega: `Cannot find module '../../server/gatewayStripe'`. **O planejador não
  observou este vermelho: veja-o e cole a linha no relatório.**
- [ ] **Passo 4.4: Implementação mínima** em `server/gatewayStripe.ts` (o ÚNICO arquivo do projeto que importa
  `stripe`):

```ts
import Stripe from 'stripe'
import { fatiasPorTamanho } from '../src/domain/cardapio'
import type { LinhaCobranca } from '../src/domain/cobranca'
import {
  ErroAssinatura,
  EVENTOS_DE_PAGAMENTO,
  type EventoPagamento,
  type GatewayPagamento,
  type PedidoParaCobrar,
  type SessaoCriada,
  type SituacaoSessao,
} from './gateway'

const IDENTIFICADOR_DA_INTEGRACAO = 'donamassa_checkout_hospedado_qkzvbrtm'
/** Verificar assinatura é HMAC local, sem rede: esta chave fictícia só existe porque `new Stripe('')` lança. */
const CHAVE_SO_PARA_VERIFICAR = 'sk_test_local'

/** Opções do cliente do SDK (L-2): sem elas o padrão é 80 s de espera e 2 retentativas. */
const OPCOES_DO_CLIENTE = { timeout: 10000, maxNetworkRetries: 1 }

/**
 * Os únicos 4 campos que o servidor lê de uma sessão. O resto (`customer_details`, ...) nunca sai daqui.
 * `payment_status` é `string`: no SDK o tipo é uma união ABERTA (aceita valores que ainda não existem).
 */
interface SessaoLida {
  id: string
  payment_status: string
  amount_total: number | null
  currency: string | null
}

/** O pedaço do SDK que o adaptador usa. Os testes injetam, pela fábrica, um cliente falso com esta forma. */
export interface ClienteStripe {
  checkout: {
    sessions: {
      create(params: Stripe.Checkout.SessionCreateParams): Promise<{ id: string; url: string | null }>
      retrieve(id: string): Promise<SessaoLida>
    }
  }
}

export type OpcoesDoCliente = typeof OPCOES_DO_CLIENTE

export interface ConfigStripe {
  chave: string
  segredoWebhook: string
  /** Fábrica do cliente do SDK. Só os testes passam; o padrão cria o cliente real. */
  criarCliente?: (chave: string, opcoes: OpcoesDoCliente) => ClienteStripe
}

function criarClienteReal(chave: string, opcoes: OpcoesDoCliente): ClienteStripe {
  return new Stripe(chave, opcoes) // instância; nunca chave global
}

/** Falha FECHADO: status que o servidor não conhece conta como não pago, e o pedido não é confirmado. */
function statusDe(valor: string): SituacaoSessao['statusPagamento'] {
  return valor === 'paid' || valor === 'no_payment_required' ? valor : 'unpaid'
}

function situacaoDe(sessao: SessaoLida): SituacaoSessao {
  return {
    id: sessao.id,
    statusPagamento: statusDe(sessao.payment_status),
    totalCentavos: sessao.amount_total,
    moeda: sessao.currency,
  }
}

function linhaDoStripe(linha: LinhaCobranca): Stripe.Checkout.SessionCreateParams.LineItem {
  if (linha.tipo === 'entrega') {
    return {
      price_data: { currency: 'brl', product_data: { name: 'Entrega' }, unit_amount: linha.valorUnitarioCentavos },
      quantity: 1,
    }
  }
  return {
    price_data: {
      currency: 'brl',
      product_data: { name: linha.nome, description: `Tamanho ${linha.tam} · ${fatiasPorTamanho(linha.tam)}` },
      unit_amount: linha.valorUnitarioCentavos,
    },
    quantity: linha.quantidade,
  }
}

/** Do erro do Stripe só `type` e `code`, e só se forem identificadores simples. Nunca `message`, `raw` ou a chave. */
function campoSeguro(valor: unknown): string {
  return typeof valor === 'string' && /^[A-Za-z0-9_]{1,60}$/.test(valor) ? valor : '-'
}

function falhaDoStripe(erro: unknown): Error {
  const lido = (typeof erro === 'object' && erro !== null ? erro : {}) as { type?: unknown; code?: unknown }
  console.error(`[pagamento] stripe_falhou ${campoSeguro(lido.type)}/${campoSeguro(lido.code)}`)
  return new Error('Falha no gateway de pagamento') // mensagem fixa, sem `cause`
}

/** NÃO depende da chave de API: é o que o modo `e2e` usa, com o segredo fictício. */
export function criarVerificadorDeEvento(segredoWebhook: string): GatewayPagamento['verificarEvento'] {
  const stripe = new Stripe(CHAVE_SO_PARA_VERIFICAR)
  return (corpoCru, assinatura) => {
    let evento: Stripe.Event
    try {
      evento = stripe.webhooks.constructEvent(corpoCru, assinatura ?? '', segredoWebhook)
    } catch {
      throw new ErroAssinatura() // o erro do SDK carrega `header` e `payload`: não é repassado nem logado
    }
    if (!EVENTOS_DE_PAGAMENTO.includes(evento.type)) return { tipo: evento.type, sessao: null }
    return { tipo: evento.type, sessao: situacaoDe(evento.data.object as unknown as SessaoLida) }
  }
}

export function criarGatewayStripe({ chave, segredoWebhook, criarCliente = criarClienteReal }: ConfigStripe): GatewayPagamento {
  const stripe = criarCliente(chave, OPCOES_DO_CLIENTE)
  const verificarEvento = criarVerificadorDeEvento(segredoWebhook)
  return {
    async criarSessao(pedido: PedidoParaCobrar): Promise<SessaoCriada> {
      const params: Stripe.Checkout.SessionCreateParams = {
        mode: 'payment',
        ui_mode: 'hosted_page',
        line_items: pedido.linhas.map(linhaDoStripe),
        success_url: pedido.urlSucesso,
        cancel_url: pedido.urlCancelado,
        client_reference_id: pedido.ref,
        metadata: { pedido: String(pedido.numero) },
        integration_identifier: IDENTIFICADOR_DA_INTEGRACAO,
      }
      try {
        const sessao = await stripe.checkout.sessions.create(params)
        if (typeof sessao.url !== 'string') throw new Error('sessão sem url')
        return { id: sessao.id, url: sessao.url }
      } catch (erro) {
        throw falhaDoStripe(erro)
      }
    },
    async consultarSessao(idSessao: string): Promise<SituacaoSessao> {
      try {
        return situacaoDe(await stripe.checkout.sessions.retrieve(idSessao))
      } catch (erro) {
        throw falhaDoStripe(erro)
      }
    },
    verificarEvento(corpoCru: Buffer, assinatura: string | null): EventoPagamento {
      return verificarEvento(corpoCru, assinatura)
    },
  }
}
```

  Rode `npx vitest run tests/server/gatewayStripe.test.ts tests/server/gatewayStripe.padrao.test.ts` (esperado: PASS,
  24 + 1 testes) e `npx tsc -b` (esperado:
  exit 0).
  - `tsc` vermelho neste arquivo: o planejador o compilou contra os tipos do `stripe@23.2.0`. Confira a versão
    instalada (passo 2.2). **PARE e reporte** com a versão e a mensagem (V-SDK-2); não troque valor, não remova
    chave e não acrescente `as`.
  - Um caso de RECUSA de assinatura passa quando devia falhar, o caso de assinatura certa falha, ou "sem fábrica
    injetada, o cliente real nasce sem rede e sem lançar" falha: **PARE e reporte** (V-SDK-1). É a primeira vez
    que estes testes rodam contra o SDK de verdade.
- [ ] **Passo 4.5: Provas por mutação (registrar no relatório, com o vermelho observado, e reverter cada uma).**
  Depois de cada uma rode `npx vitest run tests/server/gatewayStripe.test.ts tests/server/gatewayStripe.padrao.test.ts`.
  1. **Assinatura (spec, obrigatória).** Em `criarVerificadorDeEvento`, troque a linha do `constructEvent` por
     `evento = JSON.parse(corpoCru.toString('utf8')) as Stripe.Event`. Esperado: vermelho nos 7 casos de recusa
     ("segredo errado", "1 byte do corpo trocado", "corpo reserializado", "cabeçalho ausente", "cabeçalho vazio",
     "carimbo de 6 minutos atrás", "só v0=") e em 2 testes que dependem deles.
  2. **Falha fechado.** Em `statusDe`, troque o corpo por `return valor as SituacaoSessao['statusPagamento']`.
     Esperado: vermelho em "status de pagamento desconhecido no evento -> unpaid" e nos 4 casos de "falha fechado:
     payment_status ... vira unpaid e NÃO confirma o pedido".
  3. **Tempo de espera (L-2).** Em `OPCOES_DO_CLIENTE`, apague `maxNetworkRetries: 1`. Esperado: vermelho em
     "L-2: a fábrica do cliente é chamada uma vez...".
  4. **Fábrica padrão (L-2).** Em `criarClienteReal`, troque `new Stripe(chave, opcoes)` por `new Stripe(chave)` (e o
     parâmetro por `_opcoes`, para o `tsc` não reclamar). Esperado: vermelho em "constrói o cliente com a chave e
     EXATAMENTE { timeout: 10000, maxNetworkRetries: 1 }" (`gatewayStripe.padrao.test.ts`), com os 24 do outro
     arquivo verdes — é exatamente o buraco que esse arquivo fecha.
  Reverta e rode de novo: 25 verdes.
- [ ] **Passo 4.6: Checkpoint.** `npm test` (esperado: **321 testes em 30 arquivos**) e `npx tsc -b` (exit 0).
  Registre `tests/apoio/assinarWebhook.ts`, `server/gatewayStripe.ts`, `tests/server/gatewayStripe.test.ts`,
  `tests/server/gatewayStripe.padrao.test.ts`.

---

### Task 5: Servidor — rotas HTTP sobre `Request`/`Response` (T5, parte 1)

**Files:**
- Create: `server/app.ts`
- Test: `tests/server/app.test.ts` (novo)

**Interfaces:**
- Consumes: Tasks 3 e 4 (`server/gateway.ts`, `server/pedidos.ts`, `tests/apoio/*`).
- Produces (usado nas Tasks 6 e 7):
  ```ts
  export interface ConfigGatewayStripe { chave: string; segredoWebhook: string }
  export interface OpcoesContexto {
    modo: string
    env: Record<string, string | undefined>
    criarGatewayStripe: (config: ConfigGatewayStripe) => GatewayPagamento
    gatewayDuble?: GatewayPagamento
    agora?: () => number
    gerarRef?: () => string
  }
  export interface Contexto { estado: Estado; gateway: GatewayPagamento | null; webhookConfigurado: boolean; agora: () => number; gerarRef: () => string }
  export function criarContexto(opcoes: OpcoesContexto): Contexto
  export function origensPermitidas(porta: number): string[]
  export function limiteDeCorpo(metodo: string, caminho: string): number
  export function respostaDeErro(status: number, codigo: string): Response
  export function lerEntradaPedido(json: unknown): { itens: ItemSolicitado[]; cliente: DadosCliente } | null
  export function tratar(request: Request, ctx: Contexto, porta: number): Promise<Response>
  ```

Contrato das rotas (spec, "Servidor > Rotas"), para conferir o teste contra a spec antes de escrever o código:

| Rota | Respostas |
|---|---|
| `POST /api/pedidos` | 201 `{ url }` · 400 `pedido_invalido` · 403 `origem_nao_permitida` · 413 `corpo_grande_demais` (> 10 KB) · 415 `tipo_nao_suportado` · 502 `pagamento_indisponivel` · 503 `pagamento_nao_configurado` |
| `GET /api/pedidos/confirmacao?session_id=` | 200 `{ estado: 'pago', confirmacao }` · 200 `{ estado: 'aguardando_pagamento' }` · 404 `pedido_nao_encontrado` · 502 |
| `GET /api/pedidos/carrinho?ref=` | 200 `{ itens }` · 404 `pedido_nao_encontrado` |
| `POST /api/stripe/webhook` | 200 `{ recebido: true }` · 400 `assinatura_invalida` · 413 (> 256 KB) · 503 |
| qualquer outra sob `/api` (inclusive `OPTIONS`) | 404 `rota_nao_encontrada`, sem cabeçalho `Access-Control-Allow-*` |
| exceção inesperada | 500 `erro_interno` + UM `console.error('[pagamento] erro_interno')` |

- [ ] **Passo 5.1: Escrever o teste (vermelho)** em `tests/server/app.test.ts`. A guarda de log do `afterEach` vale
  para TODOS os testes do arquivo: nenhum argumento de `console.*` pode conter dado pessoal fictício, a chave
  fictícia nem o segredo fictício.

```ts
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import {
  criarContexto,
  lerEntradaPedido,
  limiteDeCorpo,
  origensPermitidas,
  tratar,
  type OpcoesContexto,
} from '../../server/app'
import type { SituacaoSessao } from '../../server/gateway'
import { SEGREDO_WEBHOOK_FICTICIO } from '../apoio/assinarWebhook'
import { CLIENTE_COM_ERROS, CLIENTE_FICTICIO, DADOS_PESSOAIS_FICTICIOS, criarGatewayFalso, criarRelogio } from '../apoio/gatewayFalso'

const PORTA = 3102
const BASE = `http://localhost:${PORTA}`
const CHAVE_FICTICIA = 'rk_test_ficticia'
const PEDIDO_VALIDO = { itens: [{ key: 'margherita-M', qty: 1 }], cliente: CLIENTE_FICTICIO }
const REF_1 = '00000000-0000-4000-8000-000000000001'
const SESSAO_1 = 'cs_test_falso_1'

function montar(opcoes: Partial<OpcoesContexto> = {}) {
  const gateway = criarGatewayFalso()
  const relogio = criarRelogio()
  const fabrica = vi.fn(() => gateway)
  const ctx = criarContexto({
    modo: 'development',
    env: { STRIPE_SECRET_KEY: CHAVE_FICTICIA, STRIPE_WEBHOOK_SECRET: SEGREDO_WEBHOOK_FICTICIO },
    criarGatewayStripe: fabrica,
    agora: relogio.agora,
    gerarRef: relogio.gerarRef,
    ...opcoes,
  })
  return { ctx, gateway, relogio, fabrica }
}

function postPedido(corpo: unknown, cabecalhos: Record<string, string> = {}): Request {
  return new Request(`${BASE}/api/pedidos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...cabecalhos },
    body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
  })
}

function postWebhook(evento: unknown, assinatura: string | null = 'assinatura-valida'): Request {
  return new Request(`${BASE}/api/stripe/webhook`, {
    method: 'POST',
    headers: assinatura === null ? {} : { 'stripe-signature': assinatura },
    body: typeof evento === 'string' ? evento : JSON.stringify(evento),
  })
}

const get = (caminho: string) => new Request(`${BASE}${caminho}`)

const sessaoPaga = (extra: Partial<SituacaoSessao> = {}): SituacaoSessao => ({
  id: SESSAO_1,
  statusPagamento: 'paid',
  totalCentavos: 5700,
  moeda: 'brl',
  ...extra,
})

const eventoPago = (tipo = 'checkout.session.completed', extra: Partial<SituacaoSessao> = {}) => ({
  tipo,
  sessao: sessaoPaga(extra),
})

async function corpoDe(resposta: Response): Promise<unknown> {
  return JSON.parse(await resposta.text())
}

async function esperaErro(resposta: Response, status: number, codigo: string) {
  expect(resposta.status).toBe(status)
  expect(resposta.headers.get('content-type')).toBe('application/json; charset=utf-8')
  expect(await resposta.text()).toBe(`{"erro":"${codigo}"}`)
}

/** Cria um pedido válido e devolve o contexto pronto (1 registro, `aguardando_pagamento`). */
async function comPedidoCriado(opcoes: Partial<OpcoesContexto> = {}) {
  const m = montar(opcoes)
  expect((await tratar(postPedido(PEDIDO_VALIDO), m.ctx, PORTA)).status).toBe(201)
  return m
}

const estadoDoPedido = (m: { ctx: { estado: { pedidos: Map<string, { estado: string }> } } }) =>
  m.ctx.estado.pedidos.get(REF_1)?.estado

// Guarda de log (LGPD): vale para TODOS os testes deste arquivo, inclusive 400, 502, 500 e webhook inválido.
const METODOS_DE_CONSOLE = ['log', 'info', 'warn', 'error', 'debug'] as const
let espioes: MockInstance[] = []
const logsDeErro = () => espioes[3].mock.calls

beforeEach(() => {
  espioes = METODOS_DE_CONSOLE.map((metodo) => vi.spyOn(console, metodo).mockImplementation(() => {}))
})

afterEach(() => {
  // As DUAS formas, concatenadas: String(a) enxerga Error (cujo JSON é "{}"); JSON.stringify(a) enxerga objeto comum.
  const argumentos = espioes.flatMap((espiao) => espiao.mock.calls.flat().map((a) => `${String(a)} ${JSON.stringify(a) ?? ''}`))
  vi.restoreAllMocks()
  for (const argumento of argumentos) {
    for (const proibido of [...DADOS_PESSOAIS_FICTICIOS, '456.789', CHAVE_FICTICIA, SEGREDO_WEBHOOK_FICTICIO]) {
      expect(argumento).not.toContain(proibido)
    }
  }
})

describe('POST /api/pedidos', () => {
  it('feliz: 201 só com a chave url; nenhum log', async () => {
    const { ctx } = montar()
    const resposta = await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA)
    expect(resposta.status).toBe(201)
    expect(resposta.headers.get('content-type')).toBe('application/json; charset=utf-8')
    expect(await corpoDe(resposta)).toEqual({ url: 'https://checkout.stripe.com/c/pay/cs_test_falso_1' })
    expect(espioes.flatMap((e) => e.mock.calls)).toEqual([])
  })

  it('valor adulterado: preco e total vindos do navegador são ignorados (unit_amount 4500)', async () => {
    const { ctx, gateway } = montar()
    const adulterado = {
      itens: [{ key: 'margherita-M', qty: 1, preco: 1, nome: 'x' }],
      cliente: CLIENTE_FICTICIO,
      total: 1,
    }
    expect((await tratar(postPedido(adulterado), ctx, PORTA)).status).toBe(201)
    expect(gateway.criarSessao.mock.calls[0][0].linhas).toEqual([
      { tipo: 'item', nome: 'Margherita da casa', tam: 'M', valorUnitarioCentavos: 4500, quantidade: 1 },
      { tipo: 'entrega', valorUnitarioCentavos: 1200, quantidade: 1 },
    ])
    expect(ctx.estado.pedidos.get(REF_1)?.totalCentavos).toBe(5700)
  })

  it.each([
    ['JSON malformado', '{"itens": ['],
    ['itens vazio', { ...PEDIDO_VALIDO, itens: [] }],
    ['chave desconhecida', { ...PEDIDO_VALIDO, itens: [{ key: 'portuguesa-M', qty: 1 }] }],
    ['qty 0', { ...PEDIDO_VALIDO, itens: [{ key: 'margherita-M', qty: 0 }] }],
    ['cliente inválido', { ...PEDIDO_VALIDO, cliente: CLIENTE_COM_ERROS }],
  ])('400 pedido_invalido: %s', async (_nome, corpo) => {
    const { ctx, gateway } = montar()
    await esperaErro(await tratar(postPedido(corpo), ctx, PORTA), 400, 'pedido_invalido')
    expect(gateway.criarSessao).not.toHaveBeenCalled()
    expect(ctx.estado.pedidos.size).toBe(0)
  })

  it.each<[string, unknown]>([
    ['corpo null', null],
    ['corpo []', []],
    ['corpo "texto"', 'texto'],
    ['corpo {}', {}],
    ['itens ausente', { cliente: CLIENTE_FICTICIO }],
    ['itens null', { itens: null, cliente: CLIENTE_FICTICIO }],
    ['itens {}', { itens: {}, cliente: CLIENTE_FICTICIO }],
    ['itens [null]', { itens: [null], cliente: CLIENTE_FICTICIO }],
    ['itens ["margherita-M"]', { itens: ['margherita-M'], cliente: CLIENTE_FICTICIO }],
    ['key número', { itens: [{ key: 1, qty: 1 }], cliente: CLIENTE_FICTICIO }],
    ['qty string', { itens: [{ key: 'margherita-M', qty: '1' }], cliente: CLIENTE_FICTICIO }],
    ['cliente ausente', { itens: PEDIDO_VALIDO.itens }],
    ['cliente null', { itens: PEDIDO_VALIDO.itens, cliente: null }],
    ['cliente []', { itens: PEDIDO_VALIDO.itens, cliente: [] }],
    ['cliente.nome número', { itens: PEDIDO_VALIDO.itens, cliente: { ...CLIENTE_FICTICIO, nome: 123 } }],
    ['cliente.telefone ausente', { itens: PEDIDO_VALIDO.itens, cliente: { nome: 'Ana Exemplo', querCPF: false, cpf: '' } }],
    ['cliente.querCPF string', { itens: PEDIDO_VALIDO.itens, cliente: { ...CLIENTE_FICTICIO, querCPF: 'sim' } }],
    ['cliente.cpf null', { itens: PEDIDO_VALIDO.itens, cliente: { ...CLIENTE_FICTICIO, cpf: null } }],
  ])('forma da entrada, 400 sem chamar o gateway: %s', async (_nome, corpo) => {
    const { ctx, gateway } = montar()
    // JSON.stringify direto: 'texto' tem de chegar como a string JSON "texto", não como JSON malformado
    await esperaErro(await tratar(postPedido(JSON.stringify(corpo)), ctx, PORTA), 400, 'pedido_invalido')
    expect(lerEntradaPedido(corpo)).toBeNull()
    expect(gateway.criarSessao).not.toHaveBeenCalled()
  })

  it('lerEntradaPedido devolve cópias só com os campos esperados', () => {
    const entrada = lerEntradaPedido({
      itens: [{ key: 'margherita-M', qty: 1, preco: 1 }],
      cliente: { ...CLIENTE_FICTICIO, extra: 'x' },
      total: 1,
    })
    expect(entrada).toEqual(PEDIDO_VALIDO)
  })

  it('limite de corpo: 10 KB passa, 10 KB + 1 byte dá 413 (fonte única: limiteDeCorpo)', async () => {
    expect(limiteDeCorpo('POST', '/api/pedidos')).toBe(10 * 1024)
    expect(limiteDeCorpo('POST', '/api/stripe/webhook')).toBe(256 * 1024)
    expect(limiteDeCorpo('GET', '/api/pedidos/confirmacao')).toBe(0)
    expect(limiteDeCorpo('DELETE', '/api/pedidos')).toBe(0)
    const json = JSON.stringify(PEDIDO_VALIDO)
    const noLimite = json + ' '.repeat(10 * 1024 - Buffer.byteLength(json))
    const { ctx, gateway } = montar()
    expect((await tratar(postPedido(noLimite), ctx, PORTA)).status).toBe(201)
    await esperaErro(await tratar(postPedido(`${noLimite} `), ctx, PORTA), 413, 'corpo_grande_demais')
    expect(gateway.criarSessao).toHaveBeenCalledTimes(1)
  })

  it('415 com text/plain e sem Content-Type; parâmetros e maiúsculas no tipo de mídia são aceitos', async () => {
    const { ctx } = montar()
    const json = JSON.stringify(PEDIDO_VALIDO)
    await esperaErro(await tratar(postPedido(json, { 'Content-Type': 'text/plain' }), ctx, PORTA), 415, 'tipo_nao_suportado')
    const semTipo = new Request(`${BASE}/api/pedidos`, { method: 'POST', body: Buffer.from(json) })
    expect(semTipo.headers.get('content-type')).toBeNull()
    await esperaErro(await tratar(semTipo, ctx, PORTA), 415, 'tipo_nao_suportado')
    expect((await tratar(postPedido(json, { 'Content-Type': 'application/json; charset=utf-8' }), ctx, PORTA)).status).toBe(201)
    expect((await tratar(postPedido(json, { 'Content-Type': 'Application/JSON' }), ctx, PORTA)).status).toBe(201)
  })

  it('origensPermitidas(porta): só os dois loopbacks da porta', () => {
    expect(origensPermitidas(3102)).toEqual(['http://localhost:3102', 'http://127.0.0.1:3102'])
  })

  it.each([
    ['http://exemplo.invalid'],
    ['http://localhost:3100'], // porta errada
    ['https://localhost:3102'], // esquema errado
  ])('outra origem: Origin %s -> 403 e o gateway não é chamado', async (origem) => {
    const { ctx, gateway } = montar()
    await esperaErro(await tratar(postPedido(PEDIDO_VALIDO, { Origin: origem }), ctx, PORTA), 403, 'origem_nao_permitida')
    expect(gateway.criarSessao).not.toHaveBeenCalled()
  })

  it.each<[string, Record<string, string>, string]>([
    ['Origin localhost', { Origin: 'http://localhost:3102' }, 'http://localhost:3102/'],
    ['Origin 127.0.0.1', { Origin: 'http://127.0.0.1:3102' }, 'http://127.0.0.1:3102/'],
    ['sem Origin', {}, 'http://localhost:3102/'],
  ])('origem das URLs de retorno: %s; o cabeçalho Host nunca é usado', async (_nome, cabecalhos, prefixo) => {
    const { ctx, gateway } = montar()
    const resposta = await tratar(postPedido(PEDIDO_VALIDO, { ...cabecalhos, Host: 'evil.invalid' }), ctx, PORTA)
    expect(resposta.status).toBe(201)
    const { urlSucesso, urlCancelado } = gateway.criarSessao.mock.calls[0][0]
    expect(urlSucesso).toBe(`${prefixo}?pagamento=sucesso&session_id={CHECKOUT_SESSION_ID}`)
    expect(urlCancelado).toBe(`${prefixo}?pagamento=cancelado&ref=${REF_1}`)
    expect(urlSucesso + urlCancelado).not.toContain('evil.invalid')
  })

  it('OPTIONS /api/pedidos -> 404 sem cabeçalho CORS', async () => {
    const { ctx } = montar()
    const resposta = await tratar(new Request(`${BASE}/api/pedidos`, { method: 'OPTIONS' }), ctx, PORTA)
    await esperaErro(resposta, 404, 'rota_nao_encontrada')
    expect([...resposta.headers.keys()].filter((nome) => nome.startsWith('access-control-'))).toEqual([])
  })

  it('502 quando o gateway rejeita; nada é guardado', async () => {
    const { ctx, gateway } = montar()
    gateway.criarSessao.mockRejectedValueOnce(new Error('rede'))
    await esperaErro(await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA), 502, 'pagamento_indisponivel')
    expect(ctx.estado.pedidos.size).toBe(0)
  })

  it.each([[undefined], [''], ['rk_live_ficticia'], ['sk_live_ficticia'], ['pk_test_ficticia'], ['chave-qualquer']])(
    'chave %j -> 503 pagamento_nao_configurado, fábrica não chamada, log de código fixo',
    async (chave) => {
      const { ctx, fabrica } = montar({ env: { STRIPE_SECRET_KEY: chave, STRIPE_WEBHOOK_SECRET: SEGREDO_WEBHOOK_FICTICIO } })
      await esperaErro(await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA), 503, 'pagamento_nao_configurado')
      expect(fabrica).not.toHaveBeenCalled()
      expect(logsDeErro()).toEqual([['[pagamento] chave_recusada']])
    },
  )

  it.each([['rk_test_ficticia'], ['sk_test_ficticia']])('chave %s -> 201; a fábrica recebe a chave e o segredo', async (chave) => {
    const { ctx, fabrica } = montar({ env: { STRIPE_SECRET_KEY: chave, STRIPE_WEBHOOK_SECRET: SEGREDO_WEBHOOK_FICTICIO } })
    expect((await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA)).status).toBe(201)
    expect(fabrica).toHaveBeenCalledTimes(1)
    expect(fabrica).toHaveBeenCalledWith({ chave, segredoWebhook: SEGREDO_WEBHOOK_FICTICIO })
  })

  it('modo e2e: env ignorado, fábrica real nunca chamada, a url é a do dublê', async () => {
    const duble = criarGatewayFalso()
    duble.criarSessao.mockResolvedValueOnce({ id: 'cs_test_e2e_1', url: 'https://checkout.stripe.com/c/pay/cs_test_e2e_1' })
    const { ctx, fabrica } = montar({
      modo: 'e2e',
      env: { STRIPE_SECRET_KEY: CHAVE_FICTICIA, STRIPE_WEBHOOK_SECRET: 'x' },
      gatewayDuble: duble,
    })
    const resposta = await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA)
    expect(await corpoDe(resposta)).toEqual({ url: 'https://checkout.stripe.com/c/pay/cs_test_e2e_1' })
    expect(fabrica).not.toHaveBeenCalled()
  })

  it('modo e2e sem dublê: 503 (nunca cai no gateway real)', async () => {
    const { ctx, fabrica } = montar({ modo: 'e2e' })
    await esperaErro(await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA), 503, 'pagamento_nao_configurado')
    expect(fabrica).not.toHaveBeenCalled()
  })
})

describe('catch-all: erro inesperado vira 500 de código fixo', () => {
  it('gateway LANÇA de forma síncrona um erro com o corpo recebido na message', async () => {
    const { ctx, gateway } = montar()
    gateway.criarSessao.mockImplementationOnce(() => {
      throw new Error(`falhou com ${JSON.stringify(PEDIDO_VALIDO)}`)
    })
    await esperaErro(await tratar(postPedido(PEDIDO_VALIDO), ctx, PORTA), 500, 'erro_interno')
    expect(logsDeErro()).toEqual([['[pagamento] erro_interno']])
  })

  it('consultarSessao devolve undefined', async () => {
    const m = await comPedidoCriado()
    m.gateway.consultarSessao.mockResolvedValueOnce(undefined as unknown as SituacaoSessao)
    await esperaErro(await tratar(get(`/api/pedidos/confirmacao?session_id=${SESSAO_1}`), m.ctx, PORTA), 500, 'erro_interno')
    expect(logsDeErro()).toEqual([['[pagamento] erro_interno']])
  })

  it('verificarEvento lança erro que NÃO é de assinatura', async () => {
    const m = await comPedidoCriado()
    m.gateway.verificarEvento.mockImplementationOnce(() => {
      throw new TypeError('inesperado')
    })
    await esperaErro(await tratar(postWebhook(eventoPago()), m.ctx, PORTA), 500, 'erro_interno')
    expect(estadoDoPedido(m)).toBe('aguardando_pagamento')
  })
})

describe('GET /api/pedidos/confirmacao', () => {
  it('id desconhecido ou fora do formato -> 404 e o gateway NÃO é consultado', async () => {
    const m = await comPedidoCriado()
    for (const id of ['cs_test_inexistente', 'pi_123', '<script>', `cs_${'a'.repeat(201)}`, '']) {
      const resposta = await tratar(get(`/api/pedidos/confirmacao?session_id=${encodeURIComponent(id)}`), m.ctx, PORTA)
      await esperaErro(resposta, 404, 'pedido_nao_encontrado')
    }
    await esperaErro(await tratar(get('/api/pedidos/confirmacao'), m.ctx, PORTA), 404, 'pedido_nao_encontrado')
    expect(m.gateway.consultarSessao).not.toHaveBeenCalled()
  })

  it('unpaid -> { estado: aguardando_pagamento } e nenhuma outra chave', async () => {
    const m = await comPedidoCriado()
    const resposta = await tratar(get(`/api/pedidos/confirmacao?session_id=${SESSAO_1}`), m.ctx, PORTA)
    expect(resposta.status).toBe(200)
    expect(await resposta.text()).toBe('{"estado":"aguardando_pagamento"}')
  })

  it('paid -> pago com o resumo (CPF mascarado); a 2ª consulta não chama o gateway', async () => {
    const m = await comPedidoCriado()
    m.gateway.situacoes.set(SESSAO_1, sessaoPaga())
    const resposta = await tratar(get(`/api/pedidos/confirmacao?session_id=${SESSAO_1}`), m.ctx, PORTA)
    expect(resposta.status).toBe(200)
    const texto = await resposta.text()
    expect(JSON.parse(texto)).toEqual({
      estado: 'pago',
      confirmacao: {
        numero: 1234,
        itens: [{ key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }],
        total: 57,
        cpfMascarado: '***.456.789-**',
      },
    })
    for (const dado of DADOS_PESSOAIS_FICTICIOS) expect(texto).not.toContain(dado)
    await tratar(get(`/api/pedidos/confirmacao?session_id=${SESSAO_1}`), m.ctx, PORTA)
    expect(m.gateway.consultarSessao).toHaveBeenCalledTimes(1)
  })

  it('gateway rejeita -> 502', async () => {
    const m = await comPedidoCriado()
    m.gateway.consultarSessao.mockRejectedValueOnce(new Error('rede'))
    await esperaErro(await tratar(get(`/api/pedidos/confirmacao?session_id=${SESSAO_1}`), m.ctx, PORTA), 502, 'pagamento_indisponivel')
  })

  it('valor divergente informado pelo Stripe -> continua aguardando; log só do código fixo', async () => {
    const m = await comPedidoCriado()
    m.gateway.situacoes.set(SESSAO_1, sessaoPaga({ totalCentavos: 100 }))
    const resposta = await tratar(get(`/api/pedidos/confirmacao?session_id=${SESSAO_1}`), m.ctx, PORTA)
    expect(await corpoDe(resposta)).toEqual({ estado: 'aguardando_pagamento' })
    expect(logsDeErro()).toEqual([['[pagamento] valor_divergente']])
  })
})

describe('GET /api/pedidos/carrinho', () => {
  it('200 com os itens enquanto aguarda; não devolve dado do cliente', async () => {
    const m = await comPedidoCriado()
    const resposta = await tratar(get(`/api/pedidos/carrinho?ref=${REF_1}`), m.ctx, PORTA)
    expect(resposta.status).toBe(200)
    expect(await corpoDe(resposta)).toEqual({
      itens: [{ key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }],
    })
  })

  it('ref desconhecido, malformado, ausente ou de pedido pago -> 404', async () => {
    const m = await comPedidoCriado()
    for (const consulta of ['?ref=00000000-0000-4000-8000-999999999999', '?ref=1234', '?ref=', '']) {
      await esperaErro(await tratar(get(`/api/pedidos/carrinho${consulta}`), m.ctx, PORTA), 404, 'pedido_nao_encontrado')
    }
    await tratar(postWebhook(eventoPago()), m.ctx, PORTA)
    await esperaErro(await tratar(get(`/api/pedidos/carrinho?ref=${REF_1}`), m.ctx, PORTA), 404, 'pedido_nao_encontrado')
  })
})

describe('POST /api/stripe/webhook', () => {
  it('assinatura inválida ou ausente -> 400, nenhum estado muda, log de código fixo', async () => {
    const m = await comPedidoCriado()
    await esperaErro(await tratar(postWebhook(eventoPago(), 'assinatura-errada'), m.ctx, PORTA), 400, 'assinatura_invalida')
    await esperaErro(await tratar(postWebhook(eventoPago(), null), m.ctx, PORTA), 400, 'assinatura_invalida')
    expect(estadoDoPedido(m)).toBe('aguardando_pagamento')
    expect(logsDeErro()).toEqual([['[pagamento] assinatura_invalida'], ['[pagamento] assinatura_invalida']])
  })

  it('o gateway recebe os bytes crus do corpo e o cabeçalho stripe-signature', async () => {
    const m = await comPedidoCriado()
    const cru = '{"tipo" :  "outro.evento", "sessao": null, "obs": "ção"}'
    await tratar(postWebhook(cru), m.ctx, PORTA)
    const [corpo, assinatura] = m.gateway.verificarEvento.mock.calls[0]
    expect(Buffer.isBuffer(corpo)).toBe(true)
    expect(corpo.equals(Buffer.from(cru, 'utf8'))).toBe(true)
    expect(assinatura).toBe('assinatura-valida')
  })

  it.each([['checkout.session.completed'], ['checkout.session.async_payment_succeeded']])('%s paid -> 200 e pago', async (tipo) => {
    const m = await comPedidoCriado()
    const resposta = await tratar(postWebhook(eventoPago(tipo)), m.ctx, PORTA)
    expect(resposta.status).toBe(200)
    expect(await resposta.text()).toBe('{"recebido":true}')
    expect(estadoDoPedido(m)).toBe('pago')
  })

  it('completed com unpaid -> 200 e continua aguardando', async () => {
    const m = await comPedidoCriado()
    const resposta = await tratar(postWebhook(eventoPago('checkout.session.completed', { statusPagamento: 'unpaid' })), m.ctx, PORTA)
    expect(resposta.status).toBe(200)
    expect(estadoDoPedido(m)).toBe('aguardando_pagamento')
  })

  it('sessão desconhecida e evento de outro tipo -> 200 sem efeito', async () => {
    const m = await comPedidoCriado()
    const deOutraSessao = eventoPago('checkout.session.completed', { id: 'cs_test_de_outra_conta' })
    expect((await tratar(postWebhook(deOutraSessao), m.ctx, PORTA)).status).toBe(200)
    expect((await tratar(postWebhook(eventoPago('payment_intent.succeeded')), m.ctx, PORTA)).status).toBe(200)
    expect((await tratar(postWebhook({ tipo: 'charge.updated', sessao: null }), m.ctx, PORTA)).status).toBe(200)
    expect(estadoDoPedido(m)).toBe('aguardando_pagamento')
  })

  it('mesmo evento duas vezes -> 200 nas duas e continua pago', async () => {
    const m = await comPedidoCriado()
    expect((await tratar(postWebhook(eventoPago()), m.ctx, PORTA)).status).toBe(200)
    expect((await tratar(postWebhook(eventoPago()), m.ctx, PORTA)).status).toBe(200)
    expect(estadoDoPedido(m)).toBe('pago')
  })

  it('sem STRIPE_WEBHOOK_SECRET -> 503 e o evento não é verificado nem aplicado', async () => {
    const m = await comPedidoCriado({ env: { STRIPE_SECRET_KEY: CHAVE_FICTICIA } })
    await esperaErro(await tratar(postWebhook(eventoPago()), m.ctx, PORTA), 503, 'pagamento_nao_configurado')
    expect(m.gateway.verificarEvento).not.toHaveBeenCalled()
    expect(estadoDoPedido(m)).toBe('aguardando_pagamento')
  })

  it('limite de corpo: 256 KB passa, 256 KB + 1 byte dá 413', async () => {
    const m = await comPedidoCriado()
    const json = JSON.stringify({ tipo: 'outro.evento', sessao: null })
    const noLimite = json + ' '.repeat(256 * 1024 - Buffer.byteLength(json))
    expect((await tratar(postWebhook(noLimite), m.ctx, PORTA)).status).toBe(200)
    await esperaErro(await tratar(postWebhook(`${noLimite} `), m.ctx, PORTA), 413, 'corpo_grande_demais')
    expect(m.gateway.verificarEvento).toHaveBeenCalledTimes(1)
  })
})

describe('rotas e descarte', () => {
  it.each([
    ['GET', '/api/nada'],
    ['DELETE', '/api/pedidos'],
    ['GET', '/api/pedidos'],
    ['POST', '/api/pedidos/confirmacao'],
    ['GET', '/api'],
  ])('%s %s -> 404 rota_nao_encontrada', async (metodo, caminho) => {
    const { ctx } = montar()
    await esperaErro(await tratar(new Request(`${BASE}${caminho}`, { method: metodo }), ctx, PORTA), 404, 'rota_nao_encontrada')
  })

  it('registro com mais de 24 h some na requisição seguinte', async () => {
    const m = await comPedidoCriado()
    m.relogio.avancar(24 * 60 * 60 * 1000 - 60_000)
    expect((await tratar(get(`/api/pedidos/carrinho?ref=${REF_1}`), m.ctx, PORTA)).status).toBe(200)
    m.relogio.avancar(60_000 + 1)
    await esperaErro(await tratar(get(`/api/pedidos/carrinho?ref=${REF_1}`), m.ctx, PORTA), 404, 'pedido_nao_encontrado')
    expect(m.ctx.estado.pedidos.size).toBe(0)
  })
})
```

- [ ] **Passo 5.2: Confirmar o vermelho.** Rode `npx vitest run tests/server/app.test.ts`.
  Esperado: FALHA. O arquivo não carrega: `Cannot find module '../../server/app'`. **O planejador não observou
  este vermelho: veja-o e cole a linha no relatório.**
- [ ] **Passo 5.3: Implementação mínima** em `server/app.ts`:

```ts
import type { DadosCliente } from '../src/domain/cliente'
import type { ItemSolicitado } from '../src/domain/cobranca'
import { EVENTOS_DE_PAGAMENTO, ehErroAssinatura, type EventoPagamento, type GatewayPagamento } from './gateway'
import {
  buscarPorSessao,
  confirmarPagamento,
  consultarConfirmacao,
  criarEstado,
  criarPedido,
  descartarVencidos,
  recuperarCarrinho,
  type Estado,
} from './pedidos'

export interface ConfigGatewayStripe {
  chave: string
  segredoWebhook: string
}

export interface OpcoesContexto {
  /** Modo do Vite (`development`, `test`, `e2e`, ...). */
  modo: string
  /** Variáveis `STRIPE_*` lidas pelo `vite.config.ts`. Ignoradas por inteiro em modo `e2e`. */
  env: Record<string, string | undefined>
  /** Fábrica do gateway real (`server/gatewayStripe.ts`), injetada por quem monta o contexto. */
  criarGatewayStripe: (config: ConfigGatewayStripe) => GatewayPagamento
  /** Só em modo `e2e`: o dublê de `tests/e2e/apoio/gatewayDuble.ts`. */
  gatewayDuble?: GatewayPagamento
  agora?: () => number
  gerarRef?: () => string
}

/** Criado uma vez por processo. NÃO guarda origem nem porta. */
export interface Contexto {
  estado: Estado
  /** `null` = pagamento não configurado (chave ausente ou fora do formato aceito). */
  gateway: GatewayPagamento | null
  webhookConfigurado: boolean
  agora: () => number
  gerarRef: () => string
}

const CHAVE_ACEITA = /^(sk|rk)_test_/
const FORMATO_SESSAO = /^cs_[A-Za-z0-9_]{1,200}$/
const FORMATO_REF = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ROTA_PEDIDOS = '/api/pedidos'
const ROTA_CONFIRMACAO = '/api/pedidos/confirmacao'
const ROTA_CARRINHO = '/api/pedidos/carrinho'
const ROTA_WEBHOOK = '/api/stripe/webhook'

export function criarContexto(opcoes: OpcoesContexto): Contexto {
  const base = {
    estado: criarEstado(),
    agora: opcoes.agora ?? (() => Date.now()),
    gerarRef: opcoes.gerarRef ?? (() => crypto.randomUUID()),
  }
  if (opcoes.modo === 'e2e') {
    // `env` é ignorado por inteiro e a fábrica real nunca é chamada: o modo e2e não fala com o Stripe.
    const gateway = opcoes.gatewayDuble ?? null
    return { ...base, gateway, webhookConfigurado: gateway !== null }
  }
  const chave = opcoes.env.STRIPE_SECRET_KEY ?? ''
  const segredoWebhook = opcoes.env.STRIPE_WEBHOOK_SECRET ?? ''
  const gateway = CHAVE_ACEITA.test(chave) ? opcoes.criarGatewayStripe({ chave, segredoWebhook }) : null
  return { ...base, gateway, webhookConfigurado: segredoWebhook !== '' }
}

export function origensPermitidas(porta: number): string[] {
  return [`http://localhost:${porta}`, `http://127.0.0.1:${porta}`]
}

/** Fonte única dos limites de corpo, em bytes. 0 = a rota não lê corpo. */
export function limiteDeCorpo(metodo: string, caminho: string): number {
  if (metodo === 'POST' && caminho === ROTA_PEDIDOS) return 10 * 1024
  if (metodo === 'POST' && caminho === ROTA_WEBHOOK) return 256 * 1024
  return 0
}

function responderJson(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

/** Corpo de erro de código fixo: nunca ecoa a entrada nem `error.message`. */
export function respostaDeErro(status: number, codigo: string): Response {
  return responderJson(status, { erro: codigo })
}

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}

/** Confere só TIPOS (forma). A validade de negócio fica no domínio. Devolve cópias só com os campos esperados. */
export function lerEntradaPedido(json: unknown): { itens: ItemSolicitado[]; cliente: DadosCliente } | null {
  if (!ehObjeto(json) || !Array.isArray(json.itens) || !ehObjeto(json.cliente)) return null
  const itens: ItemSolicitado[] = []
  for (const item of json.itens as unknown[]) {
    if (!ehObjeto(item) || typeof item.key !== 'string' || typeof item.qty !== 'number') return null
    itens.push({ key: item.key, qty: item.qty })
  }
  const { nome, telefone, querCPF, cpf } = json.cliente
  if (typeof nome !== 'string' || typeof telefone !== 'string' || typeof querCPF !== 'boolean' || typeof cpf !== 'string') {
    return null
  }
  return { itens, cliente: { nome, telefone, querCPF, cpf } }
}

function tipoDeMidia(request: Request): string {
  return (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
}

/** Bytes crus do corpo, ou `null` se passar do limite da rota. */
async function lerCorpo(request: Request, caminho: string): Promise<Uint8Array | null> {
  const bytes = new Uint8Array(await request.arrayBuffer())
  return bytes.byteLength > limiteDeCorpo(request.method, caminho) ? null : bytes
}

async function postPedidos(request: Request, ctx: Contexto, porta: number): Promise<Response> {
  const permitidas = origensPermitidas(porta)
  const origem = request.headers.get('origin')
  if (origem !== null && !permitidas.includes(origem)) return respostaDeErro(403, 'origem_nao_permitida')
  if (tipoDeMidia(request) !== 'application/json') return respostaDeErro(415, 'tipo_nao_suportado')
  const corpo = await lerCorpo(request, ROTA_PEDIDOS)
  if (corpo === null) return respostaDeErro(413, 'corpo_grande_demais')
  if (ctx.gateway === null) {
    console.error('[pagamento] chave_recusada')
    return respostaDeErro(503, 'pagamento_nao_configurado')
  }
  let json: unknown
  try {
    json = JSON.parse(new TextDecoder().decode(corpo))
  } catch {
    return respostaDeErro(400, 'pedido_invalido')
  }
  const entrada = lerEntradaPedido(json)
  if (entrada === null) return respostaDeErro(400, 'pedido_invalido')
  const resultado = await criarPedido(
    ctx.estado,
    { gateway: ctx.gateway, agora: ctx.agora, gerarRef: ctx.gerarRef },
    { ...entrada, origem: origem ?? permitidas[0] }, // o cabeçalho Host nunca é usado
  )
  if (resultado.tipo === 'invalido') return respostaDeErro(400, 'pedido_invalido')
  if (resultado.tipo === 'indisponivel') return respostaDeErro(502, 'pagamento_indisponivel')
  return responderJson(201, { url: resultado.url })
}

async function getConfirmacao(url: URL, ctx: Contexto): Promise<Response> {
  const idSessao = url.searchParams.get('session_id') ?? ''
  if (ctx.gateway === null || !FORMATO_SESSAO.test(idSessao)) return respostaDeErro(404, 'pedido_nao_encontrado')
  const resultado = await consultarConfirmacao(ctx.estado, ctx.gateway, idSessao)
  if (resultado.tipo === 'nao_encontrado') return respostaDeErro(404, 'pedido_nao_encontrado')
  if (resultado.tipo === 'indisponivel') return respostaDeErro(502, 'pagamento_indisponivel')
  if (resultado.tipo === 'pago') return responderJson(200, { estado: 'pago', confirmacao: resultado.confirmacao })
  return responderJson(200, { estado: 'aguardando_pagamento' })
}

function getCarrinho(url: URL, ctx: Contexto): Response {
  const ref = url.searchParams.get('ref') ?? ''
  const itens = FORMATO_REF.test(ref) ? recuperarCarrinho(ctx.estado, ref) : null
  return itens === null ? respostaDeErro(404, 'pedido_nao_encontrado') : responderJson(200, { itens })
}

async function postWebhook(request: Request, ctx: Contexto): Promise<Response> {
  const corpo = await lerCorpo(request, ROTA_WEBHOOK) // bytes crus: nenhum JSON.parse antes da verificação
  if (corpo === null) return respostaDeErro(413, 'corpo_grande_demais')
  if (ctx.gateway === null || !ctx.webhookConfigurado) return respostaDeErro(503, 'pagamento_nao_configurado')
  let evento: EventoPagamento
  try {
    evento = ctx.gateway.verificarEvento(Buffer.from(corpo), request.headers.get('stripe-signature'))
  } catch (erro) {
    if (!ehErroAssinatura(erro)) throw erro
    console.error('[pagamento] assinatura_invalida')
    return respostaDeErro(400, 'assinatura_invalida')
  }
  if (EVENTOS_DE_PAGAMENTO.includes(evento.tipo) && evento.sessao !== null) {
    const registro = buscarPorSessao(ctx.estado, evento.sessao.id)
    if (registro !== undefined) confirmarPagamento(registro, evento.sessao)
  }
  return responderJson(200, { recebido: true })
}

async function rotear(request: Request, ctx: Contexto, porta: number): Promise<Response> {
  const url = new URL(request.url)
  const rota = `${request.method} ${url.pathname}`
  descartarVencidos(ctx.estado, ctx.agora())
  if (rota === `POST ${ROTA_PEDIDOS}`) return postPedidos(request, ctx, porta)
  if (rota === `GET ${ROTA_CONFIRMACAO}`) return getConfirmacao(url, ctx)
  if (rota === `GET ${ROTA_CARRINHO}`) return getCarrinho(url, ctx)
  if (rota === `POST ${ROTA_WEBHOOK}`) return postWebhook(request, ctx)
  return respostaDeErro(404, 'rota_nao_encontrada')
}

/** Entrada única das rotas `/api/**`. Nunca lança: erro inesperado vira 500 de código fixo. */
export async function tratar(request: Request, ctx: Contexto, porta: number): Promise<Response> {
  try {
    return await rotear(request, ctx, porta)
  } catch {
    console.error('[pagamento] erro_interno') // sem message, stack nem o objeto de erro
    return respostaDeErro(500, 'erro_interno')
  }
}
```

  Rode `npx vitest run tests/server/app.test.ts` (esperado: PASS, 72 testes) e `npx tsc -b` (exit 0).
- [ ] **Passo 5.4: Dentes das guardas (mutação; registrar no relatório e reverter cada uma).**
  1. **Guarda de log:** em `postPedidos`, logo antes de `let json: unknown`, acrescente
     `console.error(new TextDecoder().decode(corpo))`. Esperado: dezenas de testes vermelhos no `afterEach`
     (na réplica: 46 de 72). Reverta.
  2. **Outra origem:** apague a linha que devolve o 403 `origem_nao_permitida`. Esperado: vermelho nos 3 casos
     "outra origem: Origin ... -> 403". Reverta.
  3. **Guarda de log cega a `Error`?** Em `postPedidos`, troque a linha
     `if (entrada === null) return respostaDeErro(400, 'pedido_invalido')` por um bloco que, antes do `return`,
     faz `console.error(new Error(new TextDecoder().decode(corpo)))`. Esperado: vermelho no `afterEach` dos casos
     de "forma da entrada" cujo corpo traz os dados fictícios do cliente (na réplica: 11 de 72). Se ficar tudo
     verde, a guarda está cega a `Error`: PARE e corrija o teste. Reverta.
  Rode de novo: 72 verdes.
- [ ] **Passo 5.5: Checkpoint.** `npm test` (esperado: **393 testes em 31 arquivos**). Registre `server/app.ts` e
  `tests/server/app.test.ts`.

---

### Task 6: Servidor — ponte entre o HTTP do Node e as rotas (T5, parte 2)

**Files:**
- Create: `server/entradaNode.ts`
- Test: `tests/server/entradaNode.test.ts` (novo)

**Interfaces:**
- Consumes: Task 5 (`tratar`, `limiteDeCorpo`, `respostaDeErro`, `criarContexto`, `Contexto`); Task 4
  (`criarVerificadorDeEvento`, `assinarWebhook`).
- Produces (usado na Task 7):
  ```ts
  export function atender(req: IncomingMessage, res: ServerResponse, ctx: Contexto, porta: number, tratarFn?: typeof tratar): Promise<void>
  ```

- [ ] **Passo 6.1: Escrever o teste (vermelho)** em `tests/server/entradaNode.test.ts` (`req` é um `Readable` com
  `method`, `url` e `headers`; `res` é um objeto falso; nenhum socket):

```ts
// @vitest-environment node
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { criarContexto, limiteDeCorpo, tratar, type Contexto } from '../../server/app'
import { atender } from '../../server/entradaNode'
import { criarVerificadorDeEvento } from '../../server/gatewayStripe'
import { SEGREDO_WEBHOOK_FICTICIO, assinarWebhook } from '../apoio/assinarWebhook'
import { CLIENTE_FICTICIO, criarGatewayFalso, criarRelogio } from '../apoio/gatewayFalso'

const PORTA = 3102

function reqFalso(opcoes: { method: string; url: string; headers?: Record<string, string>; partes?: Buffer[] }): IncomingMessage {
  const req = Readable.from(opcoes.partes ?? [], { objectMode: false })
  return Object.assign(req, { method: opcoes.method, url: opcoes.url, headers: opcoes.headers ?? {} }) as unknown as IncomingMessage
}

function resFalso() {
  const capturado = { status: 0, cabecalhos: {} as Record<string, string>, corpo: '', encerramentos: 0 }
  const res = {
    statusCode: 0,
    setHeader(nome: string, valor: string) {
      capturado.cabecalhos[nome.toLowerCase()] = valor
    },
    end(corpo: Buffer) {
      capturado.status = this.statusCode
      capturado.corpo = corpo.toString('utf8')
      capturado.encerramentos += 1
    },
  }
  return { res: res as unknown as ServerResponse, capturado }
}

function contexto(): { ctx: Contexto; gateway: ReturnType<typeof criarGatewayFalso> } {
  const gateway = criarGatewayFalso()
  const relogio = criarRelogio()
  const ctx = criarContexto({
    modo: 'development',
    env: { STRIPE_SECRET_KEY: 'rk_test_ficticia', STRIPE_WEBHOOK_SECRET: SEGREDO_WEBHOOK_FICTICIO },
    criarGatewayStripe: () => gateway,
    agora: relogio.agora,
    gerarRef: relogio.gerarRef,
  })
  return { ctx, gateway }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('atender', () => {
  it('repassa método, caminho, query, os 3 cabeçalhos e os BYTES CRUS do corpo; escreve a Response em res', async () => {
    const cru = Buffer.from('{"a" :  "ção"}', 'utf8')
    let recebido: { request: Request; corpo: Buffer; porta: number } | null = null
    const tratarFalso: typeof tratar = async (request, _ctx, porta) => {
      recebido = { request, corpo: Buffer.from(await request.clone().arrayBuffer()), porta }
      return new Response('{"ok":true}', { status: 201, headers: { 'content-type': 'application/json; charset=utf-8' } })
    }
    const { res, capturado } = resFalso()
    const req = reqFalso({
      method: 'POST',
      url: '/api/stripe/webhook?x=1',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3102',
        'stripe-signature': 't=1,v1=abc',
        host: 'evil.invalid',
        cookie: 'sessao=qualquer',
      },
      partes: [cru.subarray(0, 5), cru.subarray(5)], // chega em pedaços
    })
    await atender(req, res, contexto().ctx, PORTA, tratarFalso)
    const r = recebido as unknown as { request: Request; corpo: Buffer; porta: number }
    expect(r.request.method).toBe('POST')
    expect(r.request.url).toBe('http://localhost:3102/api/stripe/webhook?x=1')
    expect(r.request.headers.get('content-type')).toBe('application/json')
    expect(r.request.headers.get('origin')).toBe('http://localhost:3102')
    expect(r.request.headers.get('stripe-signature')).toBe('t=1,v1=abc')
    expect(r.request.headers.get('host')).toBeNull()
    expect(r.request.headers.get('cookie')).toBeNull()
    expect(r.corpo.equals(cru)).toBe(true)
    expect(r.porta).toBe(PORTA)
    expect(capturado).toEqual({
      status: 201,
      cabecalhos: { 'content-type': 'application/json; charset=utf-8' },
      corpo: '{"ok":true}',
      encerramentos: 1,
    })
  })

  it('a porta recebida é a que chega a tratar e à base da URL', async () => {
    const tratarFalso = vi.fn<typeof tratar>(async () => new Response('{}', { status: 200 }))
    await atender(reqFalso({ method: 'GET', url: '/api/nada' }), resFalso().res, contexto().ctx, 3155, tratarFalso)
    expect(tratarFalso.mock.calls[0][2]).toBe(3155)
    expect(tratarFalso.mock.calls[0][0].url).toBe('http://localhost:3155/api/nada')
  })

  it('webhook assinado sobre os bytes crus passa na verificação REAL; o corpo reserializado não passa', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { ctx, gateway } = contexto()
    gateway.verificarEvento.mockImplementation(criarVerificadorDeEvento(SEGREDO_WEBHOOK_FICTICIO))
    // cria o pedido pela mesma ponte (POST /api/pedidos)
    const pedido = Buffer.from(JSON.stringify({ itens: [{ key: 'margherita-M', qty: 1 }], cliente: CLIENTE_FICTICIO }))
    const criacao = resFalso()
    await atender(
      reqFalso({ method: 'POST', url: '/api/pedidos', headers: { 'content-type': 'application/json' }, partes: [pedido] }),
      criacao.res,
      ctx,
      PORTA,
    )
    expect(criacao.capturado.status).toBe(201)
    const registro = [...ctx.estado.pedidos.values()][0]

    const evento = `{"id": "evt_test_1",  "type": "checkout.session.completed", "obs": "confirmação", "data": {"object": {"id": "${registro.idSessao}", "payment_status": "paid", "amount_total": 5700, "currency": "brl"}}}`
    const cru = Buffer.from(evento, 'utf8')
    const assinatura = assinarWebhook(cru, SEGREDO_WEBHOOK_FICTICIO)
    const enviar = async (corpo: Buffer) => {
      const { res, capturado } = resFalso()
      await atender(
        reqFalso({ method: 'POST', url: '/api/stripe/webhook', headers: { 'stripe-signature': assinatura }, partes: [corpo] }),
        res,
        ctx,
        PORTA,
      )
      return capturado
    }

    const reserializado = Buffer.from(JSON.stringify(JSON.parse(evento)), 'utf8')
    expect(reserializado.equals(cru)).toBe(false)
    expect(await enviar(reserializado)).toMatchObject({ status: 400, corpo: '{"erro":"assinatura_invalida"}' })
    expect(registro.estado).toBe('aguardando_pagamento')

    expect(await enviar(cru)).toMatchObject({ status: 200, corpo: '{"recebido":true}' })
    expect(registro.estado).toBe('pago')
  })

  it('corpo acima do limite da rota -> 413 sem chamar tratar e sem acumular o resto', async () => {
    const tratarFalso = vi.fn<typeof tratar>()
    const limite = limiteDeCorpo('POST', '/api/pedidos')
    const { res, capturado } = resFalso()
    const req = reqFalso({
      method: 'POST',
      url: '/api/pedidos',
      headers: { 'content-type': 'application/json' },
      partes: [Buffer.alloc(limite, 0x20), Buffer.alloc(1, 0x20), Buffer.alloc(1024, 0x20)],
    })
    await atender(req, res, contexto().ctx, PORTA, tratarFalso)
    expect(capturado).toMatchObject({ status: 413, corpo: '{"erro":"corpo_grande_demais"}', encerramentos: 1 })
    expect(capturado.cabecalhos['content-type']).toBe('application/json; charset=utf-8')
    expect(tratarFalso).not.toHaveBeenCalled()
  })

  it('corpo exatamente no limite chega inteiro a tratar', async () => {
    const tratarFalso = vi.fn<typeof tratar>(async () => new Response('{}', { status: 200 }))
    const limite = limiteDeCorpo('POST', '/api/stripe/webhook')
    await atender(
      reqFalso({ method: 'POST', url: '/api/stripe/webhook', partes: [Buffer.alloc(limite, 0x20)] }),
      resFalso().res,
      contexto().ctx,
      PORTA,
      tratarFalso,
    )
    expect((await tratarFalso.mock.calls[0][0].arrayBuffer()).byteLength).toBe(limite)
  })

  it('rota sem corpo (limite 0): o corpo enviado não é lido nem repassado', async () => {
    const tratarFalso = vi.fn<typeof tratar>(async () => new Response('{}', { status: 404 }))
    await atender(
      reqFalso({ method: 'DELETE', url: '/api/pedidos', partes: [Buffer.from('lixo')] }),
      resFalso().res,
      contexto().ctx,
      PORTA,
      tratarFalso,
    )
    expect(tratarFalso.mock.calls[0][0].body).toBeNull()
  })

  it('tratar que lança -> 500 erro_interno e UM log de código fixo', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { res, capturado } = resFalso()
    const tratarQueLanca: typeof tratar = async () => {
      throw new Error('detalhe com Ana Exemplo que não pode vazar')
    }
    await atender(reqFalso({ method: 'GET', url: '/api/nada' }), res, contexto().ctx, PORTA, tratarQueLanca)
    expect(capturado).toMatchObject({ status: 500, corpo: '{"erro":"erro_interno"}', encerramentos: 1 })
    expect(log.mock.calls).toEqual([['[pagamento] erro_interno']])
  })

  it('req que emite error -> 500, sem exceção não tratada', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { res, capturado } = resFalso()
    const fluxo = new Readable({
      read() {
        this.destroy(new Error('conexão caiu'))
      },
    })
    const req = Object.assign(fluxo, { method: 'POST', url: '/api/pedidos', headers: {} }) as unknown as IncomingMessage
    await expect(atender(req, res, contexto().ctx, PORTA)).resolves.toBeUndefined()
    expect(capturado).toMatchObject({ status: 500, corpo: '{"erro":"erro_interno"}' })
    expect(log.mock.calls).toEqual([['[pagamento] erro_interno']])
  })
})
```

- [ ] **Passo 6.2: Confirmar o vermelho.** Rode `npx vitest run tests/server/entradaNode.test.ts`.
  Esperado: FALHA. O arquivo não carrega: `Cannot find module '../../server/entradaNode'`. **O planejador não
  observou este vermelho: veja-o e cole a linha no relatório.**
- [ ] **Passo 6.3: Implementação mínima** em `server/entradaNode.ts`:

```ts
import type { IncomingMessage, ServerResponse } from 'node:http'
import { limiteDeCorpo, respostaDeErro, tratar, type Contexto } from './app'

/** Só estes cabeçalhos chegam às rotas. `Host`, cookies e o resto ficam de fora. */
const CABECALHOS_REPASSADOS = ['content-type', 'origin', 'stripe-signature']

/** Lê o corpo como BYTES CRUS (o webhook é verificado sobre eles). `null` = passou do limite. */
function lerCorpo(req: IncomingMessage, limite: number): Promise<Uint8Array | null> {
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = []
    let lidos = 0
    let estourou = false
    req.on('data', (parte: Buffer) => {
      if (estourou) return // o resto é descartado, sem acumular
      lidos += parte.length
      if (lidos > limite) {
        estourou = true
        partes.length = 0
        resolve(null)
        return
      }
      partes.push(parte)
    })
    req.on('end', () => {
      if (!estourou) resolve(new Uint8Array(Buffer.concat(partes)))
    })
    req.on('error', reject)
  })
}

async function escrever(res: ServerResponse, resposta: Response): Promise<void> {
  res.statusCode = resposta.status
  resposta.headers.forEach((valor, nome) => res.setHeader(nome, valor))
  res.end(Buffer.from(await resposta.arrayBuffer()))
}

/**
 * Ponte entre o servidor HTTP do Node e `tratar`. A `porta` é a porta RESOLVIDA em que o servidor escuta.
 * `tratarFn` existe para os testes; em produção é sempre `tratar`.
 */
export async function atender(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: Contexto,
  porta: number,
  tratarFn: typeof tratar = tratar,
): Promise<void> {
  let resposta: Response
  try {
    const metodo = req.method ?? 'GET'
    // A base é fixa: o cabeçalho Host da requisição nunca entra na URL.
    const url = new URL(req.url ?? '/', `http://localhost:${porta}`)
    const limite = limiteDeCorpo(metodo, url.pathname)
    const corpo = limite > 0 ? await lerCorpo(req, limite) : undefined
    if (corpo === null) {
      resposta = respostaDeErro(413, 'corpo_grande_demais')
    } else {
      const headers = new Headers()
      for (const nome of CABECALHOS_REPASSADOS) {
        const valor = req.headers[nome]
        if (typeof valor === 'string') headers.set(nome, valor)
      }
      resposta = await tratarFn(new Request(url, { method: metodo, headers, body: corpo }), ctx, porta)
    }
  } catch {
    console.error('[pagamento] erro_interno') // sem message, stack nem o objeto de erro
    resposta = respostaDeErro(500, 'erro_interno')
  }
  await escrever(res, resposta)
}
```

- [ ] **Passo 6.4: Verde.** Rode `npx vitest run tests/server` (esperado: PASS, 125 testes em 5 arquivos) e
  `npx tsc -b` (exit 0).
- [ ] **Passo 6.5: Checkpoint.** `npm test` (esperado: **401 testes em 32 arquivos**). Registre
  `server/entradaNode.ts` e `tests/server/entradaNode.test.ts`.

---

### Task 7: Plugin do Vite, modo `e2e`, porta 3102 e CORS desligado (T5, parte 3 + configuração da T8; PL-1 → desligar)

**Files:**
- Create: `server/pluginPagamento.ts`, `tests/e2e/apoio/gatewayDuble.ts`
- Modify: `playwright.config.ts`, `vite.config.ts`, `tsconfig.node.json`, `tests/e2e/checkout.spec.ts` (2 testes novos)
- Test: `tests/server/pluginPagamento.test.ts` (novo; ver PL-16), `tests/e2e/checkout.spec.ts`

**Interfaces:**
- Consumes: Tasks 4, 5 e 6, sempre por `ssrLoadModule` (string). O plugin tem UM import estático:
  `import type { Plugin } from 'vite'`.
- Produces: `export function pluginPagamento(opcoes: { modo: string; env: Record<string, string> }): Plugin` e
  `export function criarGatewayDuble(): GatewayPagamento`.

O plugin tem três provas: (1) o teste unitário com um servidor falso, que cobre o que só ele faz — o filtro de
`/api`, a criação única do contexto e **o que acontece com o contexto quando algo falha** (achado 5 do revisor do
plano); (2) o E2E "rota desconhecida sob `/api`", no servidor real; (3) o caso E2E 10, que prova o
`server.cors: false` no servidor real.

- [ ] **Passo 7.1: `playwright.config.ts` na porta e no modo do E2E** (spec, T8). O arquivo inteiro fica:

```ts
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './tests/e2e-results',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3102',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run dev:e2e',
    url: 'http://localhost:3102',
    reuseExistingServer: !process.env.CI,
  },
})
```

- [ ] **Passo 7.2: Escrever os testes (vermelho).**
  1. Teste unitário do plugin em `tests/server/pluginPagamento.test.ts`:

```ts
// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

// O plugin pertence ao projeto TS `tsconfig.node.json` (nodenext). Para este arquivo (projeto `tsconfig.server.json`)
// não o puxar para um segundo projeto, ele entra por import dinâmico com o caminho numa variável: o Vitest
// carrega o módulo, o `tsc` não o segue. A forma usada aqui é declarada à mão, só com o que o teste toca.
type Proximo = () => void
type Middleware = (req: { url?: string }, res: RespostaFalsa, next: Proximo) => void
interface ServidorFalso {
  ssrLoadModule: (caminho: string) => Promise<Record<string, unknown>>
  middlewares: { use: (middleware: Middleware) => void }
  httpServer: { address: () => { port: number } | string | null } | null
}
interface PluginSobTeste {
  name: string
  configureServer: (server: ServidorFalso) => void
}
type FabricaDoPlugin = (opcoes: { modo: string; env: Record<string, string> }) => PluginSobTeste

const CAMINHO_DO_PLUGIN = '../../server/pluginPagamento.ts'
async function carregarPlugin(): Promise<FabricaDoPlugin> {
  const modulo = (await import(/* @vite-ignore */ CAMINHO_DO_PLUGIN)) as { pluginPagamento: FabricaDoPlugin }
  return modulo.pluginPagamento
}

interface RespostaFalsa {
  statusCode: number
  headersSent: boolean
  cabecalhos: Record<string, string>
  corpo: string | null
  setHeader: (nome: string, valor: string) => void
  end: (corpo?: string) => void
}

function resFalsa(): RespostaFalsa {
  return {
    statusCode: 0,
    headersSent: false,
    cabecalhos: {},
    corpo: null,
    setHeader(nome, valor) {
      this.cabecalhos[nome] = valor
    },
    end(corpo) {
      this.corpo = corpo ?? ''
    },
  }
}

/** Monta o plugin sobre um servidor falso: nenhum Vite, nenhuma porta, nenhum módulo real do servidor. */
async function montar(modo = 'development') {
  const contexto = { estado: 'o-contexto-do-teste' }
  const criarContexto = vi.fn((_opcoes: Record<string, unknown>) => contexto)
  const criarGatewayStripe = vi.fn()
  const gatewayDuble = { duble: true }
  const criarGatewayDuble = vi.fn(() => gatewayDuble)
  const atender = vi.fn(async (_req: { url?: string }, res: RespostaFalsa, _contexto: unknown, _porta: number) => {
    res.statusCode = 200
    res.end('{"ok":true}')
  })
  const modulos: Record<string, Record<string, unknown>> = {
    '/server/app.ts': { criarContexto },
    '/server/gatewayStripe.ts': { criarGatewayStripe },
    '/tests/e2e/apoio/gatewayDuble.ts': { criarGatewayDuble },
    '/server/entradaNode.ts': { atender },
  }
  const ssrLoadModule = vi.fn(async (caminho: string) => {
    const modulo = modulos[caminho]
    if (!modulo) throw new Error(`módulo inesperado: ${caminho}`)
    return modulo
  })
  let middleware: Middleware | null = null
  const servidor: ServidorFalso = {
    ssrLoadModule,
    middlewares: { use: (m) => void (middleware = m) },
    httpServer: { address: () => ({ port: 3102 }) },
  }
  const env = { STRIPE_SECRET_KEY: 'rk_test_ficticia' }
  const plugin = (await carregarPlugin())({ modo, env })
  plugin.configureServer(servidor)

  /** Entrega uma requisição ao middleware e espera a resposta (ou o `next`). */
  const pedir = (url: string) =>
    new Promise<{ res: RespostaFalsa; passouAdiante: boolean }>((resolve) => {
      const res = resFalsa()
      const end = res.end.bind(res)
      res.end = (corpo) => {
        end(corpo)
        resolve({ res, passouAdiante: false })
      }
      ;(middleware as Middleware)({ url }, res, () => resolve({ res, passouAdiante: true }))
    })

  return { pedir, modulos, ssrLoadModule, criarContexto, criarGatewayStripe, criarGatewayDuble, gatewayDuble, atender, contexto, env }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('pluginPagamento (sem Vite: servidor falso)', () => {
  it.each(['/', '/src/main.tsx', '/apix', '/api-docs'])('%s não é da API: passa adiante sem carregar nada', async (url) => {
    const m = await montar()
    expect((await m.pedir(url)).passouAdiante).toBe(true)
    expect(m.ssrLoadModule).not.toHaveBeenCalled()
  })

  it.each(['/api', '/api/nada', '/api/pedidos/confirmacao?session_id=cs_test_abc'])(
    '%s é da API: entrega a atender com o contexto e a porta resolvida, e NUNCA passa adiante',
    async (url) => {
      const m = await montar()
      const { res, passouAdiante } = await m.pedir(url)
      expect(passouAdiante).toBe(false)
      expect(res.statusCode).toBe(200)
      expect(m.atender).toHaveBeenCalledTimes(1)
      const [req, , contexto, porta] = m.atender.mock.calls[0]
      expect(req.url).toBe(url)
      expect(contexto).toBe(m.contexto)
      expect(porta).toBe(3102)
    },
  )

  it('o contexto é criado UMA vez, com modo, env e a fábrica do gateway real; fora do modo e2e o dublê não é carregado', async () => {
    const m = await montar('development')
    await m.pedir('/api/nada')
    await m.pedir('/api/nada')
    await Promise.all([m.pedir('/api/nada'), m.pedir('/api/nada')])
    expect(m.criarContexto).toHaveBeenCalledTimes(1)
    expect(m.criarContexto).toHaveBeenCalledWith({
      modo: 'development',
      env: m.env,
      criarGatewayStripe: m.criarGatewayStripe,
      gatewayDuble: undefined,
    })
    expect(m.ssrLoadModule.mock.calls.map(([caminho]) => caminho)).not.toContain('/tests/e2e/apoio/gatewayDuble.ts')
    expect(m.atender).toHaveBeenCalledTimes(4)
  })

  it('duas primeiras requisições simultâneas compartilham o mesmo contexto', async () => {
    const m = await montar()
    await Promise.all([m.pedir('/api/nada'), m.pedir('/api/nada')])
    expect(m.criarContexto).toHaveBeenCalledTimes(1)
  })

  it('modo e2e: carrega o dublê e o injeta em criarContexto', async () => {
    const m = await montar('e2e')
    await m.pedir('/api/nada')
    expect(m.criarGatewayDuble).toHaveBeenCalledTimes(1)
    expect(m.criarContexto.mock.calls[0][0].gatewayDuble).toBe(m.gatewayDuble)
    expect(m.criarContexto.mock.calls[0][0].modo).toBe('e2e')
  })

  it('falha ao ATENDER não zera o estado: 500 de código fixo e o contexto continua o mesmo (achado 5)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const m = await montar()
    await m.pedir('/api/nada')
    m.atender.mockRejectedValueOnce(new Error('falhou com Ana Exemplo'))
    const { res } = await m.pedir('/api/nada')
    expect(res.statusCode).toBe(500)
    expect(res.cabecalhos['content-type']).toBe('application/json; charset=utf-8')
    expect(res.corpo).toBe('{"erro":"erro_interno"}')
    expect(log.mock.calls).toEqual([['[pagamento] erro_interno']])
    await m.pedir('/api/nada')
    expect(m.criarContexto).toHaveBeenCalledTimes(1) // o contexto (e os pedidos em memória) NÃO foi recriado
    expect(m.atender.mock.calls.map((chamada) => chamada[2])).toEqual([m.contexto, m.contexto, m.contexto])
  })

  it('falha ao CRIAR o contexto: 500, e a requisição seguinte tenta criar de novo', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const m = await montar()
    m.criarContexto.mockImplementationOnce(() => {
      throw new Error('falha na criação')
    })
    const primeira = await m.pedir('/api/nada')
    expect(primeira.res.statusCode).toBe(500)
    expect(primeira.res.corpo).toBe('{"erro":"erro_interno"}')
    expect(m.atender).not.toHaveBeenCalled()
    const segunda = await m.pedir('/api/nada')
    expect(segunda.res.statusCode).toBe(200)
    expect(m.criarContexto).toHaveBeenCalledTimes(2)
    expect(log.mock.calls).toEqual([['[pagamento] erro_interno']])
  })

  it('módulo recarregado: o contexto é reaproveitado e quem atende é o atender NOVO', async () => {
    const m = await montar()
    await m.pedir('/api/nada')
    // o Vite recarregou os módulos do servidor: ssrLoadModule passa a devolver objetos novos
    const atenderNovo = vi.fn(async (_req: { url?: string }, res: RespostaFalsa, _contexto: unknown, _porta: number) => {
      res.statusCode = 200
      res.end('{"ok":"novo"}')
    })
    const criarContextoNovo = vi.fn(() => ({ estado: 'outro-contexto' }))
    m.modulos['/server/entradaNode.ts'] = { atender: atenderNovo }
    m.modulos['/server/app.ts'] = { criarContexto: criarContextoNovo }
    const { res } = await m.pedir('/api/nada')
    expect(res.corpo).toBe('{"ok":"novo"}')
    expect(atenderNovo).toHaveBeenCalledTimes(1)
    expect(atenderNovo.mock.calls[0][2]).toBe(m.contexto) // o MESMO contexto: os pedidos em memória sobrevivem
    expect(m.atender).toHaveBeenCalledTimes(1)
    expect(m.criarContexto).toHaveBeenCalledTimes(1)
    expect(criarContextoNovo).not.toHaveBeenCalled()
  })

  it('ssrLoadModule rejeita ao carregar o contexto: 500 de código fixo, e a requisição seguinte tenta de novo', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const m = await montar()
    m.ssrLoadModule.mockRejectedValueOnce(new Error('falha de transformação com Ana Exemplo'))
    const primeira = await m.pedir('/api/nada')
    expect(primeira.passouAdiante).toBe(false)
    expect(primeira.res.statusCode).toBe(500)
    expect(primeira.res.cabecalhos['content-type']).toBe('application/json; charset=utf-8')
    expect(primeira.res.corpo).toBe('{"erro":"erro_interno"}')
    expect(m.criarContexto).not.toHaveBeenCalled()
    expect((await m.pedir('/api/nada')).res.statusCode).toBe(200)
    expect(m.criarContexto).toHaveBeenCalledTimes(1)
    expect(log.mock.calls).toEqual([['[pagamento] erro_interno']])
  })

  it('ssrLoadModule rejeita ao carregar entradaNode, com o contexto já criado: 500 e o contexto é mantido', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const m = await montar()
    await m.pedir('/api/nada')
    m.ssrLoadModule.mockRejectedValueOnce(new Error('falha ao recarregar'))
    const { res } = await m.pedir('/api/nada')
    expect(res.statusCode).toBe(500)
    expect(res.corpo).toBe('{"erro":"erro_interno"}')
    expect(log.mock.calls).toEqual([['[pagamento] erro_interno']])
    await m.pedir('/api/nada')
    expect(m.criarContexto).toHaveBeenCalledTimes(1)
    expect(m.atender.mock.calls.map((chamada) => chamada[2])).toEqual([m.contexto, m.contexto])
  })

  it('sem servidor HTTP (middlewareMode): a porta entregue é 0', async () => {
    const m = await montar()
    const plugin = (await carregarPlugin())({ modo: 'development', env: {} })
    let middleware: Middleware | null = null
    plugin.configureServer({ ssrLoadModule: m.ssrLoadModule, middlewares: { use: (x) => void (middleware = x) }, httpServer: null })
    await new Promise<void>((resolve) => {
      const res = resFalsa()
      const end = res.end.bind(res)
      res.end = (corpo) => {
        end(corpo)
        resolve()
      }
      ;(middleware as unknown as Middleware)({ url: '/api/nada' }, res, () => resolve())
    })
    expect(m.atender.mock.calls[0][3]).toBe(0)
  })
})
```

     Rode `npx vitest run tests/server/pluginPagamento.test.ts`. Esperado: FALHA nos 16 testes, todos em
     `carregarPlugin` (o módulo `server/pluginPagamento.ts` não existe). **O planejador não observou este
     vermelho: veja-o e cole a linha no relatório.**
  2. E2E do plugin. Em `tests/e2e/checkout.spec.ts`, troque a linha 1 por
     `import { expect, type APIResponse, type Page, test } from '@playwright/test'` e, dentro do
     `test.describe(...)`, depois do último teste, acrescente os dois testes abaixo.
     ```ts
       test('rota desconhecida sob /api responde JSON 404, não o HTML do app (cobre o plugin)', async ({ request }) => {
         const resposta = await request.get('/api/nada')
         expect(resposta.status()).toBe(404)
         expect(resposta.headers()['content-type']).toBe('application/json; charset=utf-8')
         expect(await resposta.text()).toBe('{"erro":"rota_nao_encontrada"}')
       })
     ```
     O segundo é o **caso E2E 10 da spec**. Texto normativo, copiado por script da spec vigente (confira contra a
     seção "Testes" da spec; se divergir, PARE e reporte):

10. **CORS desligado no servidor real `[PL-1 → desligar, coordenador, 2026-11-27]`:** contra o dev server do E2E (porta 3102), com `request`
    do Playwright (sem navegador, sem rede externa):
    - preflight: `OPTIONS /api/pedidos` com `Origin: http://localhost:5173`, `Access-Control-Request-Method: POST` e
      `Access-Control-Request-Headers: content-type` → status 404 (não 204), corpo `{"erro":"rota_nao_encontrada"}`, e a
      resposta NÃO tem `access-control-allow-origin` nem `access-control-allow-methods`;
    - `GET /api/pedidos/confirmacao?session_id=cs_test_inexistente` com `Origin: http://localhost:5173` → 404 sem
      `access-control-allow-origin`; o mesmo `GET` para o `session_id` de um pedido criado no teste → 200 sem o cabeçalho;
    - `GET /` (o app) com esse `Origin` → sem `access-control-allow-origin`;
    - **mutação registrada pelo dev:** retirar `cors: false` de `vite.config.ts` e reiniciar o servidor do E2E deixa o
      caso vermelho (preflight 204 com o cabeçalho); recolocar.

     O teste (o mesmo que fica no arquivo inteiro do passo 11.2):

```ts
  test('CORS desligado no servidor real: preflight, GET da API e o app saem sem cabeçalho CORS (PL-1)', async ({ request }) => {
    const outraPorta = { Origin: 'http://localhost:5173' }
    const cabecalhosCors = (resposta: APIResponse) =>
      Object.keys(resposta.headers()).filter((nome) => nome.startsWith('access-control-'))

    // preflight de outra porta de localhost: tem de cair no 404 do plugin, não no 204 do CORS do Vite
    const preflight = await request.fetch('/api/pedidos', {
      method: 'OPTIONS',
      headers: { ...outraPorta, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
    })
    expect(preflight.status()).toBe(404)
    expect(await preflight.text()).toBe('{"erro":"rota_nao_encontrada"}')
    expect(preflight.headers()['access-control-allow-origin']).toBeUndefined()
    expect(preflight.headers()['access-control-allow-methods']).toBeUndefined()
    expect(cabecalhosCors(preflight)).toEqual([])

    // GET de sessão desconhecida
    const desconhecida = await request.get('/api/pedidos/confirmacao?session_id=cs_test_inexistente', { headers: outraPorta })
    expect(desconhecida.status()).toBe(404)
    expect(cabecalhosCors(desconhecida)).toEqual([])

    // GET do session_id de um pedido criado neste teste
    const criacao = await request.post('/api/pedidos', {
      data: {
        itens: [{ key: 'margherita-M', qty: 1 }],
        cliente: { nome: 'Ana Exemplo', telefone: '(11) 90000-0000', querCPF: false, cpf: '' },
      },
    })
    expect(criacao.status()).toBe(201)
    const { url } = (await criacao.json()) as { url: string }
    const idSessao = new URL(url).pathname.split('/').pop() ?? ''
    expect(idSessao).toMatch(/^cs_test_e2e_\d+$/)
    const doPedido = await request.get(`/api/pedidos/confirmacao?session_id=${idSessao}`, { headers: outraPorta })
    expect(doPedido.status()).toBe(200)
    expect(await doPedido.text()).toBe('{"estado":"aguardando_pagamento"}')
    expect(cabecalhosCors(doPedido)).toEqual([])

    // o próprio app
    const app = await request.get('/', { headers: outraPorta })
    expect(app.status()).toBe(200)
    expect(app.headers()['content-type']).toContain('text/html')
    expect(cabecalhosCors(app)).toEqual([])
  })
```

  3. Confirme antes que a 3102 está livre (passo 0.4). Rode
     `npx playwright test tests/e2e/checkout.spec.ts -g "rota desconhecida|CORS desligado"`.
     Esperado: **2 FALHAS**, com o Playwright subindo sozinho `npm run dev:e2e` na 3102.
     - "rota desconhecida": sem o plugin, `/api/nada` cai no fallback de SPA do Vite. A falha esperada é em
       `expect(resposta.status()).toBe(404)`, recebido `200` (o `index.html`); se o Vite já responder 404 para
       esse caminho, a falha aparece na linha seguinte, no `content-type`.
     - "CORS desligado": falha em `expect(preflight.status()).toBe(404)`, recebido **`204`** — é o middleware de
       CORS do próprio Vite respondendo o preflight, com `Access-Control-Allow-Origin: http://localhost:5173`.
     O planejador não executou este passo (ver "Como este plano foi conferido").
- [ ] **Passo 7.3: Implementação.**
  1. Crie `tests/e2e/apoio/gatewayDuble.ts`:

```ts
import type { GatewayPagamento } from '../../../server/gateway'
import { criarVerificadorDeEvento } from '../../../server/gatewayStripe'
import { SEGREDO_WEBHOOK_FICTICIO } from '../../apoio/assinarWebhook'

/**
 * Gateway do modo `e2e` (carregado só pelo plugin, só nesse modo). Nunca fala com a rede.
 * - `criarSessao`: id `cs_test_e2e_<n>`; a `cancel_url` vai no fragmento da url, para o teste de cancelamento ler.
 * - `consultarSessao`: sempre `unpaid` (quem confirma no E2E é o webhook assinado pelo próprio teste).
 * - `verificarEvento`: o verificador REAL, com o segredo fictício de `tests/apoio/assinarWebhook.ts`.
 */
export function criarGatewayDuble(): GatewayPagamento {
  const totais = new Map<string, number>()
  let n = 0
  return {
    async criarSessao(pedido) {
      n += 1
      const id = `cs_test_e2e_${n}`
      totais.set(id, pedido.linhas.reduce((total, linha) => total + linha.valorUnitarioCentavos * linha.quantidade, 0))
      return { id, url: `https://checkout.stripe.com/c/pay/${id}#cancel=${encodeURIComponent(pedido.urlCancelado)}` }
    },
    async consultarSessao(idSessao) {
      return { id: idSessao, statusPagamento: 'unpaid', totalCentavos: totais.get(idSessao) ?? null, moeda: 'brl' }
    },
    verificarEvento: criarVerificadorDeEvento(SEGREDO_WEBHOOK_FICTICIO),
  }
}
```

  2. Crie `server/pluginPagamento.ts`. Atenção ao `catch` do `carregarContexto`: só a falha na CRIAÇÃO do
     contexto o descarta; uma falha ao atender NÃO pode zerar os pedidos em memória.

```ts
import type { Plugin } from 'vite'

export interface OpcoesDoPlugin {
  /** Modo do Vite. Em `e2e` o gateway é o dublê de `tests/e2e/apoio/gatewayDuble.ts`. */
  modo: string
  /** Variáveis `STRIPE_*` lidas pelo `vite.config.ts` (vazio em modo `e2e`). */
  env: Record<string, string>
}

/**
 * Plugin SEM lógica: entrega `/api/**` a `server/entradaNode.ts`. Tudo o mais entra por `ssrLoadModule`
 * (string), para este arquivo não ter import estático de `server/**`, `src/**` nem `tests/**`.
 */
export function pluginPagamento({ modo, env }: OpcoesDoPlugin): Plugin {
  // Criado uma vez e guardado aqui: o estado dos pedidos sobrevive ao recarregamento dos módulos do servidor.
  let contextoPendente: Promise<unknown> | null = null

  return {
    name: 'dona-massa:pagamento',
    configureServer(server) {
      const carregarContexto = async (): Promise<unknown> => {
        const app = await server.ssrLoadModule('/server/app.ts')
        const stripe = await server.ssrLoadModule('/server/gatewayStripe.ts')
        const duble = modo === 'e2e' ? await server.ssrLoadModule('/tests/e2e/apoio/gatewayDuble.ts') : null
        return app.criarContexto({
          modo,
          env,
          criarGatewayStripe: stripe.criarGatewayStripe,
          gatewayDuble: duble?.criarGatewayDuble(),
        })
      }

      server.middlewares.use((req, res, next) => {
        const caminho = (req.url ?? '').split('?')[0]
        if (caminho !== '/api' && !caminho.startsWith('/api/')) {
          next()
          return
        }
        // Daqui em diante NUNCA chama next(): /api/** não cai no fallback de SPA do Vite.
        void (async () => {
          try {
            // Só a falha na CRIAÇÃO do contexto o descarta (a próxima requisição tenta de novo). Uma falha
            // ao atender não pode zerar o estado dos pedidos.
            contextoPendente ??= carregarContexto().catch((erro: unknown) => {
              contextoPendente = null
              throw erro
            })
            const contexto = await contextoPendente
            const entrada = await server.ssrLoadModule('/server/entradaNode.ts')
            const endereco = server.httpServer?.address()
            const porta = endereco !== null && typeof endereco === 'object' ? endereco.port : 0
            await entrada.atender(req, res, contexto, porta)
          } catch {
            console.error('[pagamento] erro_interno')
            if (!res.headersSent) {
              res.statusCode = 500
              res.setHeader('content-type', 'application/json; charset=utf-8')
              res.end('{"erro":"erro_interno"}')
            }
          }
        })()
      })
    },
  }
}
```

  3. Substitua `vite.config.ts` inteiro por (o import do plugin leva a extensão `.ts`: o `tsconfig.node.json` é
     `nodenext`; **`cors: false` junto de `port` e `strictPort`**, spec T5 e PL-1):

```ts
/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { pluginPagamento } from './server/pluginPagamento.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Modo e2e: o .env NÃO é lido (o E2E nunca fala com o Stripe). Sem prefixo VITE_: nada disto vai ao navegador.
  const env = mode === 'e2e' ? {} : loadEnv(mode, process.cwd(), 'STRIPE_')
  return {
    plugins: [react(), pluginPagamento({ modo: mode, env })],
    server: { port: 3100, strictPort: true, cors: false }, // PL-1: sem o CORS do Vite na frente do plugin
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./tests/unit/setup.ts'],
      include: ['tests/unit/**/*.{test,spec}.?(c|m)[jt]s?(x)', 'tests/server/**/*.test.ts'],
      exclude: configDefaults.exclude,
    },
  }
})
```

  4. Em `tsconfig.node.json`, a última chave passa de `"include": ["vite.config.ts"]` para
     `"include": ["vite.config.ts", "server/pluginPagamento.ts"]`.
- [ ] **Passo 7.4: Verde (V-VITE-1).**
  1. `npx vitest run tests/server/pluginPagamento.test.ts`. Esperado: PASS, 16 testes.
  2. `npx tsc -b`. Esperado: exit 0.
  3. `npm test`. Esperado: **417 testes em 33 arquivos** (o Vitest carrega o `vite.config.ts` novo, com o plugin).
  4. Com a 3102 livre, `npx playwright test tests/e2e/checkout.spec.ts`. Esperado: **6 passed** — os 2 testes
     novos e os 4 antigos, que continuam valendo porque o `App` ainda confirma localmente. Se o servidor não
     subir, leia o erro no terminal e aplique a regra V-VITE-1.
  5. `npm run lint`. Esperado: 0 erros e nenhum *warning* além do preexistente
     `vite.config.ts:1:1 triple-slash-reference`.
- [ ] **Passo 7.5: Mutações obrigatórias (registrar no relatório, com o vermelho observado, e reverter).**
  1. **CORS (caso E2E 10 da spec).** Em `vite.config.ts`, **retire** `cors: false`, deixando
     `server: { port: 3100, strictPort: true },`. Confirme a 3102 livre (passo 0.4): o
     servidor do E2E tem de ser um processo NOVO, que leia a configuração mutada (o Playwright o sobe e o derruba
     a cada execução; se a porta estiver ocupada ele reutilizaria um servidor com a configuração antiga e a
     mutação não provaria nada). Rode `npx playwright test tests/e2e/checkout.spec.ts -g "CORS desligado"`.
     Esperado: FALHA em `expect(preflight.status()).toBe(404)`, recebido `204`. Recoloque `cors: false`, confirme a
     3102 livre e rode de novo: 1 passed.
  2. **Estado do plugin (achado 5).** No `catch` externo do middleware de `server/pluginPagamento.ts`, acrescente
     `contextoPendente = null` antes do `console.error`. Rode `npx vitest run tests/server/pluginPagamento.test.ts`.
     Esperado: vermelho em "falha ao ATENDER não zera o estado..." e em "ssrLoadModule rejeita ao carregar
     entradaNode, com o contexto já criado...". Reverta e rode de novo: 16 verdes.
- [ ] **Passo 7.6: Checkpoint.** Registre `server/pluginPagamento.ts`, `tests/server/pluginPagamento.test.ts`,
  `tests/e2e/apoio/gatewayDuble.ts`, `playwright.config.ts`, `vite.config.ts`, `tsconfig.node.json`,
  `tests/e2e/checkout.spec.ts`.

---

### Task 8: Front — serviço de pagamento e leitura do retorno (T6)

**Files:**
- Create: `src/servicos/pagamento.ts`
- Test: `tests/unit/servicos/pagamento.test.ts` (novo)

**Interfaces:**
- Consumes: tipos do domínio (`ItemCarrinho`, `DadosCliente`, `ItemSolicitado`, `ResumoConfirmacao`). Não importa
  nada de `server/**` (guarda da Task 13).
- Produces (usado na Task 12):
  ```ts
  export type RetornoPagamento = { tipo: 'sucesso'; idSessao: string } | { tipo: 'cancelado'; ref: string }
  export type ResultadoConfirmacao = { estado: 'pago'; confirmacao: ResumoConfirmacao } | { estado: 'aguardando_pagamento' } | { estado: 'nao_encontrado' }
  export interface ServicosPagamento {
    criarPedido(itens: ItemSolicitado[], cliente: DadosCliente): Promise<{ url: string }>
    consultarConfirmacao(idSessao: string): Promise<ResultadoConfirmacao>
    recuperarCarrinho(ref: string): Promise<ItemCarrinho[] | null>
    redirecionar(url: string): void
    lerRetorno(): RetornoPagamento | null
    limparUrl(): void
  }
  export function interpretarRetorno(search: string): RetornoPagamento | null
  export const servicosPagamento: ServicosPagamento
  ```

- [ ] **Passo 8.1: Escrever o teste (vermelho)** em `tests/unit/servicos/pagamento.test.ts` (`fetch` dublado com
  `vi.stubGlobal`; nenhuma rede):

```ts
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DadosCliente } from '../../../src/domain/cliente'
import { interpretarRetorno, servicosPagamento } from '../../../src/servicos/pagamento'

const REF = '00000000-0000-4000-8000-000000000001'
const cliente: DadosCliente = { nome: 'Ana Exemplo', telefone: '(11) 90000-0000', querCPF: true, cpf: '123.456.789-09' }
const DADOS_PESSOAIS = ['Ana Exemplo', '90000-0000', '11900000000', '123.456.789-09', '12345678909']
const margheritaM = { key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }

function respostaJson(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })
}

function dublarFetch(resposta: Response | Error) {
  const fetchFalso = vi.fn<typeof fetch>(async () => {
    if (resposta instanceof Error) throw resposta
    return resposta
  })
  vi.stubGlobal('fetch', fetchFalso)
  return fetchFalso
}

async function erroDe(promessa: Promise<unknown>): Promise<Error> {
  try {
    await promessa
  } catch (erro) {
    return erro as Error
  }
  throw new Error('a promessa não rejeitou')
}

afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('interpretarRetorno', () => {
  it.each([
    ['', null],
    ['?pagamento=sucesso&session_id=cs_test_abc', { tipo: 'sucesso', idSessao: 'cs_test_abc' }],
    ['?session_id=cs_test_abc&pagamento=sucesso', { tipo: 'sucesso', idSessao: 'cs_test_abc' }],
    ['?pagamento=sucesso', null],
    ['?pagamento=sucesso&session_id=%3Cscript%3E', null],
    ['?pagamento=sucesso&session_id=pi_123', null],
    [`?pagamento=sucesso&session_id=cs_${'a'.repeat(200)}`, { tipo: 'sucesso', idSessao: `cs_${'a'.repeat(200)}` }],
    [`?pagamento=sucesso&session_id=cs_${'a'.repeat(201)}`, null],
    [`?pagamento=cancelado&ref=${REF}`, { tipo: 'cancelado', ref: REF }],
    ['?pagamento=cancelado&ref=1234', null],
    ['?pagamento=cancelado', null],
    [`?pagamento=cancelado&session_id=cs_test_abc`, null],
    ['?pagamento=outro', null],
    [`?ref=${REF}`, null],
  ])('%j', (search, esperado) => {
    expect(interpretarRetorno(search)).toEqual(esperado)
  })
})

describe('servicosPagamento.criarPedido', () => {
  it('envia só key/qty dos itens e os 4 campos do cliente, como JSON, para POST /api/pedidos', async () => {
    const fetchFalso = dublarFetch(respostaJson(201, { url: 'https://checkout.stripe.com/c/pay/cs_test_abc' }))
    const itensComExtras = [{ ...margheritaM }] // o carrinho tem nome/tam/preco; nada disso pode ir
    const clienteComExtra = { ...cliente, extra: 'x' }
    expect(await servicosPagamento.criarPedido(itensComExtras, clienteComExtra)).toEqual({
      url: 'https://checkout.stripe.com/c/pay/cs_test_abc',
    })
    expect(fetchFalso).toHaveBeenCalledTimes(1)
    const [caminho, opcoes] = fetchFalso.mock.calls[0]
    expect(caminho).toBe('/api/pedidos')
    expect(opcoes?.method).toBe('POST')
    expect(opcoes?.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(JSON.parse(opcoes?.body as string)).toEqual({ itens: [{ key: 'margherita-M', qty: 1 }], cliente })
  })

  it.each([400, 502, 503, 500, 200])('status %d rejeita com mensagem fixa, sem dado pessoal', async (status) => {
    dublarFetch(respostaJson(status, { erro: 'qualquer', eco: 'Ana Exemplo' }))
    const erro = await erroDe(servicosPagamento.criarPedido([{ key: 'margherita-M', qty: 1 }], cliente))
    expect(erro.message).toBe('Falha no pagamento')
    for (const dado of DADOS_PESSOAIS) expect(`${String(erro)} ${JSON.stringify(erro)}`).not.toContain(dado)
  })

  it('falha de rede e 201 sem url rejeitam com a mesma mensagem fixa', async () => {
    dublarFetch(new TypeError('Failed to fetch: Ana Exemplo'))
    expect((await erroDe(servicosPagamento.criarPedido([], cliente))).message).toBe('Falha no pagamento')
    dublarFetch(respostaJson(201, {}))
    expect((await erroDe(servicosPagamento.criarPedido([], cliente))).message).toBe('Falha no pagamento')
  })
})

describe('servicosPagamento.consultarConfirmacao', () => {
  const confirmacao = { numero: 1234, itens: [margheritaM], total: 57, cpfMascarado: '***.456.789-**' }

  it('200 pago -> pago + confirmacao; a URL consultada leva só o session_id', async () => {
    const fetchFalso = dublarFetch(respostaJson(200, { estado: 'pago', confirmacao }))
    expect(await servicosPagamento.consultarConfirmacao('cs_test_abc')).toEqual({ estado: 'pago', confirmacao })
    expect(fetchFalso.mock.calls[0][0]).toBe('/api/pedidos/confirmacao?session_id=cs_test_abc')
  })

  it('200 aguardando -> aguardando_pagamento; 404 -> nao_encontrado', async () => {
    dublarFetch(respostaJson(200, { estado: 'aguardando_pagamento' }))
    expect(await servicosPagamento.consultarConfirmacao('cs_test_abc')).toEqual({ estado: 'aguardando_pagamento' })
    dublarFetch(respostaJson(404, { erro: 'pedido_nao_encontrado' }))
    expect(await servicosPagamento.consultarConfirmacao('cs_test_abc')).toEqual({ estado: 'nao_encontrado' })
  })

  it('502, 500 e falha de rede rejeitam (falha transitória)', async () => {
    dublarFetch(respostaJson(502, { erro: 'pagamento_indisponivel' }))
    expect((await erroDe(servicosPagamento.consultarConfirmacao('cs_test_abc'))).message).toBe('Falha no pagamento')
    dublarFetch(respostaJson(500, { erro: 'erro_interno' }))
    expect((await erroDe(servicosPagamento.consultarConfirmacao('cs_test_abc'))).message).toBe('Falha no pagamento')
    dublarFetch(new TypeError('Failed to fetch'))
    expect((await erroDe(servicosPagamento.consultarConfirmacao('cs_test_abc'))).message).toBe('Falha no pagamento')
  })
})

describe('servicosPagamento.recuperarCarrinho', () => {
  it('200 -> itens', async () => {
    const fetchFalso = dublarFetch(respostaJson(200, { itens: [margheritaM] }))
    expect(await servicosPagamento.recuperarCarrinho(REF)).toEqual([margheritaM])
    expect(fetchFalso.mock.calls[0][0]).toBe(`/api/pedidos/carrinho?ref=${REF}`)
  })

  it('404, 500 e falha de rede -> null (nunca rejeita)', async () => {
    dublarFetch(respostaJson(404, { erro: 'pedido_nao_encontrado' }))
    expect(await servicosPagamento.recuperarCarrinho(REF)).toBeNull()
    dublarFetch(respostaJson(500, { erro: 'erro_interno' }))
    expect(await servicosPagamento.recuperarCarrinho(REF)).toBeNull()
    dublarFetch(new TypeError('Failed to fetch'))
    expect(await servicosPagamento.recuperarCarrinho(REF)).toBeNull()
  })
})

describe('servicosPagamento: URL do navegador', () => {
  it('lerRetorno lê window.location.search sem alterar a URL; pode ser chamada duas vezes', () => {
    window.history.replaceState(null, '', '/?pagamento=sucesso&session_id=cs_test_abc')
    expect(servicosPagamento.lerRetorno()).toEqual({ tipo: 'sucesso', idSessao: 'cs_test_abc' })
    expect(servicosPagamento.lerRetorno()).toEqual({ tipo: 'sucesso', idSessao: 'cs_test_abc' })
    expect(window.location.search).toBe('?pagamento=sucesso&session_id=cs_test_abc')
  })

  it('limparUrl deixa só "/" e é idempotente', () => {
    window.history.replaceState(null, '', `/?pagamento=cancelado&ref=${REF}#x`)
    servicosPagamento.limparUrl()
    servicosPagamento.limparUrl()
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/')
    expect(servicosPagamento.lerRetorno()).toBeNull()
  })
})
```

- [ ] **Passo 8.2: Confirmar o vermelho.** Rode `npx vitest run tests/unit/servicos`.
  Esperado: FALHA. O arquivo não carrega: `Failed to resolve import "../../../src/servicos/pagamento"`. **O
  planejador não observou este vermelho: veja-o e cole a linha no relatório.**
- [ ] **Passo 8.3: Implementação mínima** em `src/servicos/pagamento.ts`:

```ts
import type { ItemCarrinho } from '../domain/carrinho'
import type { DadosCliente } from '../domain/cliente'
import type { ItemSolicitado } from '../domain/cobranca'
import type { ResumoConfirmacao } from '../domain/pedido'

export type RetornoPagamento = { tipo: 'sucesso'; idSessao: string } | { tipo: 'cancelado'; ref: string }

export type ResultadoConfirmacao =
  | { estado: 'pago'; confirmacao: ResumoConfirmacao }
  | { estado: 'aguardando_pagamento' }
  | { estado: 'nao_encontrado' }

/** Só transporte e leitura de URL: nenhuma regra de negócio mora aqui. */
export interface ServicosPagamento {
  /** Rejeita em status diferente de 201 e em falha de rede. */
  criarPedido(itens: ItemSolicitado[], cliente: DadosCliente): Promise<{ url: string }>
  /** 404 vira `nao_encontrado`; 502, 500 e falha de rede rejeitam (falha transitória). */
  consultarConfirmacao(idSessao: string): Promise<ResultadoConfirmacao>
  /** `null` em 404 ou em qualquer erro. */
  recuperarCarrinho(ref: string): Promise<ItemCarrinho[] | null>
  redirecionar(url: string): void
  /** Só leitura: não altera a URL e pode ser chamada mais de uma vez. */
  lerRetorno(): RetornoPagamento | null
  /** Idempotente. */
  limparUrl(): void
}

const FORMATO_SESSAO = /^cs_[A-Za-z0-9_]{1,200}$/
const FORMATO_REF = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Mensagem fixa: um erro daqui nunca carrega o corpo enviado nem a resposta. */
const FALHA = 'Falha no pagamento'

export function interpretarRetorno(search: string): RetornoPagamento | null {
  const parametros = new URLSearchParams(search)
  const pagamento = parametros.get('pagamento')
  if (pagamento === 'sucesso') {
    const idSessao = parametros.get('session_id') ?? ''
    return FORMATO_SESSAO.test(idSessao) ? { tipo: 'sucesso', idSessao } : null
  }
  if (pagamento === 'cancelado') {
    const ref = parametros.get('ref') ?? ''
    return FORMATO_REF.test(ref) ? { tipo: 'cancelado', ref } : null
  }
  return null
}

async function pedir(caminho: string, opcoes?: RequestInit): Promise<{ status: number; corpo: unknown }> {
  try {
    const resposta = await fetch(caminho, opcoes)
    return { status: resposta.status, corpo: await resposta.json() }
  } catch {
    throw new Error(FALHA)
  }
}

export const servicosPagamento: ServicosPagamento = {
  async criarPedido(itens, cliente) {
    const { status, corpo } = await pedir('/api/pedidos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        itens: itens.map(({ key, qty }) => ({ key, qty })),
        cliente: { nome: cliente.nome, telefone: cliente.telefone, querCPF: cliente.querCPF, cpf: cliente.cpf },
      }),
    })
    const url = (corpo as { url?: unknown } | null)?.url
    if (status !== 201 || typeof url !== 'string') throw new Error(FALHA)
    return { url }
  },

  async consultarConfirmacao(idSessao) {
    const { status, corpo } = await pedir(`/api/pedidos/confirmacao?session_id=${encodeURIComponent(idSessao)}`)
    if (status === 404) return { estado: 'nao_encontrado' }
    if (status !== 200) throw new Error(FALHA)
    const resposta = corpo as { estado?: unknown; confirmacao?: ResumoConfirmacao } | null
    if (resposta?.estado === 'pago' && resposta.confirmacao) return { estado: 'pago', confirmacao: resposta.confirmacao }
    if (resposta?.estado === 'aguardando_pagamento') return { estado: 'aguardando_pagamento' }
    throw new Error(FALHA)
  },

  async recuperarCarrinho(ref) {
    try {
      const { status, corpo } = await pedir(`/api/pedidos/carrinho?ref=${encodeURIComponent(ref)}`)
      const itens = (corpo as { itens?: unknown } | null)?.itens
      return status === 200 && Array.isArray(itens) ? (itens as ItemCarrinho[]) : null
    } catch {
      return null
    }
  },

  redirecionar(url) {
    window.location.assign(url)
  },

  lerRetorno() {
    return interpretarRetorno(window.location.search)
  },

  limparUrl() {
    window.history.replaceState(null, '', '/')
  },
}
```

  `redirecionar` (`window.location.assign`) não tem teste unitário: o jsdom não navega. Quem o cobre é o E2E
  (passo 12.6), que espera o navegador chegar à página dublada do Stripe.
- [ ] **Passo 8.4: Verde.** Rode `npx vitest run tests/unit/servicos` (esperado: PASS, 28 testes) e `npx tsc -b`
  (exit 0).
- [ ] **Passo 8.5: Checkpoint.** `npm test` (esperado: **445 testes em 34 arquivos**). Registre
  `src/servicos/pagamento.ts` e `tests/unit/servicos/pagamento.test.ts`.

---

### Task 9: `ui/Button` com o atributo `disabled` (T7, parte 1; PG-5 → A) — **CAMINHO COMPARTILHADO**

**Autorização literal do usuário (spec, PG-5 → A, 2026-11-27):** "em `src/components/ui/Button.tsx`, acrescentar o
atributo `disabled={disabled}` ao `<button>`, sem mudar outra linha; em `tests/unit/ui/Button.test.tsx`,
acrescentar 2 testes (`<Button disabled>` → `toBeDisabled()`; `<Button>` → `not.toBeDisabled()`). Nenhum outro
arquivo de `src/components/ui/**`."

**Files:**
- Modify: `src/components/ui/Button.tsx` (**compartilhado**: uma linha)
- Test: `tests/unit/ui/Button.test.tsx` (**compartilhado**: 2 testes novos; os atuais não mudam)

- [ ] **Passo 9.1: Escrever os testes** em `tests/unit/ui/Button.test.tsx` (**caminho compartilhado, autorizado em
  PG-5**), dentro do `describe('Button', …)`, depois do último `it`:

```tsx
  it('PG-5: disabled põe o atributo disabled no <button>', () => {
    render(<Button disabled>Comprar</Button>)
    expect(screen.getByRole('button', { name: 'Comprar' })).toBeDisabled()
  })

  it('PG-5: sem disabled, o <button> fica habilitado', () => {
    render(<Button>Comprar</Button>)
    expect(screen.getByRole('button', { name: 'Comprar' })).not.toBeDisabled()
  })
```

- [ ] **Passo 9.2: Confirmar o vermelho.** Rode `npx vitest run tests/unit/ui/Button.test.tsx`.
  Esperado: 1 FALHA, em "PG-5: disabled põe o atributo disabled no <button>" (`expect(element).toBeDisabled()`:
  hoje o componente só troca o estilo e ignora o clique). O 2º teste novo é **(guarda)**: passa desde já.
- [ ] **Passo 9.3: Implementação mínima** em `src/components/ui/Button.tsx` (**caminho compartilhado, autorizado em
  PG-5: só esta linha**). No `<button>`, entre `type="button"` (L82) e `onClick={disabled ? undefined : onClick}`
  (L83), acrescente a linha:
  ```tsx
        disabled={disabled}
  ```
- [ ] **Passo 9.4: Verde.** Rode `npx vitest run tests/unit/ui` (esperado: PASS; `Button.test.tsx` com 10 testes)
  e `npx tsc -b` (exit 0).
- [ ] **Passo 9.5: Checkpoint.** `npm test` (esperado: **447 testes em 34 arquivos**). Registre
  `src/components/ui/Button.tsx` e `tests/unit/ui/Button.test.tsx`, os dois **compartilhados**. Nota para o
  relatório (do revisor-spec ao testador): com `disabled` nativo o `mouseleave` pode não disparar e o estado de
  hover do botão pode ficar preso; quem observa isso é o testador (Task T).

---

### Task 10: `PaginaCartao` (casca extraída) e `AvisoPagamento` (T7, parte 2; PG-3 → A, PG-6 → A)

**Files:**
- Create: `src/components/checkout/PaginaCartao.tsx`, `src/components/checkout/AvisoPagamento.tsx`
- Modify: `src/components/checkout/PedidoConfirmado.tsx` (passa a usar a casca; **o DOM não muda**)
- Test: `tests/unit/components/checkout/PaginaCartao.test.tsx` (novo), `AvisoPagamento.test.tsx` (novo).
  **`PedidoConfirmado.test.tsx` NÃO é alterado**: ele é a prova do dev de que a extração não mudou a tela.

**Interfaces:**
- Consumes: `ui/Card`, `ui/Button` (com o `disabled` da Task 9, sem uso aqui).
- Produces (usado na Task 12):
  ```ts
  export function PaginaCartao(props: { children: ReactNode }): JSX.Element
  export function AvisoPagamento(props: { titulo: string; texto: string; onInicio: () => void }): JSX.Element
  ```

Valores crus desta task: só `1200px` e `520px`, movidos literalmente de `PedidoConfirmado.tsx:19,27` (lista
fechada P-4 da F2). Nenhum outro.

- [ ] **Passo 10.1: Escrever os testes (vermelho).**
  1. `tests/unit/components/checkout/PaginaCartao.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PaginaCartao } from '../../../../src/components/checkout/PaginaCartao'

describe('PaginaCartao (casca das telas de cartão único)', () => {
  it('renderiza os filhos dentro de um único <main>', () => {
    render(
      <PaginaCartao>
        <p>primeiro</p>
        <p>segundo</p>
      </PaginaCartao>,
    )
    expect(screen.getAllByRole('main')).toHaveLength(1)
    const main = screen.getByRole('main')
    expect(main).toContainElement(screen.getByText('primeiro'))
    expect(main).toContainElement(screen.getByText('segundo'))
  })

  it('casca literal do PedidoConfirmado: main 1200px centralizado > div 520px > Card > coluna gap sp-5', () => {
    render(
      <PaginaCartao>
        <p>conteúdo</p>
      </PaginaCartao>,
    )
    const main = screen.getByRole('main')
    expect(main).toHaveStyle({ maxWidth: '1200px', display: 'flex', justifyContent: 'center', boxSizing: 'border-box' })
    expect(main.getAttribute('style')).toContain('margin: 0px auto')
    expect(main.getAttribute('style')).toContain('padding: var(--sp-8)')
    const limite = main.firstElementChild as HTMLElement
    expect(main.children).toHaveLength(1)
    expect(limite).toHaveStyle({ width: '100%', maxWidth: '520px' })
    const card = limite.firstElementChild as HTMLElement
    expect(limite.children).toHaveLength(1)
    expect(card.getAttribute('style')).toContain('padding: var(--sp-8)')
    const coluna = card.firstElementChild as HTMLElement
    expect(card.children).toHaveLength(1)
    expect(coluna).toHaveStyle({ display: 'flex', flexDirection: 'column' })
    expect(coluna.getAttribute('style')).toContain('gap: var(--sp-5)')
    expect(coluna).toContainElement(screen.getByText('conteúdo'))
    expect(screen.getByText('conteúdo').parentElement).toBe(coluna)
  })
})
```

  2. `tests/unit/components/checkout/AvisoPagamento.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AvisoPagamento } from '../../../../src/components/checkout/AvisoPagamento'

describe('AvisoPagamento', () => {
  it('título em <h1> e texto em <p>, só com tokens', () => {
    render(<AvisoPagamento titulo="Estamos confirmando seu pagamento" texto="Costuma levar só alguns segundos." onInicio={vi.fn()} />)
    const titulo = screen.getByRole('heading', { level: 1, name: 'Estamos confirmando seu pagamento' })
    expect(titulo).toHaveStyle({
      fontFamily: 'var(--font-display)',
      fontWeight: 'var(--fw-regular)',
      fontSize: 'var(--fs-title)',
      lineHeight: 'var(--lh-title)',
      color: 'var(--text-title)',
    })
    const texto = screen.getByText('Costuma levar só alguns segundos.')
    expect(texto.tagName).toBe('P')
    expect(texto).toHaveStyle({ fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-body)', color: 'var(--text-body)' })
    expect(texto.getAttribute('style')).toContain('margin: 0px')
  })

  it('usa a casca PaginaCartao: um único <main>, conteúdo limitado a 520px', () => {
    render(<AvisoPagamento titulo="t" texto="x" onInicio={vi.fn()} />)
    const main = screen.getByRole('main')
    expect(main).toHaveStyle({ maxWidth: '1200px' })
    expect(main.firstElementChild).toHaveStyle({ maxWidth: '520px' })
    expect(main).toContainElement(screen.getByRole('heading', { level: 1, name: 't' }))
  })

  it('botão "Voltar para o início" (primary, largura total) chama onInicio', async () => {
    const onInicio = vi.fn()
    render(<AvisoPagamento titulo="t" texto="x" onInicio={onInicio} />)
    const botao = screen.getByRole('button', { name: 'Voltar para o início' })
    expect(botao).toHaveStyle({ width: '100%', background: 'var(--action-primary)' })
    await userEvent.click(botao)
    expect(onInicio).toHaveBeenCalledTimes(1)
  })
})
```

- [ ] **Passo 10.2: Confirmar o vermelho.** Rode `npx vitest run tests/unit/components/checkout`.
  Esperado: 2 arquivos FALHAM por módulo inexistente (`Failed to resolve import ".../PaginaCartao"` e
  `".../AvisoPagamento"`). `PedidoConfirmado.test.tsx` (7) e `CheckoutPage.test.tsx` (24) continuam verdes.
- [ ] **Passo 10.3: Implementação mínima.**
  1. `src/components/checkout/PaginaCartao.tsx` (a casca de `PedidoConfirmado.tsx:17-29`, movida literalmente):

```tsx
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
```

  2. `src/components/checkout/AvisoPagamento.tsx`:

```tsx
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
```

  3. `src/components/checkout/PedidoConfirmado.tsx` (arquivo inteiro; sai a casca inline e o import de `Card`,
     entra `PaginaCartao`; o conteúdo do cartão é o mesmo, só com menos recuo):

```tsx
import type { ResumoConfirmacao } from '../../domain/pedido'
import { formatarPreco } from '../../domain/moeda'
import { LinhaTotal } from '../pedido/TotaisPedido'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { ItemResumo } from './ItemResumo'
import { PaginaCartao } from './PaginaCartao'
import { itemResumoDe } from './itemResumoDe'

export interface PedidoConfirmadoProps {
  confirmacao: ResumoConfirmacao
  onInicio: () => void
}

export function PedidoConfirmado({ confirmacao, onInicio }: PedidoConfirmadoProps) {
  return (
    <PaginaCartao>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--sp-3)' }}>
        <Badge tone="success">Pedido confirmado</Badge>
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
          Sua pizza já vai pro forno!
        </h1>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' /* PL-1 */ }}>
          <span
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--fs-small)',
              fontWeight: 'var(--fw-bold)',
              color: 'var(--text-title)',
            }}
          >
            {`Pedido #${confirmacao.numero}`}
          </span>
          <span style={{ fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-body)', color: 'var(--text-body)' }}>
            Chega quentinha em uns 40 minutos.
          </span>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--sp-3)',
          paddingTop: 'var(--sp-4)',
          borderTop: 'var(--border-card)',
        }}
      >
        {confirmacao.itens.map(itemResumoDe).map(({ key, ...item }) => (
          <ItemResumo key={key} {...item} comDivisoria={false} />
        ))}
        <LinhaTotal totalFormatado={formatarPreco(confirmacao.total)} />
        {confirmacao.cpfMascarado && (
          <span style={{ fontSize: 'var(--fs-small)', color: 'var(--text-muted)' }}>
            {`CPF na nota: ${confirmacao.cpfMascarado}`}
          </span>
        )}
      </div>
      <Button variant="primary" size="md" fullWidth onClick={onInicio}>
        Voltar para o início
      </Button>
    </PaginaCartao>
  )
}
```

- [ ] **Passo 10.4: Verde.** Rode `npx vitest run tests/unit/components/checkout` (esperado: PASS, 36 testes em 4
  arquivos; `PedidoConfirmado.test.tsx` com os mesmos 7, sem ter sido tocado) e `npx tsc -b` (exit 0).
  O planejador comparou o HTML renderizado do `PedidoConfirmado` antes e depois (jsdom): idêntico byte a byte. A
  conferência no navegador é da régua, linhas 51-53 da F2, depois da Task T.
- [ ] **Passo 10.5: Checkpoint.** `npm test` (esperado: **452 testes em 36 arquivos**). Registre
  `src/components/checkout/PaginaCartao.tsx`, `AvisoPagamento.tsx`, `PedidoConfirmado.tsx`,
  `tests/unit/components/checkout/PaginaCartao.test.tsx` e `AvisoPagamento.test.tsx`.

---

### Task 11: E2E do fluxo pago, atrasado, forjado, adulterado e cancelado (T8) — escrito ANTES da ligação

**Files:**
- Create: `tests/e2e/apoio/pagamento.ts`
- Modify: `tests/e2e/checkout.spec.ts` (arquivo inteiro)

O E2E roda no dev server do modo `e2e` (porta 3102), com `<StrictMode>` de verdade (`src/main.tsx`). Nenhuma
requisição sai para o Stripe: a criação e a consulta de sessão são do dublê, a navegação para
`checkout.stripe.com` é interceptada, e o webhook é enviado e ASSINADO pelo próprio teste com o segredo fictício.

- [ ] **Passo 11.1: Helper** em `tests/e2e/apoio/pagamento.ts`:

```ts
import { expect, type APIRequestContext, type APIResponse, type Page } from '@playwright/test'
import { SEGREDO_WEBHOOK_FICTICIO, assinarWebhook } from '../../apoio/assinarWebhook'

/** URL da sessão criada pelo gateway dublê do modo e2e (tests/e2e/apoio/gatewayDuble.ts). */
const URL_DA_SESSAO_DUBLE = /^https:\/\/checkout\.stripe\.com\/c\/pay\/cs_test_e2e_\d+/

export interface SessaoDoTeste {
  idSessao: string
  /** `cancel_url` que o servidor mandou ao gateway (o dublê a devolve no fragmento da url). */
  urlCancelado: string
}

/**
 * Clica em "Confirmar pedido" e espera o navegador chegar à página do Stripe, que é DUBLADA:
 * nenhuma requisição sai para checkout.stripe.com.
 */
export async function irParaOStripe(page: Page, rotuloDoBotao: string): Promise<SessaoDoTeste> {
  await page.route('https://checkout.stripe.com/**', (rota) =>
    rota.fulfill({ contentType: 'text/html', body: '<h1>Stripe (dublê)</h1>' }),
  )
  await page.getByRole('button', { name: rotuloDoBotao }).click()
  await page.waitForURL(URL_DA_SESSAO_DUBLE)
  const url = new URL(page.url())
  const idSessao = url.pathname.split('/').pop() ?? ''
  expect(idSessao).toMatch(/^cs_test_e2e_\d+$/)
  expect(url.hash.startsWith('#cancel=')).toBe(true)
  return { idSessao, urlCancelado: decodeURIComponent(url.hash.slice('#cancel='.length)) }
}

/** Envia um `checkout.session.completed` pago, ASSINADO pelo próprio teste com o algoritmo documentado. */
export async function enviarWebhook(
  request: APIRequestContext,
  sessao: SessaoDoTeste,
  totalCentavos: number,
  segredo: string = SEGREDO_WEBHOOK_FICTICIO,
): Promise<APIResponse> {
  const corpo = JSON.stringify({
    id: 'evt_test_e2e',
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: sessao.idSessao,
        object: 'checkout.session',
        payment_status: 'paid',
        amount_total: totalCentavos,
        currency: 'brl',
      },
    },
  })
  // Buffer: o Playwright manda os bytes como estão (uma string com content-type JSON poderia ser reserializada).
  return request.post('/api/stripe/webhook', {
    headers: { 'content-type': 'application/json', 'stripe-signature': assinarWebhook(corpo, segredo) },
    data: Buffer.from(corpo, 'utf8'),
  })
}

export const urlDeSucesso = (sessao: SessaoDoTeste) => `/?pagamento=sucesso&session_id=${sessao.idSessao}`

/** Fluxo pago completo: página dublada do Stripe -> webhook assinado -> volta pela success_url. */
export async function pagar(
  page: Page,
  request: APIRequestContext,
  opcoes: { rotuloDoBotao: string; totalCentavos: number },
): Promise<SessaoDoTeste> {
  const sessao = await irParaOStripe(page, opcoes.rotuloDoBotao)
  const resposta = await enviarWebhook(request, sessao, opcoes.totalCentavos)
  expect(resposta.status()).toBe(200)
  await page.goto(urlDeSucesso(sessao))
  return sessao
}
```

- [ ] **Passo 11.2: Escrever o E2E (vermelho).** Substitua `tests/e2e/checkout.spec.ts` inteiro pelo arquivo
  abaixo. Ele já traz os dois testes do passo 7.2 ("rota desconhecida" e o caso 10, "CORS desligado"), sem mudança:

```ts
import { expect, type APIResponse, type Page, type Request, test } from '@playwright/test'
import { enviarWebhook, irParaOStripe, pagar, urlDeSucesso } from './apoio/pagamento'

// mesma regex da régua F1 (cardapio.paridade.mjs L399): CPF com e sem máscara (casa também telefone de 11 dígitos)
const REGEX_CPF = /\d{3}\.?\d{3}\.?\d{3}-?\d{2}/
const TITULO_CHECKOUT = 'Quase lá — falta só a gente saber quem é você'
const ERRO_CPF = 'Esse CPF não confere. Dá uma olhadinha nos números?'
const CONFIRMAR = 'Confirmar pedido · R$ 105,00'
const TOTAL_CENTAVOS = 10500 // Margherita M (45) + Calabresa G (60), frete grátis
const TITULO_AGUARDANDO = 'Estamos confirmando seu pagamento'
const TITULO_NAO_ENCONTRADO = 'Não achamos esse pedido por aqui'
// Literais fictícios que NÃO podem aparecer em nenhuma URL (sem regex de CPF: o ref UUID e o id da sessão
// podem ter 11 dígitos seguidos).
const PROIBIDO_EM_URL = ['Ana', 'Exemplo', '11900000000', '90000-0000', '12345678909', '123.456.789-09', '456.789']

function coletarMensagens(page: Page): string[] {
  const mensagens: string[] = []
  page.on('console', (m) => mensagens.push(m.text()))
  page.on('pageerror', (e) => mensagens.push(String(e)))
  return mensagens
}

function coletarRequisicoes(page: Page): Request[] {
  const requisicoes: Request[] = []
  page.on('request', (r) => requisicoes.push(r))
  return requisicoes
}

function cartaoDaPizza(page: Page, nomePizza: string) {
  return page
    .locator('main div')
    .filter({ has: page.getByRole('heading', { name: nomePizza }) })
    .filter({ has: page.getByRole('button', { name: 'Adicionar', exact: true }) })
    .last()
}

async function adicionar(page: Page, nomePizza: string) {
  await cartaoDaPizza(page, nomePizza).getByRole('button', { name: 'Adicionar', exact: true }).click()
}

async function irAoCardapio(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Ver o cardápio' }).click()
  await expect(page.getByRole('heading', { name: 'Nossas pizzas' })).toBeVisible()
}

// Margherita M + Calabresa G (= EXEMPLO do mockup): subtotal R$ 105,00, frete grátis
async function irAoCheckoutComDoisItens(page: Page) {
  await irAoCardapio(page)
  await adicionar(page, 'Margherita da casa')
  await page.getByRole('button', { name: /^G/ }).nth(1).click() // Calabresa (2ª pizza) -> G
  await adicionar(page, 'Calabresa da Dona')
  await expect(page.getByRole('complementary').getByText('2 pizzas no carrinho')).toBeVisible()
  await page.getByRole('button', { name: 'Finalizar pedido' }).click()
  await expect(page.getByRole('heading', { name: TITULO_CHECKOUT })).toBeVisible()
}

async function preencherNomeETelefone(page: Page) {
  await page.getByLabel('Seu nome').fill('Ana Exemplo')
  await page.getByLabel('Telefone (com DDD)').pressSequentially('11900000000')
  await expect(page.getByLabel('Telefone (com DDD)')).toHaveValue('(11) 90000-0000')
}

function esperaUrlLimpa(page: Page) {
  const url = new URL(page.url())
  expect(url.pathname).toBe('/')
  expect(url.search).toBe('')
  expect(url.hash).toBe('')
}

test.describe('Checkout — Finalizar pedido com CPF na nota e pagamento', () => {
  // O dev server do modo e2e é um só e guarda os pedidos em memória: os testes deste arquivo rodam em série.
  test.describe.configure({ mode: 'serial' })

  test('com CPF, pago: erros, máscaras, confirmação mascarada e guardas de LGPD', async ({ page, request }) => {
    const mensagens = coletarMensagens(page)
    const requisicoes = coletarRequisicoes(page)
    await irAoCheckoutComDoisItens(page)

    const aside = page.getByRole('complementary')
    await expect(aside.getByText('Margherita da casa')).toBeVisible()
    await expect(aside.getByText('Calabresa da Dona')).toBeVisible()
    await expect(aside.getByText('Grátis', { exact: true })).toBeVisible()
    await expect(aside.getByText('R$ 105,00', { exact: true })).toHaveCount(2) // Subtotal e Total

    const confirmar = page.getByRole('button', { name: CONFIRMAR })
    await confirmar.click()
    await expect(page.getByText('Conta pra gente seu nome.')).toBeVisible()
    await expect(page.getByText('A gente precisa de um telefone com DDD.')).toBeVisible()

    await preencherNomeETelefone(page)
    await page.getByRole('checkbox', { name: 'Quero CPF na nota' }).click()
    const cpf = page.getByLabel('CPF', { exact: true })
    await cpf.pressSequentially('12345678900')
    await expect(cpf).toHaveValue('123.456.789-00')
    await expect(page.getByText(ERRO_CPF)).toBeVisible()
    await cpf.fill('')
    await cpf.pressSequentially('12345678909')
    await expect(page.getByText(ERRO_CPF)).toHaveCount(0)

    await pagar(page, request, { rotuloDoBotao: CONFIRMAR, totalCentavos: TOTAL_CENTAVOS })
    await expect(page.getByText('Sua pizza já vai pro forno!')).toBeVisible()
    // o servidor é compartilhado entre os testes: o número exato é coberto em tests/server/pedidos.test.ts
    await expect(page.getByText(/^Pedido #\d{4}$/)).toBeVisible()
    await expect(page.getByText('CPF na nota: ***.456.789-**', { exact: true })).toBeVisible()
    await expect(page.getByText('R$ 105,00', { exact: true })).toBeVisible()

    // LGPD
    esperaUrlLimpa(page)
    expect(mensagens.filter((m) => REGEX_CPF.test(m))).toEqual([])
    expect(mensagens.filter((m) => m.includes('Ana Exemplo') || m.includes('90000-0000'))).toEqual([])
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)
    const html = await page.content()
    expect(html).not.toMatch(REGEX_CPF)
    expect(html).not.toContain('Ana Exemplo')
    expect(html).not.toContain('90000-0000')

    // nenhuma URL de requisição carrega dado pessoal (crua e decodificada)
    expect(requisicoes.length).toBeGreaterThan(0)
    for (const requisicao of requisicoes) {
      const crua = requisicao.url()
      for (const texto of [crua, decodeURIComponent(crua)]) {
        for (const proibido of PROIBIDO_EM_URL) expect(texto, `URL com dado pessoal: ${requisicao.method()}`).not.toContain(proibido)
      }
    }
    // o corpo do POST /api/pedidos é o ÚNICO lugar por onde os dados saem do navegador
    const comDados = requisicoes.filter((r) => PROIBIDO_EM_URL.some((p) => (r.postData() ?? '').includes(p)))
    expect(comDados.map((r) => `${r.method()} ${new URL(r.url()).pathname}`)).toEqual(['POST /api/pedidos'])
    expect(requisicoes.some((r) => r.url().startsWith('https://checkout.stripe.com/'))).toBe(true) // só a página dublada

    await page.getByRole('button', { name: 'Voltar para o início' }).click() // P-2 -> A
    await expect(page.getByRole('heading', { name: 'Pizza artesanal, feita como em casa' })).toBeVisible()
  })

  test('sem CPF, pago: a confirmação não tem "CPF na nota"', async ({ page, request }) => {
    await irAoCheckoutComDoisItens(page)
    await preencherNomeETelefone(page)
    await pagar(page, request, { rotuloDoBotao: CONFIRMAR, totalCentavos: TOTAL_CENTAVOS })
    await expect(page.getByText(/^Pedido #\d{4}$/)).toBeVisible()
    await expect(page.getByText(/CPF na nota/)).toHaveCount(0)
  })

  test('webhook atrasado: "aguardando" sobrevive ao F5 e vira confirmação quando o webhook chega', async ({ page, request }) => {
    await irAoCheckoutComDoisItens(page)
    await preencherNomeETelefone(page)
    const sessao = await irParaOStripe(page, CONFIRMAR)
    await page.goto(urlDeSucesso(sessao)) // voltou ANTES de o webhook chegar
    await expect(page.getByRole('heading', { name: TITULO_AGUARDANDO })).toBeVisible()
    expect(new URL(page.url()).searchParams.get('session_id')).toBe(sessao.idSessao)

    await page.reload()
    await expect(page.getByRole('heading', { name: TITULO_AGUARDANDO })).toBeVisible()
    expect(new URL(page.url()).searchParams.get('session_id')).toBe(sessao.idSessao)

    expect((await enviarWebhook(request, sessao, TOTAL_CENTAVOS)).status()).toBe(200)
    await expect(page.getByText('Sua pizza já vai pro forno!')).toBeVisible({ timeout: 5000 }) // sem recarregar
    esperaUrlLimpa(page)
  })

  test('webhook forjado (assinado com outro segredo): 400 e o pedido continua aguardando', async ({ page, request }) => {
    await irAoCheckoutComDoisItens(page)
    await preencherNomeETelefone(page)
    const sessao = await irParaOStripe(page, CONFIRMAR)
    const resposta = await enviarWebhook(request, sessao, TOTAL_CENTAVOS, 'outro-segredo-ficticio')
    expect(resposta.status()).toBe(400)
    expect(await resposta.text()).toBe('{"erro":"assinatura_invalida"}')
    await page.goto(urlDeSucesso(sessao))
    await expect(page.getByRole('heading', { name: TITULO_AGUARDANDO })).toBeVisible()
    await expect(page.getByText('Sua pizza já vai pro forno!')).toHaveCount(0)
  })

  test('valor adulterado no navegador: o servidor ignora o preço enviado e cobra o do catálogo', async ({ page, request }) => {
    let adulterou = false
    await page.route('**/api/pedidos', async (rota) => {
      const corpo = rota.request().postDataJSON() as { itens: Array<Record<string, unknown>> }
      corpo.itens = corpo.itens.map((item) => ({ ...item, preco: 1 }))
      adulterou = true
      await rota.continue({ postData: JSON.stringify(corpo) })
    })
    await irAoCheckoutComDoisItens(page)
    await preencherNomeETelefone(page)
    // o webhook honesto, com o total do catálogo, ainda confirma: o registro do servidor vale R$ 105,00
    await pagar(page, request, { rotuloDoBotao: CONFIRMAR, totalCentavos: TOTAL_CENTAVOS })
    expect(adulterou).toBe(true)
    await expect(page.getByText('Sua pizza já vai pro forno!')).toBeVisible()
    await expect(page.getByText('R$ 105,00', { exact: true })).toBeVisible()
  })

  test('cancelado: volta ao Checkout com o carrinho e o formulário vazio', async ({ page }) => {
    await irAoCheckoutComDoisItens(page)
    await preencherNomeETelefone(page)
    const sessao = await irParaOStripe(page, CONFIRMAR)
    expect(sessao.urlCancelado).toMatch(/^http:\/\/localhost:3102\/\?pagamento=cancelado&ref=[0-9a-f-]{36}$/)
    await page.goto(sessao.urlCancelado) // o botão de voltar da página do Stripe leva à cancel_url
    await expect(page.getByRole('heading', { name: TITULO_CHECKOUT })).toBeVisible()
    const aside = page.getByRole('complementary')
    await expect(aside.getByText('Margherita da casa')).toBeVisible()
    await expect(aside.getByText('Calabresa da Dona')).toBeVisible()
    await expect(page.getByLabel('Seu nome')).toHaveValue('')
    await expect(page.getByLabel('Telefone (com DDD)')).toHaveValue('')
    esperaUrlLimpa(page)
  })

  test('sessão desconhecida na volta: "pedido não encontrado"', async ({ page }) => {
    await page.goto('/?pagamento=sucesso&session_id=cs_test_inexistente')
    await expect(page.getByRole('heading', { name: TITULO_NAO_ENCONTRADO })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Voltar para o início' })).toBeVisible()
    esperaUrlLimpa(page)
  })

  test('rota desconhecida sob /api responde JSON 404, não o HTML do app (cobre o plugin)', async ({ request }) => {
    const resposta = await request.get('/api/nada')
    expect(resposta.status()).toBe(404)
    expect(resposta.headers()['content-type']).toBe('application/json; charset=utf-8')
    expect(await resposta.text()).toBe('{"erro":"rota_nao_encontrada"}')
  })

  test('CORS desligado no servidor real: preflight, GET da API e o app saem sem cabeçalho CORS (PL-1)', async ({ request }) => {
    const outraPorta = { Origin: 'http://localhost:5173' }
    const cabecalhosCors = (resposta: APIResponse) =>
      Object.keys(resposta.headers()).filter((nome) => nome.startsWith('access-control-'))

    // preflight de outra porta de localhost: tem de cair no 404 do plugin, não no 204 do CORS do Vite
    const preflight = await request.fetch('/api/pedidos', {
      method: 'OPTIONS',
      headers: { ...outraPorta, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
    })
    expect(preflight.status()).toBe(404)
    expect(await preflight.text()).toBe('{"erro":"rota_nao_encontrada"}')
    expect(preflight.headers()['access-control-allow-origin']).toBeUndefined()
    expect(preflight.headers()['access-control-allow-methods']).toBeUndefined()
    expect(cabecalhosCors(preflight)).toEqual([])

    // GET de sessão desconhecida
    const desconhecida = await request.get('/api/pedidos/confirmacao?session_id=cs_test_inexistente', { headers: outraPorta })
    expect(desconhecida.status()).toBe(404)
    expect(cabecalhosCors(desconhecida)).toEqual([])

    // GET do session_id de um pedido criado neste teste
    const criacao = await request.post('/api/pedidos', {
      data: {
        itens: [{ key: 'margherita-M', qty: 1 }],
        cliente: { nome: 'Ana Exemplo', telefone: '(11) 90000-0000', querCPF: false, cpf: '' },
      },
    })
    expect(criacao.status()).toBe(201)
    const { url } = (await criacao.json()) as { url: string }
    const idSessao = new URL(url).pathname.split('/').pop() ?? ''
    expect(idSessao).toMatch(/^cs_test_e2e_\d+$/)
    const doPedido = await request.get(`/api/pedidos/confirmacao?session_id=${idSessao}`, { headers: outraPorta })
    expect(doPedido.status()).toBe(200)
    expect(await doPedido.text()).toBe('{"estado":"aguardando_pagamento"}')
    expect(cabecalhosCors(doPedido)).toEqual([])

    // o próprio app
    const app = await request.get('/', { headers: outraPorta })
    expect(app.status()).toBe(200)
    expect(app.headers()['content-type']).toContain('text/html')
    expect(cabecalhosCors(app)).toEqual([])
  })

  test('"← Voltar ao cardápio" e "Alterar pedido" voltam ao Cardápio com o carrinho', async ({ page }) => {
    await irAoCheckoutComDoisItens(page)
    await page.getByRole('button', { name: '← Voltar ao cardápio' }).click()
    await expect(page.getByRole('complementary').getByText('2 pizzas no carrinho')).toBeVisible()

    await page.getByRole('button', { name: 'Finalizar pedido' }).click()
    await expect(page.getByRole('heading', { name: TITULO_CHECKOUT })).toBeVisible()
    await page.getByRole('button', { name: 'Alterar pedido' }).click()
    await expect(page.getByRole('complementary').getByText('2 pizzas no carrinho')).toBeVisible()
  })

  test('carrinho vazio: não há "Finalizar pedido"', async ({ page }) => {
    await irAoCardapio(page)
    await expect(page.getByRole('button', { name: 'Finalizar pedido' })).toHaveCount(0)
  })
})
```

- [ ] **Passo 11.3: Confirmar o vermelho.** Rode `npx tsc -b` (esperado: exit 0; o helper compila) e
  `npx playwright test tests/e2e/checkout.spec.ts`.
  Esperado: **1 failed**, no primeiro teste ("com CPF, pago..."), por tempo esgotado em `page.waitForURL` dentro de
  `irParaOStripe`: o `App` de hoje confirma o pedido localmente e o navegador nunca vai para
  `checkout.stripe.com`. Como o `describe` é serial, os outros 10 aparecem como "did not run". Leva cerca de 30 s.
- [ ] **Passo 11.4: Checkpoint.** Registre `tests/e2e/apoio/pagamento.ts` e `tests/e2e/checkout.spec.ts`. O verde
  vem no passo 12.6. **Até lá o E2E do checkout fica vermelho de propósito**; `npm test` e `npx tsc -b` seguem
  verdes.

---

### Task 12: Checkout "enviando"/erro e `App` com redirecionamento e retorno (T7, parte 3; PG-3, PG-5 e PG-6 → A)

**Files:**
- Modify: `src/components/checkout/FormularioCliente.tsx`, `src/components/checkout/CheckoutPage.tsx`, `src/App.tsx`
- Test: `tests/unit/components/checkout/CheckoutPage.test.tsx` (acréscimos), `tests/unit/App.test.tsx` (arquivo inteiro)

**Interfaces:**
- Consumes: Task 8 (`ServicosPagamento`, `servicosPagamento`, `ResultadoConfirmacao`), Task 9 (`Button disabled`),
  Task 10 (`AvisoPagamento`).
- Produces:
  ```ts
  // FormularioCliente: props novas
  enviando: boolean
  erroEnvio: boolean
  // CheckoutPage
  onConfirmar: (dados: DadosCliente) => Promise<void>
  // App
  export interface AppProps { servicos?: ServicosPagamento }
  ```

Saem do `App`: `ultimoNumeroPedido`, `proximoNumeroPedido`, `montarPedido` e `resumirConfirmacao` (passam ao
servidor, PG-2 → A). Saem de `App.test.tsx` os testes que dependiam do número gerado no navegador ("2º pedido é
#1235" e a confirmação local): a sequência está coberta em `tests/server/pedidos.test.ts`.

**L-1, saída do Checkout com a criação do pedido em voo.** Texto normativo, copiado por script da spec vigente
(Front > "Sair do Checkout com a criação do pedido em voo"):

> Se o cliente sair da tela de Checkout ('← Voltar ao cardápio', 'Alterar pedido' ou o header) com a
> criação do pedido em voo, a resposta é ignorada: não há redirecionamento nem alerta. O pedido criado
> no servidor fica sem pagamento e é descartado no prazo normal.

No código: o `App` guarda a identidade da tentativa num `useRef` com contador; `voltarAoCardapio` (o `onVoltar`
do `CheckoutPage`, usado por "← Voltar ao cardápio" e por "Alterar pedido") e `irParaHome` (header) a invalidam;
depois do `await` de `criarPedido`, `handleConfirmar` só redireciona, e só propaga a rejeição, se a tentativa
ainda for a atual.

Copy literal (aprovada pelo PO; não redigitar):

| Estado | Título | Texto |
|---|---|---|
| Erro ao criar a sessão (alerta) | — | "Não deu pra abrir o pagamento agora. Tenta de novo daqui a pouquinho?" |
| Aguardando (PG-3) | "Estamos confirmando seu pagamento" | "Costuma levar só alguns segundos. Pode deixar esta página aberta." |
| Não encontrado (PG-3) | "Não achamos esse pedido por aqui" | "Se você já pagou, chama a gente que a gente resolve. Volta pro início pra pedir de novo." |
| Tempo esgotado (PG-6) | "Ainda não deu pra confirmar seu pagamento" | "Atualiza a página pra gente checar de novo. Se você já pagou, chama a gente que a gente resolve." |

- [ ] **Passo 12.1: `CheckoutPage.test.tsx` (vermelho).** Em `tests/unit/components/checkout/CheckoutPage.test.tsx`:
  - L1: o import passa a `import { act, fireEvent, render, screen, within } from '@testing-library/react'`;
  - depois do import de `ItemCarrinho` (L7), acrescente
    `import type { DadosCliente } from '../../../../src/domain/cliente'`;
  - na guarda que já existe (`describe('CheckoutPage — LGPD (guarda)', …)`), a serialização dos argumentos deixa
    de ser cega a objeto. Troque
    `const argumentos = espioes.flatMap((e) => e.mock.calls.flat().map((a) => String(a)))` por
    `const argumentos = espioes.flatMap((e) => e.mock.calls.flat().map(textoDoArgumento))` e, logo abaixo do
    `for (const a of argumentos) {`, acrescente a linha `expect(a).not.toContain('11900000000')`. Motivo:
    `String({ ... })` dá `"[object Object]"`, e um `console.info(dados)` passava pela guarda; `JSON.stringify` de
    um `Error` dá `{}`, e um `console.info(new Error(dados.telefone))` também passava. `textoDoArgumento` junta as
    duas formas (PL-21). `textoDoArgumento` vem no bloco abaixo (declaração de função: pode ser usada antes);
  - no fim do arquivo, acrescente o bloco abaixo. Os demais testes existentes não mudam (o `vi.fn()` que eles
    passam em `onConfirmar` continua servindo: `await` de `undefined` resolve).

```tsx
const ALERTA_ENVIO = 'Não deu pra abrir o pagamento agora. Tenta de novo daqui a pouquinho?'

/**
 * Texto de um argumento de console, pelas DUAS formas, concatenadas: `String(a)` enxerga `Error` (cujo JSON é
 * "{}") e `JSON.stringify(a)` enxerga objeto comum (cujo `String` é "[object Object]").
 */
function textoDoArgumento(argumento: unknown): string {
  return `${String(argumento)} ${JSON.stringify(argumento) ?? ''}`
}

function promessaControlada() {
  let resolver!: () => void
  let rejeitar!: (erro: Error) => void
  const promessa = new Promise<void>((resolve, reject) => {
    resolver = resolve
    rejeitar = reject
  })
  return { promessa, resolver, rejeitar }
}

async function preencherValido(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Seu nome'), 'Ana Exemplo')
  await user.type(screen.getByLabelText('Telefone (com DDD)'), '11900000000')
}

function renderEnvio(onConfirmar: (dados: DadosCliente) => Promise<void>) {
  const user = userEvent.setup()
  render(<CheckoutPage carrinho={[margheritaM]} onVoltar={vi.fn()} onConfirmar={onConfirmar} />)
  return user
}

describe('CheckoutPage — envio para o pagamento (PG-3, PG-5)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('enquanto envia: botão desabilitado com o MESMO rótulo; um 2º clique não envia de novo', async () => {
    const envio = promessaControlada()
    const onConfirmar = vi.fn(() => envio.promessa)
    const user = renderEnvio(onConfirmar)
    await preencherValido(user)
    expect(confirmar()).toBeEnabled()
    await user.click(confirmar())
    expect(confirmar()).toBeDisabled() // o nome acessível continua "Confirmar pedido · R$ 57,00"
    expect(confirmar()).toHaveStyle({ background: 'var(--surface-inset)', color: 'var(--text-muted)' })
    await user.click(confirmar())
    fireEvent.click(confirmar())
    expect(onConfirmar).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('envio aceito: o botão continua desabilitado (a página está saindo) e não há alerta', async () => {
    const envio = promessaControlada()
    const user = renderEnvio(() => envio.promessa)
    await preencherValido(user)
    await user.click(confirmar())
    await act(async () => {
      envio.resolver()
    })
    expect(confirmar()).toBeDisabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('envio rejeitado: botão habilitado e alerta com a copy de PG-3, logo abaixo do botão, só com tokens', async () => {
    const envio = promessaControlada()
    const user = renderEnvio(() => envio.promessa)
    await preencherValido(user)
    await user.click(confirmar())
    await act(async () => {
      envio.rejeitar(new Error('Falha no pagamento'))
    })
    expect(confirmar()).toBeEnabled()
    const alerta = screen.getByRole('alert')
    expect(alerta).toHaveTextContent(ALERTA_ENVIO)
    expect(alerta.textContent).toBe(ALERTA_ENVIO)
    expect(alerta.tagName).toBe('P')
    expect(alerta.previousElementSibling).toBe(confirmar())
    expect(alerta.parentElement?.getAttribute('style')).toContain('grid-column: 1 / -1')
    expect(alerta).toHaveStyle({
      fontSize: 'var(--fs-caption)',
      fontWeight: 'var(--fw-bold)',
      lineHeight: 'var(--lh-body)',
      color: 'var(--danger)',
    })
    expect(alerta.getAttribute('style')).toContain('margin: var(--sp-2) 0 0')
  })

  it('novo clique depois do erro limpa o alerta e envia de novo', async () => {
    const segundo = promessaControlada()
    const onConfirmar = vi
      .fn<(dados: DadosCliente) => Promise<void>>()
      .mockRejectedValueOnce(new Error('Falha no pagamento'))
      .mockReturnValueOnce(segundo.promessa)
    const user = renderEnvio(onConfirmar)
    await preencherValido(user)
    await user.click(confirmar())
    expect(await screen.findByRole('alert')).toHaveTextContent(ALERTA_ENVIO)
    await user.click(confirmar())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(confirmar()).toBeDisabled()
    expect(onConfirmar).toHaveBeenCalledTimes(2)
  })

  it('com erro de validação nada é enviado e o botão segue habilitado', async () => {
    const onConfirmar = vi.fn(async () => {})
    const user = renderEnvio(onConfirmar)
    await user.click(confirmar())
    expect(onConfirmar).not.toHaveBeenCalled()
    expect(confirmar()).toBeEnabled()
  })

  it('pageshow com persisted=true (volta pelo histórico) reabilita o botão; persisted=false não', async () => {
    const envio = promessaControlada()
    const user = renderEnvio(() => envio.promessa)
    await preencherValido(user)
    await user.click(confirmar())
    expect(confirmar()).toBeDisabled()
    act(() => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }))
    })
    expect(confirmar()).toBeDisabled()
    act(() => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    })
    expect(confirmar()).toBeEnabled()
  })

  it('LGPD: com o envio rejeitado, nenhum console e nada na tela fora dos campos traz dado pessoal', async () => {
    const metodos = ['log', 'info', 'warn', 'error', 'debug'] as const
    const espioes = metodos.map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    const user = renderEnvio(() => Promise.reject(new Error('Falha no pagamento')))
    await preencherValido(user)
    await user.click(caixaCPF())
    await user.type(screen.getByLabelText('CPF'), '12345678909')
    await user.click(confirmar('R$ 57,00'))
    const alerta = await screen.findByRole('alert')
    const argumentos = espioes.flatMap((e) => e.mock.calls.flat().map(textoDoArgumento))
    for (const texto of [...argumentos, alerta.textContent ?? '']) {
      for (const dado of ['12345678909', '123.456.789-09', 'Ana Exemplo', '90000-0000', '11900000000']) {
        expect(texto).not.toContain(dado)
      }
    }
  })
})
```

- [ ] **Passo 12.2: `App.test.tsx` (vermelho).** Substitua `tests/unit/App.test.tsx` inteiro por:

```tsx
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import type { ItemCarrinho } from '../../src/domain/carrinho'
import type { ResumoConfirmacao } from '../../src/domain/pedido'
import type { ResultadoConfirmacao, RetornoPagamento, ServicosPagamento } from '../../src/servicos/pagamento'

const URL_STRIPE = 'https://checkout.stripe.com/c/pay/cs_test_abc'
const SUCESSO: RetornoPagamento = { tipo: 'sucesso', idSessao: 'cs_test_abc' }
const CANCELADO: RetornoPagamento = { tipo: 'cancelado', ref: '00000000-0000-4000-8000-000000000001' }
const margheritaM: ItemCarrinho = { key: 'margherita-M', nome: 'Margherita da casa', tam: 'M', preco: 45, qty: 1 }
const CONFIRMACAO: ResumoConfirmacao = { numero: 1234, itens: [margheritaM], total: 57, cpfMascarado: null }
const PAGO: ResultadoConfirmacao = { estado: 'pago', confirmacao: CONFIRMACAO }
const AGUARDANDO: ResultadoConfirmacao = { estado: 'aguardando_pagamento' }

const TITULO_HOME = 'Pizza artesanal, feita como em casa'
const TITULO_CHECKOUT = 'Quase lá — falta só a gente saber quem é você'
const TITULO_CONFIRMADO = 'Sua pizza já vai pro forno!'
const TITULO_AGUARDANDO = 'Estamos confirmando seu pagamento'
const TEXTO_AGUARDANDO = 'Costuma levar só alguns segundos. Pode deixar esta página aberta.'
const TITULO_NAO_ENCONTRADO = 'Não achamos esse pedido por aqui'
const TEXTO_NAO_ENCONTRADO = 'Se você já pagou, chama a gente que a gente resolve. Volta pro início pra pedir de novo.'
const TITULO_TEMPO_ESGOTADO = 'Ainda não deu pra confirmar seu pagamento'
const TEXTO_TEMPO_ESGOTADO =
  'Atualiza a página pra gente checar de novo. Se você já pagou, chama a gente que a gente resolve.'
const ALERTA_ENVIO = 'Não deu pra abrir o pagamento agora. Tenta de novo daqui a pouquinho?'

/**
 * Dublês dos serviços. `lerRetorno`/`limparUrl` simulam a URL de verdade: o retorno existe enquanto
 * `limparUrl` não foi chamada e some depois.
 */
function criarServicos(retorno: RetornoPagamento | null = null) {
  let naUrl = retorno
  return {
    criarPedido: vi.fn<ServicosPagamento['criarPedido']>(async () => ({ url: URL_STRIPE })),
    consultarConfirmacao: vi.fn<ServicosPagamento['consultarConfirmacao']>(async () => AGUARDANDO),
    recuperarCarrinho: vi.fn<ServicosPagamento['recuperarCarrinho']>(async () => null),
    redirecionar: vi.fn<ServicosPagamento['redirecionar']>(),
    lerRetorno: vi.fn<ServicosPagamento['lerRetorno']>(() => naUrl),
    limparUrl: vi.fn<ServicosPagamento['limparUrl']>(() => {
      naUrl = null
    }),
  }
}

function renderApp(retorno: RetornoPagamento | null = null, servicos = criarServicos(retorno)) {
  const user = userEvent.setup()
  const utils = render(<App servicos={servicos} />)
  return { user, servicos, ...utils }
}

function promessaControlada<T>() {
  let resolver!: (valor: T) => void
  let rejeitar!: (erro: Error) => void
  const promessa = new Promise<T>((resolve, reject) => {
    resolver = resolve
    rejeitar = reject
  })
  return { promessa, resolver, rejeitar }
}

/** Deixa as promessas pendentes assentarem (e, com relógio falso, avança `ms`). */
async function avancar(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const titulo = (nome: string) => screen.getByRole('heading', { level: 1, name: nome })
const semTitulo = (nome: string) => expect(screen.queryByRole('heading', { name: nome })).not.toBeInTheDocument()
const wordmark = () => screen.getByRole('button', { name: 'Pizzaria Dona Massa' })

afterEach(() => {
  vi.useRealTimers()
})

describe('App — navegação e carrinho', () => {
  it('sem retorno de pagamento: abre na Home e não consulta nada', () => {
    const { servicos } = renderApp()
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    expect(servicos.consultarConfirmacao).not.toHaveBeenCalled()
    expect(servicos.recuperarCarrinho).not.toHaveBeenCalled()
    expect(servicos.limparUrl).not.toHaveBeenCalled()
  })

  it('navega para o Cardápio ao clicar em um CTA da Home', async () => {
    const { user } = renderApp()
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    expect(screen.getByRole('heading', { name: 'Nossas pizzas' })).toBeInTheDocument()
    semTitulo(TITULO_HOME)
  })

  it('volta para a Home ao clicar no título da marca na tela de Cardápio', async () => {
    const { user } = renderApp()
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    await user.click(wordmark())
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    semTitulo('Nossas pizzas')
  })

  async function irAoCardapioEAdicionarMargherita(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    await user.click(screen.getAllByRole('button', { name: /Adicionar/ })[0]) // Margherita M = R$ 45
  }

  async function preencherEConfirmar(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Finalizar pedido' }))
    expect(titulo(TITULO_CHECKOUT)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Seu nome'), 'Ana Exemplo')
    await user.type(screen.getByLabelText('Telefone (com DDD)'), '11900000000')
    await user.click(screen.getByRole('button', { name: 'Confirmar pedido · R$ 57,00' }))
  }

  it('o carrinho sobrevive à ida e volta Home <-> Cardápio (P-6)', async () => {
    const { user } = renderApp()
    await irAoCardapioEAdicionarMargherita(user)
    await user.click(wordmark())
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    expect(screen.getByText('1 pizza no carrinho')).toBeInTheDocument()
  })

  it('"← Voltar ao cardápio" preserva o carrinho', async () => {
    const { user } = renderApp()
    await irAoCardapioEAdicionarMargherita(user)
    await user.click(screen.getByRole('button', { name: 'Finalizar pedido' }))
    await user.click(screen.getByRole('button', { name: '← Voltar ao cardápio' }))
    expect(screen.getByRole('heading', { name: 'Nossas pizzas' })).toBeInTheDocument()
    expect(screen.getByText('1 pizza no carrinho')).toBeInTheDocument()
  })

  it('FR-2: wordmark no checkout -> Home -> Cardápio preserva o carrinho (P-6)', async () => {
    const { user } = renderApp()
    await irAoCardapioEAdicionarMargherita(user)
    await user.click(screen.getByRole('button', { name: 'Finalizar pedido' }))
    await user.click(wordmark())
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    expect(screen.getByText('1 pizza no carrinho')).toBeInTheDocument()
  })

  it('confirmar: cria o pedido só com key/qty + dados do cliente e redireciona; NÃO mostra "Pedido confirmado"', async () => {
    const { user, servicos } = renderApp()
    await irAoCardapioEAdicionarMargherita(user)
    await preencherEConfirmar(user)
    expect(servicos.criarPedido).toHaveBeenCalledTimes(1)
    expect(servicos.criarPedido).toHaveBeenCalledWith([{ key: 'margherita-M', qty: 1 }], {
      nome: 'Ana Exemplo',
      telefone: '(11) 90000-0000',
      querCPF: false,
      cpf: '',
    })
    expect(servicos.redirecionar).toHaveBeenCalledTimes(1)
    expect(servicos.redirecionar).toHaveBeenCalledWith(URL_STRIPE)
    semTitulo(TITULO_CONFIRMADO)
    // a tela não muda e o carrinho não esvazia: o navegador está saindo para o Stripe
    expect(titulo(TITULO_CHECKOUT)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmar pedido · R$ 57,00' })).toBeDisabled()
    expect(within(screen.getByRole('complementary')).getByText('Margherita da casa')).toBeInTheDocument()
  })

  it('criarPedido rejeita: continua no Checkout com o alerta, sem redirecionar, e o carrinho fica intacto', async () => {
    const servicos = criarServicos()
    servicos.criarPedido.mockRejectedValueOnce(new Error('Falha no pagamento'))
    const { user } = renderApp(null, servicos)
    await irAoCardapioEAdicionarMargherita(user)
    await preencherEConfirmar(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(ALERTA_ENVIO)
    expect(servicos.redirecionar).not.toHaveBeenCalled()
    expect(titulo(TITULO_CHECKOUT)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmar pedido · R$ 57,00' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: '← Voltar ao cardápio' }))
    expect(screen.getByText('1 pizza no carrinho')).toBeInTheDocument()
  })

  // L-1: saída do Checkout com a criação do pedido em voo. [rótulo do teste, botão de saída, título da tela de destino]
  const SAIDAS_DO_CHECKOUT = [
    ['"← Voltar ao cardápio"', '← Voltar ao cardápio', 'Nossas pizzas'],
    ['"Alterar pedido"', 'Alterar pedido', 'Nossas pizzas'],
    ['o wordmark do header', 'Pizzaria Dona Massa', TITULO_HOME],
  ] as const

  async function sairComACriacaoEmVoo(botaoDeSaida: string) {
    const emVoo = promessaControlada<{ url: string }>()
    const servicos = criarServicos()
    servicos.criarPedido.mockReturnValueOnce(emVoo.promessa)
    const { user } = renderApp(null, servicos)
    await irAoCardapioEAdicionarMargherita(user)
    await preencherEConfirmar(user)
    expect(servicos.criarPedido).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: botaoDeSaida }))
    return { emVoo, servicos, user }
  }

  async function esperaCarrinhoIntacto(user: ReturnType<typeof userEvent.setup>, tituloDoDestino: string) {
    expect(screen.getByRole('heading', { name: tituloDoDestino })).toBeInTheDocument()
    semTitulo(TITULO_CHECKOUT)
    semTitulo(TITULO_CONFIRMADO)
    if (tituloDoDestino === TITULO_HOME) await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    expect(screen.getByText('1 pizza no carrinho')).toBeInTheDocument()
  }

  it.each(SAIDAS_DO_CHECKOUT)(
    'L-1: sair por %s e a criação RESOLVER depois -> não redireciona e a tela não muda',
    async (_rotulo, botaoDeSaida, tituloDoDestino) => {
      const { emVoo, servicos, user } = await sairComACriacaoEmVoo(botaoDeSaida)
      await act(async () => {
        emVoo.resolver({ url: URL_STRIPE })
      })
      expect(servicos.redirecionar).not.toHaveBeenCalled()
      await esperaCarrinhoIntacto(user, tituloDoDestino)
    },
  )

  it.each(SAIDAS_DO_CHECKOUT)(
    'L-1: sair por %s e a criação REJEITAR depois -> nenhum alerta (e nenhuma rejeição não tratada)',
    async (_rotulo, botaoDeSaida, tituloDoDestino) => {
      const { emVoo, servicos, user } = await sairComACriacaoEmVoo(botaoDeSaida)
      // Se o App deixasse a rejeição escapar, o Vitest acusaria "Unhandled Rejection" e a execução falharia.
      await act(async () => {
        emVoo.rejeitar(new Error('Falha no pagamento'))
      })
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(servicos.redirecionar).not.toHaveBeenCalled()
      await esperaCarrinhoIntacto(user, tituloDoDestino)
    },
  )

  it('L-1: voltar ao Checkout e confirmar de novo é uma tentativa nova -> redireciona UMA vez', async () => {
    const { emVoo, servicos, user } = await sairComACriacaoEmVoo('← Voltar ao cardápio')
    await preencherEConfirmar(user) // segunda tentativa, com a primeira ainda em voo
    expect(servicos.criarPedido).toHaveBeenCalledTimes(2)
    expect(servicos.redirecionar).toHaveBeenCalledTimes(1)
    expect(servicos.redirecionar).toHaveBeenCalledWith(URL_STRIPE)
    await act(async () => {
      emVoo.resolver({ url: 'https://checkout.stripe.com/c/pay/cs_test_da_tentativa_abandonada' })
    })
    expect(servicos.redirecionar).toHaveBeenCalledTimes(1) // a resposta da tentativa abandonada segue ignorada
  })

  it('L-1: sem sair do Checkout, a rejeição continua virando alerta', async () => {
    const emVoo = promessaControlada<{ url: string }>()
    const servicos = criarServicos()
    servicos.criarPedido.mockReturnValueOnce(emVoo.promessa)
    const { user } = renderApp(null, servicos)
    await irAoCardapioEAdicionarMargherita(user)
    await preencherEConfirmar(user)
    await act(async () => {
      emVoo.rejeitar(new Error('Falha no pagamento'))
    })
    expect(screen.getByRole('alert')).toHaveTextContent(ALERTA_ENVIO)
    expect(servicos.redirecionar).not.toHaveBeenCalled()
  })
})

describe('App — retorno do pagamento sob <StrictMode> (achado 1)', () => {
  function renderEstrito(servicos: ReturnType<typeof criarServicos>) {
    render(
      <StrictMode>
        <App servicos={servicos} />
      </StrictMode>,
    )
  }

  it('sucesso + pago -> "Pedido confirmado" com o número', async () => {
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockResolvedValue(PAGO)
    renderEstrito(servicos)
    expect(await screen.findByRole('heading', { level: 1, name: TITULO_CONFIRMADO })).toBeInTheDocument()
    expect(screen.getByText('Pedido #1234')).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalled()
  })

  it('cancelado com itens -> Checkout com o item no aside', async () => {
    const servicos = criarServicos(CANCELADO)
    servicos.recuperarCarrinho.mockResolvedValue([margheritaM])
    renderEstrito(servicos)
    expect(await screen.findByRole('heading', { level: 1, name: TITULO_CHECKOUT })).toBeInTheDocument()
    expect(within(screen.getByRole('complementary')).getByText('Margherita da casa')).toBeInTheDocument()
  })

  it('sucesso + aguardando -> aviso "aguardando", sem limpar a URL', async () => {
    const servicos = criarServicos(SUCESSO)
    renderEstrito(servicos)
    expect(await screen.findByRole('heading', { level: 1, name: TITULO_AGUARDANDO })).toBeInTheDocument()
    expect(servicos.limparUrl).not.toHaveBeenCalled()
  })
})

describe('App — retorno com sucesso', () => {
  it('enquanto a 1ª consulta não volta: só o header, sem aviso, e a URL não é limpa', async () => {
    const consulta = promessaControlada<ResultadoConfirmacao>()
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockReturnValueOnce(consulta.promessa)
    renderApp(SUCESSO, servicos)
    expect(wordmark()).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByRole('main')).not.toBeInTheDocument()
    expect(servicos.consultarConfirmacao).toHaveBeenCalledWith('cs_test_abc')
    expect(servicos.limparUrl).not.toHaveBeenCalled()

    await act(async () => {
      consulta.resolver(PAGO)
    })
    expect(titulo(TITULO_CONFIRMADO)).toBeInTheDocument()
    expect(screen.getByText('Pedido #1234')).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1) // só DEPOIS de a consulta resolver
    expect(document.body.textContent).not.toContain('Ana Exemplo')
    expect(document.body.textContent).not.toContain('90000-0000')
  })

  it('pago -> "Voltar para o início" -> Home; o Cardápio está vazio', async () => {
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockResolvedValue(PAGO)
    const { user } = renderApp(SUCESSO, servicos)
    expect(await screen.findByRole('heading', { level: 1, name: TITULO_CONFIRMADO })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Voltar para o início' }))
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    expect(screen.getByText('Nenhuma pizza ainda')).toBeInTheDocument()
  })

  it('aguardando duas vezes e depois pago: uma consulta a cada 2 s; a URL só é limpa na confirmação', async () => {
    vi.useFakeTimers()
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockResolvedValueOnce(AGUARDANDO).mockResolvedValueOnce(AGUARDANDO).mockResolvedValueOnce(PAGO)
    renderApp(SUCESSO, servicos)
    await avancar()
    expect(titulo(TITULO_AGUARDANDO)).toBeInTheDocument()
    expect(screen.getByText(TEXTO_AGUARDANDO)).toBeInTheDocument()
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(1)
    await avancar(1999)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(1)
    await avancar(1)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(2)
    expect(titulo(TITULO_AGUARDANDO)).toBeInTheDocument()
    expect(servicos.limparUrl).not.toHaveBeenCalled()
    await avancar(2000)
    expect(titulo(TITULO_CONFIRMADO)).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1)
    await avancar(60_000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(3)
  })

  it('falha transitória (achado 7a): duas rejeições mostram "aguardando", nunca "não encontrado"; depois confirma', async () => {
    vi.useFakeTimers()
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao
      .mockRejectedValueOnce(new Error('Falha no pagamento'))
      .mockRejectedValueOnce(new Error('Falha no pagamento'))
      .mockResolvedValueOnce(PAGO)
    renderApp(SUCESSO, servicos)
    await avancar()
    expect(titulo(TITULO_AGUARDANDO)).toBeInTheDocument()
    semTitulo(TITULO_NAO_ENCONTRADO)
    await avancar(2000)
    expect(titulo(TITULO_AGUARDANDO)).toBeInTheDocument()
    semTitulo(TITULO_NAO_ENCONTRADO)
    expect(servicos.limparUrl).not.toHaveBeenCalled()
    await avancar(2000)
    expect(titulo(TITULO_CONFIRMADO)).toBeInTheDocument()
  })

  it.each([
    ['30 respostas "aguardando"', () => Promise.resolve(AGUARDANDO)],
    ['30 rejeições seguidas', () => Promise.reject(new Error('Falha no pagamento'))],
  ])('tempo esgotado (achado 7b) com %s: não há 31ª consulta, copy de PG-6, URL mantida', async (_nome, resposta) => {
    vi.useFakeTimers()
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockImplementation(resposta)
    renderApp(SUCESSO, servicos)
    await avancar()
    await avancar(28 * 2000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(29)
    expect(titulo(TITULO_AGUARDANDO)).toBeInTheDocument()
    await avancar(2000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(30)
    expect(titulo(TITULO_TEMPO_ESGOTADO)).toBeInTheDocument()
    expect(screen.getByText(TEXTO_TEMPO_ESGOTADO)).toBeInTheDocument()
    await avancar(120_000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(30)
    expect(servicos.limparUrl).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Voltar para o início' }))
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1)
  })

  it('não encontrado: copy de PG-3, URL limpa, sem nova consulta; "Voltar para o início" -> Home', async () => {
    vi.useFakeTimers()
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockResolvedValue({ estado: 'nao_encontrado' })
    renderApp(SUCESSO, servicos)
    await avancar()
    expect(titulo(TITULO_NAO_ENCONTRADO)).toBeInTheDocument()
    expect(screen.getByText(TEXTO_NAO_ENCONTRADO)).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1)
    await avancar(60_000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Voltar para o início' }))
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
  })

  it('desmontar durante a espera cancela o temporizador: nenhuma consulta nova', async () => {
    vi.useFakeTimers()
    const { servicos, unmount } = renderApp(SUCESSO)
    await avancar()
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(1)
    unmount()
    await avancar(60_000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(1)
  })
})

describe('App — sair da tela de retorno encerra a consulta (achado 17)', () => {
  it('wordmark durante "aguardando": Home, URL limpa, nenhuma consulta nova, e um "pago" tardio não tira da Home', async () => {
    vi.useFakeTimers()
    const { servicos } = renderApp(SUCESSO)
    await avancar()
    expect(titulo(TITULO_AGUARDANDO)).toBeInTheDocument()
    fireEvent.click(wordmark())
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1)
    servicos.consultarConfirmacao.mockResolvedValue(PAGO)
    await avancar(60_000)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    semTitulo(TITULO_CONFIRMADO)
  })

  it('consulta em voo que resolve "pago" DEPOIS da saída é ignorada', async () => {
    vi.useFakeTimers()
    const emVoo = promessaControlada<ResultadoConfirmacao>()
    const servicos = criarServicos(SUCESSO)
    servicos.consultarConfirmacao.mockResolvedValueOnce(AGUARDANDO).mockReturnValueOnce(emVoo.promessa)
    renderApp(SUCESSO, servicos)
    await avancar()
    await avancar(2000) // a 2ª consulta saiu e está pendente
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(2)
    fireEvent.click(wordmark())
    await act(async () => {
      emVoo.resolver(PAGO)
    })
    await avancar(60_000)
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    semTitulo(TITULO_CONFIRMADO)
    expect(servicos.consultarConfirmacao).toHaveBeenCalledTimes(2)
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1) // só a da saída
  })

  it('cancelado: recuperarCarrinho que resolve depois da saída é ignorado (Home, carrinho vazio)', async () => {
    const emVoo = promessaControlada<ItemCarrinho[] | null>()
    const servicos = criarServicos(CANCELADO)
    servicos.recuperarCarrinho.mockReturnValueOnce(emVoo.promessa)
    const { user } = renderApp(CANCELADO, servicos)
    await user.click(wordmark())
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    await act(async () => {
      emVoo.resolver([margheritaM])
    })
    expect(screen.getByRole('heading', { name: TITULO_HOME })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ver o cardápio' }))
    expect(screen.getByText('Nenhuma pizza ainda')).toBeInTheDocument()
  })
})

describe('App — retorno cancelado', () => {
  it('com itens: Checkout com o item no aside e os campos vazios; a URL é limpa; voltar mostra o carrinho', async () => {
    const servicos = criarServicos(CANCELADO)
    servicos.recuperarCarrinho.mockResolvedValue([margheritaM])
    const { user } = renderApp(CANCELADO, servicos)
    expect(await screen.findByRole('heading', { level: 1, name: TITULO_CHECKOUT })).toBeInTheDocument()
    expect(servicos.recuperarCarrinho).toHaveBeenCalledWith(CANCELADO.ref)
    expect(servicos.consultarConfirmacao).not.toHaveBeenCalled()
    expect(within(screen.getByRole('complementary')).getByText('Margherita da casa')).toBeInTheDocument()
    expect(screen.getByLabelText('Seu nome')).toHaveValue('')
    expect(screen.getByLabelText('Telefone (com DDD)')).toHaveValue('')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: '← Voltar ao cardápio' }))
    expect(screen.getByText('1 pizza no carrinho')).toBeInTheDocument()
  })

  it('sem pedido (null): Cardápio com "Nenhuma pizza ainda"; a URL é limpa', async () => {
    const { servicos } = renderApp(CANCELADO)
    expect(await screen.findByRole('heading', { name: 'Nossas pizzas' })).toBeInTheDocument()
    expect(screen.getByText('Nenhuma pizza ainda')).toBeInTheDocument()
    expect(servicos.limparUrl).toHaveBeenCalledTimes(1)
  })
})
```

- [ ] **Passo 12.3: Confirmar o vermelho.** Rode
  `npx vitest run tests/unit/App.test.tsx tests/unit/components/checkout/CheckoutPage.test.tsx`.
  Esperado (medido na réplica): **32 falhas, 31 verdes**.
  - `CheckoutPage.test.tsx`: 6 falhas, todas do `describe` novo — "enquanto envia", "envio aceito", "envio
    rejeitado", "novo clique depois do erro", "pageshow" e "LGPD: com o envio rejeitado" (o botão nunca fica
    desabilitado e não existe alerta). "com erro de validação nada é enviado" é **(guarda)** e já passa.
  - `App.test.tsx`: 26 falhas — os 2 de confirmação ("confirmar: cria o pedido..." e "criarPedido rejeita"), os
    8 da L-1 (falham já em `expect(servicos.criarPedido).toHaveBeenCalledTimes(1)`) e todos os de retorno (o
    `App` de hoje ignora a prop `servicos` e abre sempre na Home). Os 6 de navegação e carrinho são **(guarda)**
    e passam.
  - Dos 8 testes da L-1, os 3 de REJEIÇÃO são **(guarda)** depois que o `App` usa `servicos` (PL-18): só os 3 de
    "RESOLVER", o "confirmar de novo" e o "sem sair do Checkout" dependem da checagem da tentativa.
  - O `npx tsc -b` também fica vermelho aqui (`App` não tem a prop `servicos`): esperado, fecha no passo 12.5.
- [ ] **Passo 12.4: Implementação mínima.**
  1. `src/components/checkout/FormularioCliente.tsx` (arquivo inteiro; mudam: a constante `COPY_ERRO_ENVIO`, as
     props `enviando` e `erroEnvio`, o `disabled={enviando}` no botão e o `<p role="alert">` logo abaixo dele, na
     mesma célula):

```tsx
import type { DadosCliente, ErroCPF, ErroNome, ErroTelefone, ErrosCliente } from '../../domain/cliente'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Input } from '../ui/Input'

const COPY_ERRO_NOME: Record<ErroNome, string> = { vazio: 'Conta pra gente seu nome.' }
const COPY_ERRO_TELEFONE: Record<ErroTelefone, string> = {
  vazio: 'A gente precisa de um telefone com DDD.',
  incompleto: 'Esse telefone parece incompleto — confere o DDD?',
}
const COPY_ERRO_CPF: Record<ErroCPF, string> = { invalido: 'Esse CPF não confere. Dá uma olhadinha nos números?' }
const COPY_ERRO_ENVIO = 'Não deu pra abrir o pagamento agora. Tenta de novo daqui a pouquinho?' // PG-3

export interface FormularioClienteProps {
  valores: DadosCliente
  erros: ErrosCliente // já filtrados por `tentou`
  rotuloConfirmar: string
  enviando: boolean // do clique até o navegador sair para o Stripe (PG-5)
  erroEnvio: boolean // a criação do pagamento falhou (PG-3)
  onNome: (valor: string) => void
  onTelefone: (valor: string) => void
  onQuerCPF: (marcado: boolean) => void
  onCPF: (valor: string) => void
  onConfirmar: () => void
}

export function FormularioCliente({
  valores,
  erros,
  rotuloConfirmar,
  enviando,
  erroEnvio,
  onNome,
  onTelefone,
  onQuerCPF,
  onCPF,
  onConfirmar,
}: FormularioClienteProps) {
  return (
    <Card padding="var(--sp-8)">
      <h1
        style={{
          margin: '0 0 var(--sp-6)',
          fontFamily: 'var(--font-display)',
          fontWeight: 'var(--fw-regular)',
          fontSize: 'var(--fs-title)',
          lineHeight: 'var(--lh-title)',
          color: 'var(--text-title)',
          textWrap: 'pretty',
        }}
      >
        Quase lá — falta só a gente saber quem é você
      </h1>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
          gap: 'var(--sp-5) var(--sp-6)',
          alignItems: 'start',
        }}
      >
        <Input
          id="nome"
          label="Seu nome"
          placeholder="Como a gente te chama?"
          value={valores.nome}
          onChange={onNome}
          error={erros.nome ? COPY_ERRO_NOME[erros.nome] : undefined}
        />
        <Input
          id="telefone"
          label="Telefone (com DDD)"
          placeholder="(11) 98765-4321"
          inputMode="tel"
          value={valores.telefone}
          onChange={onTelefone}
          error={erros.telefone ? COPY_ERRO_TELEFONE[erros.telefone] : undefined}
          help="A gente só liga se o motoboy se perder."
        />
        <div style={{ gridColumn: '1 / -1' }}>
          <Input kind="checkbox" label="Quero CPF na nota" checked={valores.querCPF} onToggle={onQuerCPF} />
        </div>
        {valores.querCPF && (
          <Input
            id="cpf"
            label="CPF"
            placeholder="000.000.000-00"
            inputMode="numeric"
            autoComplete="off"
            value={valores.cpf}
            onChange={onCPF}
            error={erros.cpf ? COPY_ERRO_CPF[erros.cpf] : undefined}
            help="Usado só para emitir a nota fiscal."
          />
        )}
        <div style={{ gridColumn: '1 / -1', marginTop: 'var(--sp-2)' }}>
          <Button variant="primary" size="md" fullWidth disabled={enviando} onClick={onConfirmar}>
            {rotuloConfirmar}
          </Button>
          {erroEnvio && (
            <p
              role="alert"
              style={{
                margin: 'var(--sp-2) 0 0',
                fontSize: 'var(--fs-caption)',
                fontWeight: 'var(--fw-bold)',
                lineHeight: 'var(--lh-body)',
                color: 'var(--danger)',
              }}
            >
              {COPY_ERRO_ENVIO}
            </p>
          )}
        </div>
      </div>
    </Card>
  )
}
```

  2. `src/components/checkout/CheckoutPage.tsx` (arquivo inteiro; mudam: o tipo de `onConfirmar`, os estados
     `enviando`/`erroEnvio`, o ouvinte de `pageshow`, o `handleConfirmar` e as duas props repassadas):

```tsx
import { useEffect, useState } from 'react'
import {
  calcularFrete,
  calcularSubtotal,
  calcularTotal,
  ehFreteGratis,
  type ItemCarrinho,
} from '../../domain/carrinho'
import {
  formatarCPF,
  formatarTelefone,
  temErros,
  validarDadosCliente,
  type DadosCliente,
  type ErrosCliente,
} from '../../domain/cliente'
import { formatarPreco } from '../../domain/moeda'
import { Button } from '../ui/Button'
import { FormularioCliente } from './FormularioCliente'
import { ResumoPedido } from './ResumoPedido'
import { itemResumoDe } from './itemResumoDe'

export interface CheckoutPageProps {
  carrinho: ItemCarrinho[]
  onVoltar: () => void
  /** Cria o pedido e redireciona para o pagamento. Rejeita se a criação falhar. */
  onConfirmar: (dados: DadosCliente) => Promise<void>
}

const SEM_ERROS: ErrosCliente = { nome: null, telefone: null, cpf: null }

export function CheckoutPage({ carrinho, onVoltar, onConfirmar }: CheckoutPageProps) {
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [querCPF, setQuerCPF] = useState(false)
  const [cpf, setCpf] = useState('')
  const [tentou, setTentou] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erroEnvio, setErroEnvio] = useState(false)

  // Volta pelo histórico do navegador (bfcache): a página reaparece como saiu, com o botão desabilitado.
  useEffect(() => {
    function aoMostrarPagina(evento: PageTransitionEvent) {
      if (evento.persisted) setEnviando(false)
    }
    window.addEventListener('pageshow', aoMostrarPagina)
    return () => window.removeEventListener('pageshow', aoMostrarPagina)
  }, [])

  const dados: DadosCliente = { nome, telefone, querCPF, cpf }
  const erros = validarDadosCliente(dados)

  const subtotal = calcularSubtotal(carrinho)
  const frete = calcularFrete(subtotal, carrinho.length > 0)
  const gratis = ehFreteGratis(subtotal)
  const total = calcularTotal(subtotal, frete)

  function handleQuerCPF(marcado: boolean) {
    setQuerCPF(marcado)
    if (!marcado) setCpf('') // P-3 -> A: descarta o CPF (minimização)
  }

  async function handleConfirmar() {
    if (temErros(erros)) {
      setTentou(true)
      return
    }
    if (enviando) return // sem envio duplo
    setErroEnvio(false)
    setEnviando(true)
    try {
      await onConfirmar(dados) // em sucesso `enviando` fica true: o navegador está saindo para o Stripe
    } catch {
      setEnviando(false)
      setErroEnvio(true)
    }
  }

  return (
    <main
      style={{
        maxWidth: '1200px',
        margin: '0 auto',
        padding: 'var(--sp-6) var(--sp-8) var(--sp-10)',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ marginBottom: 'var(--sp-5)' }}>
        <Button variant="secondary" size="sm" onClick={onVoltar}>
          ← Voltar ao cardápio
        </Button>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) 320px',
          gap: 'var(--sp-8)',
          alignItems: 'start',
        }}
      >
        <FormularioCliente
          valores={dados}
          erros={tentou ? erros : SEM_ERROS}
          rotuloConfirmar={`Confirmar pedido · ${formatarPreco(total)}`}
          enviando={enviando}
          erroEnvio={erroEnvio}
          onNome={setNome}
          onTelefone={(v) => setTelefone(formatarTelefone(v))}
          onQuerCPF={handleQuerCPF}
          onCPF={(v) => setCpf(formatarCPF(v))}
          onConfirmar={handleConfirmar}
        />
        <aside style={{ position: 'sticky', top: 'var(--sp-6)' }}>
          <ResumoPedido
            itens={carrinho.map(itemResumoDe)}
            subtotalFormatado={formatarPreco(subtotal)}
            freteFormatado={gratis ? 'Grátis' : formatarPreco(frete)}
            freteGratis={gratis}
            totalFormatado={formatarPreco(total)}
            onAlterar={onVoltar}
          />
        </aside>
      </div>
    </main>
  )
}
```

  3. `src/App.tsx` (arquivo inteiro):

```tsx
import { useEffect, useRef, useState } from 'react'
import { CardapioHeader } from './components/cardapio/CardapioHeader'
import { CardapioPage } from './components/cardapio/CardapioPage'
import { AvisoPagamento } from './components/checkout/AvisoPagamento'
import { CheckoutPage } from './components/checkout/CheckoutPage'
import { PedidoConfirmado } from './components/checkout/PedidoConfirmado'
import { HomePage } from './components/home/HomePage'
import type { ItemCarrinho } from './domain/carrinho'
import type { DadosCliente } from './domain/cliente'
import type { ResumoConfirmacao } from './domain/pedido'
import { servicosPagamento, type ResultadoConfirmacao, type ServicosPagamento } from './servicos/pagamento'

type Tela = 'home' | 'cardapio' | 'checkout' | 'confirmacao' | 'retorno'
type EstadoRetorno = 'consultando' | 'aguardando' | 'nao_encontrado' | 'tempo_esgotado'

// Parâmetros da consulta na volta do pagamento (spec, dúvida 4): 30 consultas, uma a cada 2 s.
const MAXIMO_DE_CONSULTAS = 30
const INTERVALO_ENTRE_CONSULTAS_MS = 2000

// Copy aprovada pelo PO em PG-3 e PG-6.
const AVISOS: Record<Exclude<EstadoRetorno, 'consultando'>, { titulo: string; texto: string }> = {
  aguardando: {
    titulo: 'Estamos confirmando seu pagamento',
    texto: 'Costuma levar só alguns segundos. Pode deixar esta página aberta.',
  },
  nao_encontrado: {
    titulo: 'Não achamos esse pedido por aqui',
    texto: 'Se você já pagou, chama a gente que a gente resolve. Volta pro início pra pedir de novo.',
  },
  tempo_esgotado: {
    titulo: 'Ainda não deu pra confirmar seu pagamento',
    texto: 'Atualiza a página pra gente checar de novo. Se você já pagou, chama a gente que a gente resolve.',
  },
}

export interface AppProps {
  /** Só os testes passam: dublês no lugar das chamadas à API local e da URL do navegador. */
  servicos?: ServicosPagamento
}

function App({ servicos = servicosPagamento }: AppProps) {
  // Lido UMA vez, sem efeito colateral: em StrictMode o inicializador roda duas vezes e lê o mesmo valor.
  const [retornoInicial] = useState(() => servicos.lerRetorno())
  const [retornoAtivo, setRetornoAtivo] = useState(retornoInicial !== null)
  const [tela, setTela] = useState<Tela>(retornoInicial !== null ? 'retorno' : 'home')
  const [retorno, setRetorno] = useState<EstadoRetorno>('consultando')
  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([]) // P-6: sobrevive Home <-> Cardápio
  const [confirmacao, setConfirmacao] = useState<ResumoConfirmacao | null>(null) // sem nome/telefone/CPF completo
  // L-1: identidade da tentativa de criar o pedido. Toda saída do Checkout a invalida.
  const tentativaDeEnvio = useRef(0)

  // Efeito REEXECUTÁVEL (StrictMode: efeito -> limpeza -> efeito). Tudo o que muda estado, limpa a URL ou
  // agenda nova consulta só acontece com `ativo`; a limpeza anula a execução e cancela o temporizador.
  // `servicos` entra nas dependências só para o lint: é estável (constante do módulo ou dublê fixo do teste).
  useEffect(() => {
    if (retornoInicial === null || !retornoAtivo) return
    let ativo = true
    let temporizador: ReturnType<typeof setTimeout> | undefined

    if (retornoInicial.tipo === 'cancelado') {
      void servicos.recuperarCarrinho(retornoInicial.ref).then((itens) => {
        if (!ativo) return
        if (itens !== null) {
          setCarrinho(itens)
          setTela('checkout')
        } else {
          setTela('cardapio')
        }
        servicos.limparUrl()
        setRetornoAtivo(false)
      })
    } else {
      const { idSessao } = retornoInicial
      let consultasFeitas = 0
      const consultar = async () => {
        consultasFeitas += 1
        let resultado: ResultadoConfirmacao
        try {
          resultado = await servicos.consultarConfirmacao(idSessao)
        } catch {
          resultado = { estado: 'aguardando_pagamento' } // falha transitória (502, 500, rede): conta e tenta de novo
        }
        if (!ativo) return
        if (resultado.estado === 'pago') {
          setConfirmacao(resultado.confirmacao)
          setTela('confirmacao')
          servicos.limparUrl()
          setRetornoAtivo(false)
        } else if (resultado.estado === 'nao_encontrado') {
          setRetorno('nao_encontrado')
          servicos.limparUrl()
          setRetornoAtivo(false)
        } else if (consultasFeitas >= MAXIMO_DE_CONSULTAS) {
          setRetorno('tempo_esgotado') // a URL fica: F5 é o "checar de novo"
          setRetornoAtivo(false)
        } else {
          setRetorno('aguardando') // a URL fica: F5 retoma a consulta
          temporizador = setTimeout(() => void consultar(), INTERVALO_ENTRE_CONSULTAS_MS)
        }
      }
      void consultar()
    }

    return () => {
      ativo = false
      clearTimeout(temporizador)
    }
  }, [retornoInicial, retornoAtivo, servicos])

  // Único caminho de saída da tela de retorno (header e "Voltar para o início"): encerra a consulta e limpa a URL.
  function irParaHome() {
    tentativaDeEnvio.current += 1
    setRetornoAtivo(false)
    setConfirmacao(null)
    setTela('home')
    servicos.limparUrl()
  }

  // "← Voltar ao cardápio" e "Alterar pedido": saem do Checkout e invalidam a tentativa em voo (L-1).
  function voltarAoCardapio() {
    tentativaDeEnvio.current += 1
    setTela('cardapio')
  }

  async function handleConfirmar(dados: DadosCliente) {
    tentativaDeEnvio.current += 1
    const estaTentativa = tentativaDeEnvio.current
    const aindaVale = () => tentativaDeEnvio.current === estaTentativa
    let url: string
    try {
      // O servidor recalcula preço, frete e total pelo catálogo: daqui só saem a chave e a quantidade.
      const criado = await servicos.criarPedido(
        carrinho.map(({ key, qty }) => ({ key, qty })),
        dados,
      )
      url = criado.url
    } catch (erro) {
      if (!aindaVale()) return // o cliente saiu do Checkout: sem alerta e sem rejeição não tratada
      throw erro // ainda no Checkout: o CheckoutPage mostra o alerta
    }
    if (!aindaVale()) return // o cliente saiu do Checkout: a resposta é ignorada, sem redirecionamento
    servicos.redirecionar(url) // o carrinho e a tela ficam como estão: o navegador está saindo
  }

  if (tela === 'home') {
    return <HomePage onNavigateToCardapio={() => setTela('cardapio')} />
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--surface-page)',
        fontFamily: 'var(--font-body)',
        color: 'var(--text-body)',
      }}
    >
      <CardapioHeader onNavigateToHome={irParaHome} />
      {tela === 'cardapio' && (
        <main style={{ maxWidth: '1200px', margin: '0 auto', padding: 'var(--sp-10) var(--sp-8) var(--sp-16)' }}>
          <CardapioPage carrinho={carrinho} onCarrinhoChange={setCarrinho} onFinalizar={() => setTela('checkout')} />
        </main>
      )}
      {tela === 'checkout' && (
        <CheckoutPage carrinho={carrinho} onVoltar={voltarAoCardapio} onConfirmar={handleConfirmar} />
      )}
      {tela === 'confirmacao' && confirmacao && <PedidoConfirmado confirmacao={confirmacao} onInicio={irParaHome} />}
      {tela === 'retorno' && retorno !== 'consultando' && <AvisoPagamento {...AVISOS[retorno]} onInicio={irParaHome} />}
    </div>
  )
}

export default App
```

  O `<main>` do cardápio fica como está. `CheckoutPage`, `PedidoConfirmado` e `AvisoPagamento` trazem o próprio
  `<main>`; com `retorno === 'consultando'` a tela mostra só o `CardapioHeader`.
- [ ] **Passo 12.5: Verde (unitário).**
  1. `npx vitest run tests/unit/App.test.tsx tests/unit/components/checkout`. Esperado: PASS (32 no `App`, 31 no
     `CheckoutPage`, 7 no `PedidoConfirmado`, 2 no `PaginaCartao`, 3 no `AvisoPagamento`).
  2. `npm test`. Esperado: **482 testes em 36 arquivos**.
  3. `npx tsc -b`. Esperado: exit 0.
  4. `npm run lint`. Esperado: 0 erros e nenhum *warning* além do preexistente de `vite.config.ts:1:1`. Se aparecer
     `react-hooks(exhaustive-deps)` em `src/App.tsx`, o array de dependências do efeito não está como no plano
     (`[retornoInicial, retornoAtivo, servicos]`, PL-9).
- [ ] **Passo 12.6: Verde (E2E; V-PW-1 e V-PW-2).** Confirme a 3102 livre (passo 0.4) e rode `npx playwright test`.
  Esperado: **19 passed** em 3 arquivos (11 em `checkout.spec.ts`, 5 em `carrinho.spec.ts`, 3 em
  `navegacao.spec.ts`). O vermelho da Task 11 fechou.
  - Falha em `page.waitForURL` ou em `expect(url.hash.startsWith('#cancel='))`: é V-PW-1. PARE e reporte.
  - Falha em `expect(sessao.urlCancelado).toMatch(...)` com outra porta ou outro host: é V-PW-2 ou a porta
    resolvida (V-4). PARE e reporte com o valor recebido (ele não tem dado pessoal).
  - Qualquer outra falha: diagnostique a causa antes de mexer (M-2); não afrouxe assert.
- [ ] **Passo 12.7: Dentes dos testes (mutação; registrar no relatório, com o vermelho observado, e reverter cada uma).**
  **Guarda de console do front (achado 4).** Depois de cada uma rode
  `npx vitest run tests/unit/components/checkout/CheckoutPage.test.tsx`:
  1. Em `handleConfirmar` do `CheckoutPage`, logo antes de `if (enviando) return`, acrescente `console.info(dados)`
     (o OBJETO) → vermelho em "nenhum argumento de console contém o CPF, com ou sem máscara" e em "LGPD: com o
     envio rejeitado...". Se algum dos dois continuar verde, a guarda está cega a objeto: PARE e corrija o teste.
  2. No mesmo lugar, `console.info(dados.telefone)` → vermelho nos mesmos 2 testes.
  2b. No mesmo lugar, `console.info(new Error(dados.telefone))` (um `Error`, cujo JSON é `{}`) → vermelho nos
     mesmos 2 testes. Se ficar verde, a guarda está cega a `Error`: PARE e corrija o teste.

  **`App`.** Depois de cada uma rode `npx vitest run tests/unit/App.test.tsx`:
  3. `MAXIMO_DE_CONSULTAS = 31` → vermelho nos 2 testes de "tempo esgotado".
  4. No `catch` da consulta, `resultado = { estado: 'nao_encontrado' }` → vermelho em "falha transitória" e em
     "tempo esgotado ... com 30 rejeições seguidas".
  5. Em `irParaHome`, apague `setRetornoAtivo(false)` → vermelho nos 3 testes do `describe` "achado 17".
  6. **L-1:** em `handleConfirmar` do `App`, apague as duas linhas `if (!aindaVale()) return` → vermelho nos 3
     testes "L-1: sair por ... e a criação RESOLVER depois" e em "L-1: voltar ao Checkout e confirmar de novo".
  7. **L-1:** em `voltarAoCardapio`, apague `tentativaDeEnvio.current += 1` → vermelho nos 2 testes "RESOLVER" de
     "← Voltar ao cardápio" e de "Alterar pedido".
  8. **L-1:** em `irParaHome`, apague `tentativaDeEnvio.current += 1` → vermelho em "L-1: sair por o wordmark do
     header e a criação RESOLVER depois".
  Reverta e rode de novo: 32 verdes no `App`, 31 no `CheckoutPage`.
- [ ] **Passo 12.8: Checkpoint.** Registre `src/components/checkout/FormularioCliente.tsx`, `CheckoutPage.tsx`,
  `src/App.tsx`, `tests/unit/components/checkout/CheckoutPage.test.tsx` e `tests/unit/App.test.tsx`.

---

### Task 13: Guardas de segredo e de fronteira (T9) — **CAMINHOS COMPARTILHADOS: `.env.example`, `.gitignore`**

**Autorização literal da spec (T9):** "`.env.example` (novo; conteúdo literal: comentário de uma linha +
`STRIPE_SECRET_KEY=` + `STRIPE_WEBHOOK_SECRET=`), `.gitignore` (acrescentar `.env.*` e `!.env.example` abaixo de
`.env`), `tests/server/guardas.test.ts` (novo)".

**Files:**
- Create: `.env.example` (**compartilhado**), `tests/server/guardas.test.ts`
- Modify: `.gitignore` (**compartilhado**: duas linhas)

**Esta é a exceção declarada pela spec à regra do vermelho real:** `guardas.test.ts` lê arquivos do repositório e
**nasce verde**. Cada guarda só vale com a mutação correspondente observada em vermelho e revertida (passo 13.4),
com a saída colada no relatório.

- [ ] **Passo 13.1: `.gitignore`** (**caminho compartilhado, autorizado na T9**). Logo abaixo da linha `.env` (L39,
  a última), acrescente:
  ```
  .env.*
  !.env.example
  ```
- [ ] **Passo 13.2: `.env.example`** (**caminho compartilhado, autorizado na T9**; só NOMES, nunca valor). Crie na
  raiz, com exatamente estas três linhas:
  ```
  # Segredos do Stripe (sandbox). Copie para .env e preencha os valores; o .env nunca vai para o git.
  STRIPE_SECRET_KEY=
  STRIPE_WEBHOOK_SECRET=
  ```
  Rode `git check-ignore -v .env .env.local .env.e2e` (esperado: os três ignorados) e `git check-ignore .env.example`
  (esperado: nenhuma saída e exit 1: o exemplo é versionável).
- [ ] **Passo 13.3: Escrever o teste** em `tests/server/guardas.test.ts`:

```ts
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
    expect(linhas).toEqual(['STRIPE_SECRET_KEY=', 'STRIPE_WEBHOOK_SECRET='])
  })

  it('.gitignore ignora .env e .env.*, e libera .env.example', () => {
    const linhas = (ler('.gitignore') ?? '').split(/\r?\n/).map((linha) => linha.trim())
    for (const linha of ['.env', '.env.*', '!.env.example']) expect(linhas).toContain(linha)
  })
})
```

  Rode `npx vitest run tests/server/guardas.test.ts`. Esperado: **PASS, 6 testes** (nasce verde; ver o aviso
  acima). Se algum falhar de saída, é defeito real no repositório: leia o nome do arquivo que o teste aponta e
  corrija a causa (ou PARE e reporte, se o arquivo for de outro papel).
- [ ] **Passo 13.4: Mutações obrigatórias (plantar, ver vermelho, reverter).** Depois de cada uma rode
  `npx vitest run tests/server/guardas.test.ts`, copie a linha do teste vermelho para o relatório e REVERTA.
  1. **(a) chave no repositório.** Crie um arquivo novo na raiz com uma chave FICTÍCIA no padrão, sem digitá-la em
     lugar nenhum:
     `node -e "require('fs').writeFileSync('mutacao-a.txt', 'chave=' + 'rk_test_' + 'a'.repeat(12) + '\n')"`.
     Esperado: vermelho em "nenhum arquivo do repositório tem chave do Stripe nem segredo de webhook", apontando
     `mutacao-a.txt`. Apague o arquivo.
  2. **(b) fronteira.** Crie `src/mutacao-b.ts` com as duas linhas `import Stripe from 'stripe'` e
     `export const x = Stripe`. Esperado: vermelho em "src/** não conhece segredo..." e em "server/gatewayStripe.ts
     é o ÚNICO arquivo...". Apague o arquivo.
  3. **(c) valor no exemplo.** Em `.env.example`, troque `STRIPE_SECRET_KEY=` por `STRIPE_SECRET_KEY=abc`.
     Esperado: vermelho em ".env.example só tem NOMES...". Desfaça.
  Confirme com `git status --short` que `mutacao-a.txt` e `src/mutacao-b.ts` não existem mais e rode de novo: 6
  verdes.
- [ ] **Passo 13.5: Checkpoint.** `npm test` (esperado: **488 testes em 37 arquivos**) e `npx tsc -b` (exit 0).
  Registre `.env.example` (**compartilhado**), `.gitignore` (**compartilhado**) e `tests/server/guardas.test.ts`.

---

### Task 14: Artefatos de continuidade (T10, M-4) — texto literal da spec

**Files (doc pura):** `docs/fatos.md`, `design/design-system.md`. Autorização: seção "T10 — texto literal (M-4)"
da spec, que dita os textos. **`docs/constitution.md` e `AI_HANDOFF.md` NÃO são do dev** (Task S).

**A fonte é a spec, não este plano.** O bloco abaixo é a seção T10 da spec, copiada por script, byte a byte, na
versão vigente quando o plano foi fechado. A spec pode ter mudado depois.

- [ ] **Passo 14.1: Conferir a cópia contra a spec vigente, ANTES de gravar qualquer coisa.** Rode, na raiz:
  ```bash
  node -e "
  const fs = require('fs')
  const ler = (p) => fs.readFileSync(p, 'utf8').split(String.fromCharCode(13)).join('')
  const spec = ler('docs/superpowers/specs/2026-11-27-pagamento-stripe-design.md')
  const plano = ler('docs/superpowers/plans/2026-11-27-pagamento-stripe.md')
  const inicio = spec.indexOf('\n', spec.indexOf('### T10 — texto literal (M-4)')) + 1
  const t10 = spec.slice(inicio, spec.indexOf('## Testes (TDD'))
  console.log(t10.length > 500 && plano.includes(t10) ? 'T10 IGUAL' : 'T10 DIVERGE')
  "
  ```
  Esperado: `T10 IGUAL`. **`T10 DIVERGE`: PARE e reporte** (o plano ficou atrás da spec; a correção é do
  planejador). Não grave o texto do plano nem "o que parecer mais novo".

  Seção T10 da spec (cópia; os blocos estão recuados 3 espaços por serem itens de lista — ao gravar nos
  arquivos, o texto de cada bloco começa na coluna 0, sem esse recuo e sem as cercas):


0. `docs/fatos.md:8-11` fica FALSO com esta feature (o E2E sai da 3100): **substituir** o item, não só
   acrescentar. Texto atual: o item "**2026-10-01** — `npm run screenshot` sobe o próprio Vite na porta
   3101 (strictPort) e usa o viewport padrão do Playwright (1280x720); o E2E usa a 3100 com
   `reuseExistingServer` — se outro app ocupar a porta, o Playwright o reutiliza e testa o app errado
   (aconteceu com o `pizzaria-dona-massa-template` na antiga 5173; ver D5)." Texto novo:
   ```
   - **2026-10-01** (atualizado em 2026-11-27) — `npm run screenshot` sobe o próprio Vite na porta 3101
     (strictPort) e usa o viewport padrão do Playwright (1280x720). O E2E usa a 3102 (`npm run dev:e2e`,
     modo `e2e`) com `reuseExistingServer`: se outro processo ocupar a 3102, o Playwright o reutiliza e
     testa o app errado (classe do D5, que aconteceu na antiga 5173). A 3100 é só do dev e das réguas.
   ```
1. `docs/fatos.md`, acrescentar ao fim:
   ```
   - **2026-11-27** — Pagamento: a API local (`/api/**`) roda DENTRO do dev server do Vite (plugin em
     `server/pluginPagamento.ts`); pedidos ficam em memória e somem quando o Vite reinicia (inclusive ao
     salvar `.env` ou `vite.config.ts`). Sem `.env`, o app sobe; `POST /api/pedidos` e
     `POST /api/stripe/webhook` respondem 503, e os `GET` respondem 404 (não há pedido a consultar).
   - **2026-11-27** — `vite.config.ts` tem `server.cors: false`: o Vite 8 registra o próprio CORS antes dos
     plugins e, no padrão, aceita qualquer porta de `localhost`/`127.0.0.1` (responderia o preflight de
     `/api/**` com 204 e exporia as respostas `GET` a outra aplicação local). Não religar sem rever a
     seção Segurança da spec de pagamento.
   - **2026-11-27** — Webhook local: `npm run stripe:listen` em outro terminal; o `whsec_` que ele
     imprime vai em `STRIPE_WEBHOOK_SECRET` no `.env`. Sem o listen, o pagamento com cartão ainda
     confirma na volta (o servidor consulta a sessão no Stripe).
   - **2026-11-27** — E2E roda na porta 3102 em modo `e2e` (`npm run dev:e2e`): sessão do Stripe
     dublada, navegação para `checkout.stripe.com` interceptada, webhook assinado pelo próprio teste
     com segredo fictício. Nunca fala com o Stripe.
   - **2026-11-27** — O número do pedido é gerado no servidor ao criar o pedido; reinicia em #1234
     quando o dev server reinicia (não ao recarregar a página).
   ```
2. `design/design-system.md`, antes de `## Fora do escopo (cardápio)`:
   ```
   ## Pagamento (Stripe Checkout hospedado, 2026-11-27)

   Sem mockup: a página de pagamento é do Stripe. Estados novos do app (alerta de erro no formulário,
   "aguardando pagamento", "pedido não encontrado", "tempo esgotado") em
   `src/components/checkout/AvisoPagamento.tsx` e `FormularioCliente.tsx`, compostos só com `ui/Card`,
   `ui/Button` e tokens, sobre a casca `checkout/PaginaCartao.tsx` (a mesma do `PedidoConfirmado`). Copy
   aprovada pelo PO em PG-3 e PG-6 da spec `docs/superpowers/specs/2026-11-27-pagamento-stripe-design.md`.
   ```

- [ ] **Passo 14.2: `docs/fatos.md`, item 0 da T10.** Substitua o item das L8-L11 (o que começa em
  `- **2026-10-01** — \`npm run screenshot\` sobe o próprio Vite na porta 3101` e termina em `ver D5).`) pelo
  "Texto novo" do item 0. Confira antes que o texto atual do arquivo é o que o item 0 descreve; se não for, PARE e
  reporte, sem adaptar.
- [ ] **Passo 14.3: `docs/fatos.md`, item 1 da T10.** Acrescente ao fim do arquivo os itens do bloco do item 1
  (são **cinco**, todos datados de 2026-11-27: pagamento/503/404, `server.cors: false`, webhook local, E2E na 3102
  e número do pedido), na ordem em que estão.
- [ ] **Passo 14.4: `design/design-system.md`, item 2 da T10.** Imediatamente antes da linha
  `## Fora do escopo (cardápio)` (L56), insira o bloco do item 2, seguido de uma linha em branco.
- [ ] **Passo 14.5: Checkpoint.** Rode `git diff --stat docs/fatos.md design/design-system.md` (esperado: só esses
  dois arquivos) e `npx vitest run tests/server/guardas.test.ts` (esperado: 6 verdes; as guardas leem também os
  `.md`, e a menção ao segredo de webhook no texto não casa o padrão porque não é seguida de 10 caracteres
  alfanuméricos). Registre `docs/fatos.md` e `design/design-system.md`.

---

### Task 15: Verificação antes de entregar (dev)

- [ ] **Passo 15.1: Suíte, tipos e lint.**
  - Rode `npm test`, `npx tsc -b` e `npm run lint`.
  - Esperado: `npm test` com **488 testes em 37 arquivos**, todos verdes; tsc com exit 0; oxlint com 0 erros e
    nenhum *warning* novo além do preexistente `vite.config.ts:1:1 triple-slash-reference`.
  - Cole as três saídas no relatório.
- [ ] **Passo 15.2: E2E.** Confirme a 3102 livre (passo 0.4) e rode `npx playwright test`. Esperado: **19 passed** (11
  em `checkout.spec.ts`). O gate completo (`npm run gate`) fica com a sessão principal.
- [ ] **Passo 15.3: Régua do Cardápio (critério do dev nesta feature, E-6c).** Ela sobe o próprio Vite na 3100 com
  `strictPort` e NÃO clica em "Confirmar pedido".
  - Rode `curl -s -o /dev/null -w "%{http_code}" http://localhost:3100/`.
  - `000`: a porta está livre. Rode `node tests/paridade/cardapio.paridade.mjs`. Esperado: exit 0 (as linhas
    `[DIFERE] nao verificado: hint` são esperadas, ver `docs/fatos.md`). Cole o resumo final.
  - Outro código: há um dev server na 3100 (o do usuário). **Não mate o processo.** Escreva no relatório "régua
    do Cardápio NÃO rodada: porta 3100 ocupada" e peça à sessão principal que a rode. Não use outra porta por
    conta própria (portas novas passam pelo registro `PORTS.md`).
  - **Não rode `tests/paridade/checkout.paridade.mjs`** (ver "Donos e ordem").
- [ ] **Passo 15.4: Valores crus (checklist item 5).** Use aspas simples, como está. Rode
  `grep -nE '[0-9.]+(px|s)\b|opacity|#[0-9a-fA-F]{3,6}\b|rgba?\(' src/components/checkout/*.tsx src/components/checkout/*.ts src/App.tsx src/servicos/*.ts`.
  Esperado (medido na réplica), exatamente 7 linhas, cada uma coberta pela lista P-4 da F2:
  `CheckoutPage.tsx` `1200px` e `320px`; `ItemResumo.tsx` `2px`; `PaginaCartao.tsx` `1200px` e `520px`;
  `PedidoConfirmado.tsx` `2px` (PL-1 da F2); `App.tsx` `1200px` (preexistente). Qualquer outra linha é defeito.
  Rode também `grep -rnE 'fontWeight: ?[0-9]' src/components/checkout src/App.tsx`. Esperado: nenhuma saída.
- [ ] **Passo 15.5: Regra de negócio só no domínio (invariante 1).**
  - Rode
    `grep -rnE '(preco|qty|subtotal|frete|total)\s*[-+*/]|\.reduce\(|\\[dD]|replace\(' src/components src/App.tsx src/servicos server --include=*.ts --include=*.tsx`.
    Esperado: **nenhuma saída**.
  - Rode `grep -rnE 'LIMIAR|VALOR_FRETE|validarCPF|calcularFrete|calcularSubtotal|calcularTotal' server --include=*.ts`.
    Esperado: nenhuma saída (o servidor lê `pedido.frete` e `pedido.total`; não recalcula nem compara com limiar).
- [ ] **Passo 15.6: LGPD e segredo.**
  - `grep -rnE 'console\.' src --include=*.ts --include=*.tsx`. Esperado: nenhuma saída.
  - `grep -rnE 'console\.' server --include=*.ts`. Esperado: exatamente 7 linhas, todas `console.error` de código
    fixo: `chave_recusada`, `assinatura_invalida` e `erro_interno` em `app.ts`; `erro_interno` em `entradaNode.ts`
    e em `pluginPagamento.ts`; `stripe_falhou <type>/<code>` em `gatewayStripe.ts`; `valor_divergente` em
    `pedidos.ts`. Nenhuma recebe variável além de `type`/`code` saneados.
  - `grep -rnE 'localStorage|sessionStorage|document\.cookie|toMatch(Inline)?Snapshot' src server tests --include=*.ts --include=*.tsx`.
    Esperado: só a linha do assert de storage em `tests/e2e/checkout.spec.ts`.
  - `grep -rn 'window\.\(location\|history\)' src`. Esperado: só as 3 linhas de `src/servicos/pagamento.ts`.
  - `grep -rnE '12345678909|123\.456\.789-09|Ana Exemplo|90000-0000' src server --include=*.ts --include=*.tsx`.
    Esperado: nenhuma saída (dado de teste não entra em código de produto).
  - `git status --short`. Confira que não há `.env`, `mutacao-a.txt` nem `src/mutacao-b.ts` na lista.
- [ ] **Passo 15.7: Caminhos compartilhados.** Liste os arquivos tocados e confirme que, dos compartilhados, só
  aparecem: `package.json` (T2), `src/components/ui/Button.tsx` e `tests/unit/ui/Button.test.tsx` (PG-5 → A),
  `.gitignore` e `.env.example` (T9). `docs/constitution.md`, `AI_HANDOFF.md`, `tokens.css`, `Card.tsx`,
  `Badge.tsx`, `Input.tsx`, `CLAUDE.md`, `docs/patterns/**`, `docs/framework/**`, `.claude/**` e as duas réguas
  ficam intocados.
- [ ] **Passo 15.8: Relatório + assinatura do dev.**
  - O relatório lista EXATAMENTE os arquivos criados ou alterados e traz: as saídas dos passos 15.1 a 15.6; a
    versão do SDK instalada e as saídas dos passos 2.3 e 2.4; a linha do vermelho visto nos passos 4.3, 5.2, 6.2,
    7.2 e 8.2 (o planejador não os observou); cada mutação, com o vermelho observado e a reversão: 1.5
    (separador da chave), 3.7 (retenção e reserva do número), 4.5 (assinatura, falha fechado, tempo de espera,
    fábrica padrão), 5.4 (log com texto, origem, log com `Error`), **7.5 (retirar `cors: false` com o servidor do E2E reiniciado, e o estado do plugin)**,
    12.7 (`console.info(dados)`, `console.info(dados.telefone)`, `console.info(new Error(dados.telefone))`, três do
    retorno e três da L-1, inclusive a de `irParaHome`) e 13.4 (as três
    das guardas); o resultado do passo 14.1 (`T10 IGUAL`).
  - O dev grava na tabela "Assinaturas do pipeline" da spec a própria linha:
    `| dev | 2026-11-27 | <arquivos tocados> + <saídas vermelho/verde> | - |` (com a data do dia da entrega).
  - Avisos para a sessão principal: (1) a régua do checkout NÃO pode rodar antes da Task T; (2) nenhum passo usou
    `.env` nem falou com o Stripe; (3) o que ficou para a verificação manual está na Task M.

---

### Task T (testador): régua do checkout chega ao K-C pelo fluxo novo (T11 da spec)

**Dono: testador. O dev não edita a régua (E-6c).** Arquivo: `tests/paridade/checkout.paridade.mjs`.

O que a spec pede ("Tasks" T11, "Ordem e critério de régua", "Paridade (E-6), T11" e nota ao testador):

- [ ] **T.1** O `createServer` da régua (hoje `createServer({ server: { port: PORT, strictPort: true }, logLevel: 'silent', plugins: [pluginPrancha] })`,
  na função `main`) passa a subir com `mode: 'e2e'`. Nesse modo o `vite.config.ts` não lê `.env` e o gateway é o
  dublê: a régua nunca fala com o Stripe, com ou sem `.env` real.
- [ ] **T.2** O trecho que chega ao K-C (hoje: clique em "Confirmar pedido" e espera de "Sua pizza já vai pro
  forno!") passa a seguir o fluxo simulado do E2E: interceptar `https://checkout.stripe.com/**`, clicar, esperar a
  URL da sessão dublada, enviar `POST /api/stripe/webhook` com `checkout.session.completed` (`payment_status`
  `paid`, `amount_total` `10500`, `currency` `brl`) assinado com o segredo fictício de
  `tests/apoio/assinarWebhook.ts`, e navegar para `/?pagamento=sucesso&session_id=<id>` na porta da régua. O
  algoritmo da assinatura está em `tests/apoio/assinarWebhook.ts` e o fluxo em `tests/e2e/apoio/pagamento.ts`.
- [ ] **T.3** As medidas do K-C NÃO mudam: a régua continua exigindo exit 0 nas linhas 1-71 da F2. O servidor da
  régua é novo a cada execução, então o 1º pedido continua sendo o #1234 (linha 56), e a URL final continua
  `http://localhost:<porta>/` (a URL de retorno é limpa na confirmação; conferência "URL nunca mudou" do K-$).
  As linhas 51-53 (casca `main > div > div > div`) são a prova de que a extração do `PaginaCartao` não mudou o DOM.
- [ ] **T.4** Linhas novas do inventário desta spec (2, 5 a 13) entram na régua como conferência de copy literal e
  de tokens (não há medida de mockup): botão desabilitado durante o envio, alerta de erro, "aguardando", "não
  encontrado", "tempo esgotado" e a casca `PaginaCartao`.
- [ ] **T.5** Nota do revisor-spec (PG-5 → A): com `disabled` nativo o `mouseleave` pode não disparar e o hover do
  `ui/Button` pode ficar preso. Observar "Confirmar pedido" quando ele é reabilitado depois de um erro de envio
  com o ponteiro em cima: a cor tem de voltar a `--action-primary` (ou a `--action-primary-hover` só se o ponteiro
  ainda estiver sobre ele). Divergência aqui é achado para o dev (toca `ui/Button`: caminho compartilhado, só com
  nova autorização literal).
- [ ] **T.6** Rodar a régua do checkout e a do Cardápio (porta 3100 livre) e devolver a linha de assinatura do
  testador com `paridade visual: ok | bloqueado (<motivo>)`.

---

### Task S (sessão principal): constituição, handoff, portas e gate (T12 da spec)

**Dono: sessão principal. Caminhos compartilhados fora do alcance do dev e do planejador.**

- [ ] **S.1** Aplicar em `docs/constitution.md` os textos C1 a C15 (com a C14-nota) e em `AI_HANDOFF.md` os textos
  H1 a H9, exatamente como estão nas tabelas "Mudanças na constituição e no handoff" da spec (aprovados pelo
  usuário em 2026-11-27; git = B).
- [ ] **S.2** Registrar em `C:\Users\<user>\PORTS.md` a faixa 3100-3199 e as portas 3100 (dev e réguas), 3101
  (screenshot) e 3102 (E2E) (V-14 da spec).
- [ ] **S.3** Informar o usuário da decisão PL-1 (`server.cors: false`, sem efeito visível para o cliente), como a
  spec registra.
- [ ] **S.4** Transcrever as assinaturas dos revisores e do testador (D3); rodar `npm run gate` depois da Task T,
  com a 3102 livre; preencher a evidência do D11.

---

### Task M (sessão principal + usuário): verificação manual no sandbox

**Não faz parte do critério de pronto do dev.** Tudo aqui depende de `.env` real e do `stripe listen`, que só o
usuário tem. Acontece depois do gate.

Pré-requisitos (ações do usuário, spec "Ações do usuário que NÃO são decisão de spec"):

- [ ] **M.1** Criar no Dashboard do sandbox uma chave RESTRITA com Checkout Sessions em leitura e gravação e
  gravá-la em `.env` como `STRIPE_SECRET_KEY` (o servidor só aceita chave de teste; qualquer outra vira 503).
- [ ] **M.2** Rodar `npm run stripe:listen` em outro terminal e copiar o segredo de webhook que ele imprime para
  `STRIPE_WEBHOOK_SECRET` no `.env`. (Salvar o `.env` reinicia o Vite e zera os pedidos em memória.)
- [ ] **M.3** Conferir `git check-ignore .env` (tem de responder) e `git status --short` (o `.env` não aparece).
- [ ] **M.4** Opcional: habilitar Pix no Dashboard do sandbox.

Roteiro (spec, "Teste manual no sandbox"), com `npm run dev` + `npm run stripe:listen`:

- [ ] **M.5** Pedido Margherita M (R$ 57,00) pago com o cartão de teste da documentação → "Pedido confirmado";
  no terminal do `listen`, `checkout.session.completed` com resposta 200.
- [ ] **M.6** Novo pedido; na página do Stripe, clicar em voltar → Checkout com o carrinho e o formulário vazio.
- [ ] **M.7** Repetir o M.5 com o `listen` desligado → confirma mesmo assim (o servidor consulta a sessão na volta).

O que SÓ este roteiro prova (nenhum teste automatizado cobre, por desenho):

| Ponto | Sintoma se estiver errado |
|---|---|
| A API do Stripe aceita `ui_mode: 'hosted_page'`, `integration_identifier` e `product_data.description` | "Confirmar pedido" mostra o alerta de erro; no terminal do dev, `[pagamento] stripe_falhou <type>/<code>` |
| A chave restrita tem permissão para criar E consultar a sessão | Criar funciona e a volta fica em "aguardando" (consulta 403 → 502); com o `listen` ligado o webhook ainda confirma |
| `stripe listen --events ...` aceita a flag e o segredo impresso vale para a sessão | Webhook com resposta 400 no terminal do `listen` e `[pagamento] assinatura_invalida` no do dev |
| O tempo de espera da L-2 no SDK real (`timeout: 10000`, `maxNetworkRetries: 1`) | Com a rede cortada, "Confirmar pedido" fica desabilitado por minutos em vez de mostrar o alerta em cerca de 20 s |
| O `ssrLoadModule` carrega o pacote `stripe` no modo real | Toda rota `/api/**` responde 500 `erro_interno` |
| A página do Stripe volta para `success_url`/`cancel_url` na mesma origem em que o app foi aberto | Volta em `localhost` com o app aberto em `127.0.0.1`, ou o contrário |
| Pix (se habilitado): retorno antes do pagamento | Tela "aguardando" até o `async_payment_succeeded` |

---

## Autorrevisão do planejador (2026-11-27)

- **Cobertura da spec:**
  - T1 → Task 1; T2 → 2; T3 → 3; T4 → 4; T5 → 3 (configuração de teste), 5, 6 e 7; T6 → 8; T7 → 9, 10 e 12;
    T8 → 7 (config e dublê) e 11; T9 → 13; T10 → 14; T11 → Task T (testador); T12 → Task S (sessão principal).
  - Tabela "Casos de teste" do domínio → 1.1. `pedidos.test.ts` → 3.3; `gatewayStripe.test.ts` → 4.2;
    `app.test.ts` → 5.1; `entradaNode.test.ts` → 6.1; `guardas.test.ts` → 13.3; `servicos/pagamento.test.ts` → 8.1;
    `Button.test.tsx` → 9.1; `PaginaCartao`/`AvisoPagamento` → 10.1; `CheckoutPage.test.tsx` → 12.1;
    `App.test.tsx` → 12.2; E2E casos 1 a 9 → 11.2 (o caso 8 nasce no 7.2).
  - Achados do revisor-spec: 1 (StrictMode) → 12.2 e E2E; 2 (`disabled`) → 9; 3 (concorrência) → 3.3 e 3.7;
    4 (tsconfig) → 3.1 e 7.3; 5 (500, origem, `charset`, plugin) → 5, 6 e 7; 6 (forma) → 5.1; 7 (retorno) → 12;
    8 (lista de aceitos da chave) → 5.1; 9 (modo `e2e`) → 5.1 e 7.3; 10 (guardas) → 13; 11 (retenção) → 3.3;
    12 (URLs no E2E) → 11.2; 13 (ordem da régua) → "Donos e ordem"; 14 (M-4) → 14 e Task S; 15 (`PaginaCartao`) →
    10; 16, 18 e 19 (porta, origem, limite) → 5 e 6; 17 (sair de `retorno`) → 12.2.
  - Decisões registradas depois da 1ª versão do plano: PL-1 (`server.cors: false`) → 7.2 a 7.5 e caso E2E 10 no
    11.2; L-1 (saída com a criação em voo) → 12.2, 12.4 e 12.7; L-2 (tempo de espera do SDK) → 4.2, 4.4 e 4.5.
  - Achados do revisor do plano: 1 (T10) → 14, por script e com conferência no 14.1; 2 (caso 10) → 7 e 11.2;
    3 (tipos reais, falha fechado) → 4; 4 (guarda de console) → 12.1 e 12.7; 5 (estado do plugin) → 7.2, 7.3 e
    7.5; 6 (textos vencidos) → "Como este plano foi conferido" e Task S; 7 (L-1 e L-2) → 12 e 4.
  - Achados da re-revisão (aprovada): 8 (guardas cegas a `Error`) → 5.1, 12.1 e mutações em 5.4 e 12.7; 9 (módulo
    recarregado e `ssrLoadModule` rejeitando) → 7.2; 10 (textos vencidos, mutação de `irParaHome`) → PL-16, Task S e
    12.7; 11 (fábrica padrão da L-2) → `gatewayStripe.padrao.test.ts` (4.2) e mutação no 4.5.
  - Inventário desta spec: linha 1 → sem mudança; 2 → 9 e 12; 3 → cortada; 4 → 10 e 12; 5 → 12; 6 → 12; 7 → 12;
    8, 9, 11 e 12 → 10 e 12; 10 → 10; 13 → 10. Conferência na régua → Task T.
  - Confidencialidade: guardas nas Tasks 3 (retenção), 4 (erro sem `cause`, só 4 campos), 5 (log), 8 (mensagem
    fixa), 11 (URLs e corpo), 12 (console e tela) e 15.6.
- **Checklist do brief (`docs/patterns/pipeline-de-papeis.md`):** vermelho real → item 1 das instruções e o motivo
  em cada passo "Confirmar o vermelho"; dado pessoal → item 2, guardas com mutação (5.4); regra de negócio no
  domínio → item 3 e 15.5; tokens e `ui` → item 4; mockup em 1280x720 → não se aplica (sem mockup; a régua é da
  Task T); `npx tsc -b` → em todo checkpoint; valor cru → item 5 e 15.4; match exato → item 6; mockup por cópia
  local → não se aplica (nenhum papel lê design).
- **Placeholders:** nenhum. Todo passo de código traz o código. Não há passo condicional.
- **Textos literais da spec:** a seção T10 (Task 14), o caso E2E 10 (passo 7.2) e os textos normativos da L-1
  (Task 12) e da L-2 (Task 4) entram por script, direto do arquivo da spec, e foram conferidos byte a byte contra a
  spec vigente (última linha da tabela de assinaturas: `especificador`, lacunas L-1 e L-2). Regra: reconferir a
  cada linha nova na tabela.
- **Tipos:** `ItemSolicitado`/`LinhaCobranca` (Task 1) são usados nas Tasks 3, 4, 5 e 8. `GatewayPagamento`,
  `SituacaoSessao`, `EventoPagamento` (Task 3) nas 4, 5, 6 e 7. `Contexto`/`tratar` (Task 5) nas 6 e 7.
  `ServicosPagamento`/`ResultadoConfirmacao`/`RetornoPagamento` (Task 8) na 12. `criarGatewayStripe` devolve
  `GatewayPagamento` e casa com `OpcoesContexto.criarGatewayStripe` (o plugin passa `{ chave, segredoWebhook }`).
- **Ordem conferida na réplica:** `npx tsc -b` e a suíte ficam verdes ao fim de cada task, na ordem do plano, com
  duas exceções declaradas: o E2E do checkout entre os passos 11.3 e 12.6, e o `tsc` entre 12.1 e 12.4.
- **O que continua sem prova** (repetido de propósito): a EXECUÇÃO do SDK `stripe` real (Tasks 2 e 4; os tipos
  estão conferidos), todo o E2E (Tasks 7, 11 e 12) e tudo o que depende de chave real (Task M).
- **Pendência para fora do plano:** nenhuma.
