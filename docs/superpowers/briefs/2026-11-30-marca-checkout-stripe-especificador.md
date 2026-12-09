# Brief — especificador — Marca da Dona Massa na página de pagamento do Stripe (2026-11-30)

> Brief autossuficiente (M-8): você NÃO vê a conversa. Papel: `especificador` (`.claude/agents/especificador.md`).
> Feature PEQUENA: spec curta (o formato da casa vale, mas sem inflar). Escreva SÓ em
> `docs/superpowers/specs/2026-11-30-marca-checkout-stripe-design.md`.

## Pedido do usuário (registrar literalmente na seção "Pedido")
Sobre um print da página de pagamento do Stripe (Checkout hospedado, sandbox): "a gente pricisa
melhorar isso aqui". O coordenador apontou: (1) topo e título mostram "Área restrita de Pizzaria Dona
Massa" (nome do sandbox); (2) selo "Área restrita" (do Stripe, modo de teste — não removível);
(3) sem logo, ícone genérico; (4) botão azul e fundo branco padrão do Stripe, sem as cores/fonte da
Dona Massa; (5) itens sem foto. Proposta aprovada pelo usuário ("segue"):
- PELO CÓDIGO: `branding_settings` na criação da Checkout Session com nome "Pizzaria Dona Massa",
  cor do botão = vermelho molho, fundo = creme, cantos arredondados, fonte.
- PELO DASHBOARD (fora do código, o usuário faz): nome da empresa e logo.
- FORA: logo/foto das pizzas por URL (o Stripe precisa buscar a imagem num endereço público; o app só
  roda em localhost); remover o campo de e-mail (a página hospedada sempre pede).
- Fonte: Karla (a do site) NÃO está na lista aceita pelo Stripe. **Decisão do usuário (2026-11-30): `lato`.**

## Fatos verificados pelo coordenador
- Criação da sessão: `server/gatewayStripe.ts:116-136` (`criarSessao`, objeto `params`). SDK `stripe` 23.2.0.
- Tipos do SDK (`node_modules/stripe/esm/resources/Checkout/Sessions.d.ts`, `SessionCreateParams.BrandingSettings`
  ~L2449-2478 e ~L3098-3126): `background_color?`, `button_color?` (hex com `#`), `border_style?`
  (`pill|rectangular|rounded`), `display_name?` ("only shows at the top of the Checkout page, and your business
  name still appears in terms, receipts..."), `font_family?` (lista fechada; inclui `lato`), `icon?`/`logo?`
  (`type: file|url`; FORA do escopo).
- Tokens (`src/styles/tokens.css:11-20`): `--action-primary: var(--molho-600)` = `#A62B1F`;
  `--surface-page: var(--massa-100)` = `#F6EDDC`; `--surface-card: var(--branco)` = `#FFFDF8`.
  Decida qual token é o fundo (recomendação: `--surface-page`, o fundo das páginas do site) e registre.
- Invariante 2/E-5 (nada de valor cru): o servidor não lê CSS. Decida como os hex do servidor ficam
  presos aos tokens — recomendação: constante em `server/` com os hex + teste que lê `src/styles/tokens.css`
  e falha se divergirem (resolvendo `var(--x)` até o hex). Registre a escolha.
- Testes do gateway: `tests/server/**` (há dublê de cliente Stripe injetável via `criarCliente`). O teste
  novo deve provar, com vermelho real, que `params.branding_settings` sai exatamente como especificado.
- Verificação manual: o usuário tem o app rodando com `.env` do sandbox; prova final = abrir a página do
  Stripe e ver nome/cores/fonte (o coordenador conduz).
- Não verificado ainda: se a API do sandbox aceita `branding_settings` sem erro na versão da conta
  (`2026-11-18.endive`). Liste em "Afirmações que NÃO verifiquei".

## Limites
- Não edite código, testes, configs nem caminhos compartilhados. Não chame a API do Stripe. Não rode o gate.
- Dev server na 3100 e `stripe listen` rodando: não suba nem mate processos.
- Caminhos compartilhados (só com autorização LITERAL na spec): `src/styles/tokens.css`, `src/components/ui/**`,
  `package.json`, `.env.example`, `.gitignore`, `docs/constitution.md`. Esta feature não deveria precisar de nenhum.

## Relatório final
1. Caminho da spec. 2. Decisões tomadas com evidência; dúvidas pendentes (opções + recomendação), se houver.
3. Arquivos que o dev vai tocar. 4. Linha de assinatura gravada na tabela "Assinaturas do pipeline".
