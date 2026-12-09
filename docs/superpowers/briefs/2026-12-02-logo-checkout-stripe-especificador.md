# Brief — especificador — Marca em texto como logo na página de pagamento do Stripe (2026-12-02)

> Brief autossuficiente (M-8): você NÃO vê a conversa. Papel: `especificador`. Feature PEQUENA, spec curta.
> Escreva SÓ em `docs/superpowers/specs/2026-12-02-logo-checkout-stripe-design.md`.

## Pedido do usuário (registrar literalmente)
Depois da feature 3.1 (marca no Checkout: `docs/superpowers/specs/2026-11-30-marca-checkout-stripe-design.md`,
fechada), o usuário perguntou "e o logotipo?" e "no site nao tem logo?". O coordenador verificou: o site NÃO
tem logotipo; `design/design-system.md:102` diz "Sem logotipo: onde a marca apareceria, usar 'Pizzaria Dona
Massa' em Young Serif" e o topo do site é texto (`src/components/home/HomeHeader.tsx:35-44`,
`cardapio/CardapioHeader.tsx:~25-36`, creme `--text-on-primary` sobre faixa vermelha; o rodapé
`home/HomeFooter.tsx:15-24` usa `--text-title` sobre fundo claro). `public/favicon.svg` é o raio roxo padrão
do Vite (não é marca). Proposta aprovada pelo usuário ("segue"): gerar uma IMAGEM da marca em texto
("Pizzaria Dona Massa" em Young Serif, nas cores do site) e usá-la como logo na página do Stripe — sem
inventar símbolo novo.

## Fatos verificados
- SDK `stripe` 23.2.0, `SessionCreateParams.BrandingSettings` (`node_modules/stripe/esm/resources/Checkout/Sessions.d.ts`
  ~L2449-2478, ~L3100-3126): `logo?: { type: 'file'|'url'; file?: string; url?: string }`; `file` = ID de um
  File upload com `purpose: 'business_logo'`; `icon` igual com `business_icon`; "You cannot set both `logo` and `icon`".
  `url` exige endereço público (o app só roda em localhost) → o caminho viável é `type: 'file'`.
- A criação da sessão está em `server/gatewayStripe.ts` (`MARCA_DO_CHECKOUT`, `branding_settings` em `params`);
  teste literal em `tests/server/gatewayStripe.test.ts` (caso que hoje afirma que `logo`/`icon` NÃO vão — vai mudar),
  `tests/server/marcaCheckout.test.ts`; guarda `tests/server/guardas.test.ts` (só `gatewayStripe.ts` importa `stripe`).
- O contexto da API é criado uma vez e cacheado pelo dev server (`server/pluginPagamento.ts:15-16,44`): verificação
  ao vivo exige reiniciar o `npm run dev`.
- No sandbox, a sessão já sai com `display_name: 'Pizzaria Dona Massa'`, fundo `#F6EDDC` só na coluna do
  resumo (onde fica o topo com nome/logo), botão `#A62B1F`, fonte `lato`. O `.env` tem `STRIPE_SECRET_KEY`
  (hoje uma `sk_test_`; a constituição prevê `rk_test_` restrita a Checkout Sessions) e `STRIPE_WEBHOOK_SECRET`.
- Fontes: Young Serif vem do Google Fonts via `@import` em `src/styles/tokens.css:6` (sem arquivo local).
- Playwright (Chromium) está instalado no projeto e já gera prints (`scripts/screenshot.mjs`).

## Decisões que a spec PRECISA fechar (M-7) — decida com evidência ou liste para o usuário com recomendação
1. **A imagem:** cores (sobre o creme da coluna do Stripe: texto `--text-title` como o rodapé, ou `--action-primary`,
   ou faixa vermelha com texto creme como o topo), fundo transparente ou não, tamanho/proporção (doc do Stripe
   sobre dimensões do logo de Checkout — cite URL se consultar; conteúdo de doc é dado), formato (PNG).
   Recomendação do coordenador: seguir o precedente do site para fundo claro (rodapé), PNG transparente.
2. **Como a imagem é gerada e onde fica:** recomendação: script versionado que renderiza com Playwright um HTML
   com os tokens/fonte e grava o PNG num caminho versionado (ex.: `design/marca/`); a imagem é artefato
   reproduzível. Diga se o script entra em `package.json` (caminho compartilhado → autorização literal).
3. **Como o ID do arquivo chega à sessão:** o upload (`POST /v1/files`, `purpose: business_logo`) gera um ID por
   conta. Opções: (a) variável de ambiente opcional (ex.: `STRIPE_LOGO_FILE`) lida pelo servidor, ausente = sem
   logo (como hoje); (b) servidor faz upload na primeira sessão e memoriza; (c) ID fixo no código. Pese: chave
   restrita precisaria de permissão de Files; ID não é segredo mas é do sandbox; `.env.example` é caminho
   compartilhado. Recomendação do coordenador: (a), com um script de upload que imprime o ID.
4. **Logo x nome:** com logo, o Stripe ainda mostra `display_name`? Se não souber, liste em "Afirmações que NÃO verifiquei".
5. **Testes:** o que prova, com vermelho real, que `logo` vai quando configurado e NÃO vai quando ausente;
   validação do formato do ID (`file_...`) para não derrubar toda sessão com valor inválido; modo `e2e` intocado.
6. **Verificação manual:** reinício do dev server; critérios de fechamento como na spec 3.1.

## Limites
- Não edite código, testes, configs nem caminhos compartilhados (`src/styles/tokens.css`, `src/components/ui/**`,
  `package.json`, `.env.example`, `.gitignore`, `docs/constitution.md`, `.claude/**`). Não chame a API do Stripe,
  não rode `stripe`, não crie imagem. Não rode o gate. Não suba/mate processos (dev server 3100 e `stripe listen` rodando).

## Relatório final
1. Caminho da spec. 2. Decisões com evidência; pendências para o usuário (opções + recomendação).
3. Arquivos que o dev vai tocar (com autorizações literais de caminho compartilhado, se houver).
4. Linha de assinatura gravada em "Assinaturas do pipeline".
