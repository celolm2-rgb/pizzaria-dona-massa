# Memória de fatos — Dona Massa

> Só o que é verdade sobre o sistema e NÃO se deriva do código. Datado.

- **2026-10-01** — O repo central `cq1-developer/ai-working-framework` é privado: `curl` no
  `raw.githubusercontent.com` dá 404; buscar com
  `gh api repos/cq1-developer/ai-working-framework/contents/<arquivo>?ref=main -H "Accept: application/vnd.github.raw"`.
- **2026-10-01** (atualizado em 2026-11-27) — `npm run screenshot` sobe o próprio Vite na porta 3101
  (strictPort) e usa o viewport padrão do Playwright (1280x720). O E2E usa a 3102 (`npm run dev:e2e`,
  modo `e2e`) com `reuseExistingServer`: se outro processo ocupar a 3102, o Playwright o reutiliza e
  testa o app errado (classe do D5, que aconteceu na antiga 5173). A 3100 é só do dev e das réguas.
- **2026-10-02** — Régua de paridade do Cardápio: `node tests/paridade/cardapio.paridade.mjs`
  (porta 3100 por padrão, `PARIDADE_PORT`; `PARIDADE_OUT=<dir>` salva prints V/P/G). Exit 0 ok,
  1 divergência, 2 erro. As 15 linhas `[DIFERE] nao verificado: hint` (Badge 24.8 vs 22, Button 44
  vs 48) são hints do editor do Claude Design, não medidas — esperadas.
- **2026-10-02** — Ferramentas de MCP (`DesignSync`) não chegam a subagentes; ver D6.
- **2026-10-01** — Frete: R$12, grátis a partir de R$100 — o protótipo do Claude Design usa R$8, mas
  vale a instrução do usuário (ver `docs/spec-cardapio.md`).
- **2026-10-02** — Régua do checkout: `node tests/paridade/checkout.paridade.mjs` (porta 3100,
  `PARIDADE_OUT=<dir>`); a prancha I monta o `ui/Input` numa página virtual servida por plugin da
  própria régua. O print `paridade-checkout-I.png` é tirado depois das interações (clique/blur), então
  não serve como evidência visual da prancha — as medidas da régua continuam válidas.
- **2026-10-02** — O carrinho mora em `App.tsx` (estado React em memória) desde a Feature 2; o
  `CardapioPage` recebe `carrinho`/`onCarrinhoChange`.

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
