# AI_HANDOFF — Pizzaria Dona Massa

> Briefing de ENTRADA. Leia isto PRIMEIRO numa sessão nova, junto de `docs/constitution.md`.
> Comum e estável: o que é o projeto, como começar, arquitetura e ONDE achar o estado.

## O que é
Site fictício da Pizzaria Dona Massa (Home + Cardápio com carrinho/frete + Checkout com CPF na nota e pagamento pelo Stripe Checkout hospedado, em sandbox) em React/Vite, usado como
laboratório da palestra "Claude Code na prática". Só dados fictícios. `project_id`: `dona-massa`.

## Como uma sessão nova começa
0. **GATE (obrigatório antes de qualquer trabalho):** rodar o "GATE do projeto" de
   `docs/constitution.md` (node/npm, base verde, Playwright, DesignSync se tocar tela, skills de
   método, `.env` fora do git e sem chave de produção). Algum falhou → PARAR e reportar.
1. Ler este handoff + `docs/constitution.md` (núcleo em `docs/framework/constitution-core.md`).
2. Repositório git com remoto (D10), sem issues nesta instalação (D2) — pular a leitura de issues.
3. Ver o trabalho em curso em `docs/wip.md` (se existir; modelo em `docs/wip.example.md`).

## Comandos
`npm test` · `npm run lint` · `npx tsc -b` · `npm run test:e2e` · `npm run screenshot` ·
`npm run gate` (test + lint + typecheck + e2e) · `npm run dev` · `npm run dev:e2e` (porta 3102, pagamento dublado) · `npm run stripe:listen` (webhooks do sandbox). Para pagar de verdade no sandbox: `.env` com `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` (nomes em `.env.example`). Logo na página do Stripe (opcional): `node scripts/marca/gerar-logo-checkout.mjs` regera `design/marca/logo-checkout.png`; `node --env-file=.env scripts/marca/subir-logo-checkout.ts` sobe o PNG e imprime `STRIPE_LOGO_FILE=...` para o `.env` (depois, reiniciar o `npm run dev`).

## Arquitetura
- `src/domain/` — regras de negócio, funções puras (`cardapio.ts`, `carrinho.ts`, `moeda.ts`, `cliente.ts`, `pedido.ts`, `cobranca.ts`).
- `src/components/ui/` — componentes base do design system (Button, Card, Badge, Input).
- `src/components/home/`, `src/components/cardapio/`, `src/components/checkout/` (+ `src/components/pedido/`, compartilhado) — telas; `App.tsx` navega por `useState`.
- `server/` — API local (`/api/**`) dentro do dev server do Vite: cria a sessão do Stripe, recebe o webhook, guarda o pedido em memória. Único lugar que importa `stripe`. `src/servicos/` — chamadas do navegador a essa API.
- `src/styles/tokens.css` — tokens do design system (única fonte de estilo).
- `tests/unit/` e `tests/server/` (Vitest), `tests/e2e/` (Playwright, porta 3102).
- `design/` — origem do Claude Design e prompts de import.
- `.claude/agents/` — papéis do pipeline (M-9 adaptado).

## Onde está o estado (NÃO duplicar aqui)
- Features: specs em `docs/superpowers/specs/` (+ `docs/spec-*.md` das telas antigas), planos em
  `docs/superpowers/plans/`. Estado do pipeline = tabela "Assinaturas do pipeline" de cada spec.
- Histórico: log do git (D10) + specs/planos e o log de decisões.
- Trabalho em curso: `docs/wip.md`.
- Fatos/gotchas do sistema: `docs/fatos.md`.

## Convenções
pt-BR; tom da marca em `design/design-system.md`. ASCII em scripts. Segredo por NOME, nunca valor; valor só no `.env` local.
CPF, nome e telefone nunca em log/console/teste nem em requisição ao Stripe (ver Confidencialidade em `docs/constitution.md`).
